import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  lstat,
  mkdir,
  open,
  chmod,
  realpath,
  readdir,
  rename,
  rm,
} from "node:fs/promises";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DemoAcquisitionError } from "./errors.js";

export type StoredDemoInfo = {
  byteSize: number;
  sha256: string;
};

export interface PrivateDemoStorage {
  put(
    userId: string,
    storageId: string,
    source: Readable,
    options: {
      maxBytes: number;
      expectedBytes: number | null;
      onDownloaded: () => Promise<void>;
    },
  ): Promise<StoredDemoInfo>;
  delete(userId: string, storageId: string): Promise<void>;
  removeUntrackedFiles(
    referencedFiles: ReadonlySet<string>,
    olderThan: Date,
  ): Promise<number>;
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const source2DemoHeader = Buffer.from("PBDEMS2\0", "ascii");

function assertStorageIds(userId: string, storageId: string): void {
  if (!uuidPattern.test(userId) || !uuidPattern.test(storageId)) {
    throw new DemoAcquisitionError("invalid_storage_identifier", false);
  }
}

function isWithin(parent: string, candidate: string): boolean {
  const path = relative(parent, candidate);
  return path === "" || (!path.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) && path !== ".." && !isAbsolute(path));
}

function assertPrivateRoot(root: string): void {
  const absoluteRoot = resolve(root);
  const workingDirectory = process.cwd();
  const forbiddenRoots = [
    resolve(workingDirectory, "public"),
    resolve(workingDirectory, "src"),
    resolve(workingDirectory, "..", "public"),
    resolve(workingDirectory, "..", "src"),
  ];

  if (forbiddenRoots.some((forbidden) => isWithin(forbidden, absoluteRoot))) {
    throw new Error("Demo storage must be outside public frontend directories");
  }
}

export function getDefaultDemoStorageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../var/private/demos");
}

export class LocalPrivateDemoStorage implements PrivateDemoStorage {
  private readonly root: string;

  constructor(root = getDefaultDemoStorageRoot()) {
    assertPrivateRoot(root);
    this.root = resolve(root);
  }

  async put(
    userId: string,
    storageId: string,
    source: Readable,
    options: {
      maxBytes: number;
      expectedBytes: number | null;
      onDownloaded: () => Promise<void>;
    },
  ): Promise<StoredDemoInfo> {
    assertStorageIds(userId, storageId);
    if (!Number.isSafeInteger(options.maxBytes) || options.maxBytes <= 0) {
      throw new Error("Invalid demo size limit");
    }

    const directory = resolve(this.root, userId);
    const finalPath = resolve(directory, `${storageId}.dem`);
    const partialPath = resolve(directory, `${storageId}.part`);
    await this.ensurePrivateDirectory(directory);

    let byteSize = 0;
    const digest = createHash("sha256");
    const prefix: Buffer[] = [];
    let prefixSize = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        byteSize += chunk.length;
        if (byteSize > options.maxBytes) {
          callback(new DemoAcquisitionError("file_too_large", false));
          return;
        }

        digest.update(chunk);
        if (prefixSize < source2DemoHeader.length) {
          const part = chunk.subarray(
            0,
            source2DemoHeader.length - prefixSize,
          );
          prefix.push(part);
          prefixSize += part.length;
        }
        callback(null, chunk);
      },
    });

    try {
      const file = await open(partialPath, "wx", 0o600);
      try {
        await pipeline(source, meter, file.createWriteStream());
      } finally {
        await file.close();
      }

      await options.onDownloaded();

      if (options.expectedBytes !== null && byteSize !== options.expectedBytes) {
        throw new DemoAcquisitionError("content_length_mismatch", true);
      }
      if (
        prefixSize < source2DemoHeader.length ||
        !Buffer.concat(prefix).subarray(0, source2DemoHeader.length)
          .equals(source2DemoHeader)
      ) {
        throw new DemoAcquisitionError("invalid_demo_format", false);
      }

      await rename(partialPath, finalPath);
      return { byteSize, sha256: digest.digest("hex") };
    } catch (error) {
      await rm(partialPath, { force: true });
      if (error instanceof DemoAcquisitionError) throw error;
      throw new DemoAcquisitionError("storage_write_failed", true);
    }
  }

  async delete(userId: string, storageId: string): Promise<void> {
    assertStorageIds(userId, storageId);
    const directory = resolve(this.root, userId);
    await rm(resolve(directory, `${storageId}.dem`), { force: true });
    await rm(resolve(directory, `${storageId}.part`), { force: true });
  }

  async verifyStoredDemo(
    userId: string,
    storageId: string,
    expectedSize: number,
    expectedSha256: string,
  ): Promise<string> {
    assertStorageIds(userId, storageId);
    if (
      !Number.isSafeInteger(expectedSize) ||
      expectedSize <= 0 ||
      !/^[0-9a-f]{64}$/i.test(expectedSha256)
    ) {
      throw new DemoAcquisitionError("stored_demo_metadata_invalid", false);
    }

    const directory = resolve(this.root, userId);
    await this.ensurePrivateDirectory(directory);
    const path = resolve(directory, `${storageId}.dem`);
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile() || info.size !== expectedSize) {
      throw new DemoAcquisitionError("stored_demo_integrity_failed", false);
    }

    const digest = createHash("sha256");
    const prefix: Buffer[] = [];
    let prefixSize = 0;
    for await (const chunk of createReadStream(path)) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      digest.update(bytes);
      if (prefixSize < source2DemoHeader.length) {
        const head = bytes.subarray(0, source2DemoHeader.length - prefixSize);
        prefix.push(head);
        prefixSize += head.length;
      }
    }

    if (
      digest.digest("hex") !== expectedSha256.toLowerCase() ||
      prefixSize < source2DemoHeader.length ||
      !Buffer.concat(prefix).subarray(0, source2DemoHeader.length)
        .equals(source2DemoHeader)
    ) {
      throw new DemoAcquisitionError("stored_demo_integrity_failed", false);
    }
    return path;
  }

  async removeUntrackedFiles(
    referencedFiles: ReadonlySet<string>,
    olderThan: Date,
  ): Promise<number> {
    await this.ensurePrivateRoot();
    const users = await readdir(this.root, { withFileTypes: true });
    let removed = 0;

    for (const user of users) {
      if (!user.isDirectory() || !uuidPattern.test(user.name)) continue;
      const directory = resolve(this.root, user.name);
      const entries = await readdir(directory, { withFileTypes: true });
      for (const entry of entries) {
        const match = /^([0-9a-f-]{36})\.(?:dem|part)$/i.exec(entry.name);
        if (!entry.isFile() || !match || !uuidPattern.test(match[1])) continue;
        if (referencedFiles.has(`${user.name}:${match[1]}`)) continue;
        const path = resolve(directory, entry.name);
        const info = await lstat(path);
        if (info.isSymbolicLink() || info.mtime >= olderThan) continue;
        await rm(path, { force: true });
        removed += 1;
      }
    }

    return removed;
  }

  private async ensurePrivateDirectory(directory: string): Promise<void> {
    await this.ensurePrivateRoot();
    await mkdir(directory, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") await chmod(directory, 0o700);
    const directoryInfo = await lstat(directory);
    if (directoryInfo.isSymbolicLink() || !directoryInfo.isDirectory()) {
      throw new DemoAcquisitionError("unsafe_storage_directory", false);
    }
  }

  private async ensurePrivateRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") await chmod(this.root, 0o700);
    const rootInfo = await lstat(this.root);
    if (rootInfo.isSymbolicLink() || !rootInfo.isDirectory()) {
      throw new DemoAcquisitionError("unsafe_storage_directory", false);
    }
    assertPrivateRoot(await realpath(this.root));
  }
}
