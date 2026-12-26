import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  chmod,
  lstat,
  mkdir,
  open,
  realpath,
  rm,
} from "node:fs/promises";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StoredVideo = {
  storageId: string;
  byteSize: number;
  sha256: string;
};

function isWithin(parent: string, candidate: string): boolean {
  const path = relative(parent, candidate);
  return path === "" ||
    (!path.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) &&
      path !== ".." &&
      !isAbsolute(path));
}

export function assertVideoIdentifiers(userId: string, storageId: string): void {
  if (!uuidPattern.test(userId) || !uuidPattern.test(storageId)) {
    throw new Error("invalid_video_storage_identifier");
  }
}

function assertPrivateRoot(root: string): void {
  const absolute = resolve(root);
  const working = process.cwd();
  const publicRoots = [
    resolve(working, "public"),
    resolve(working, "src"),
    resolve(working, "..", "public"),
    resolve(working, "..", "src"),
  ];
  if (publicRoots.some((directory) => isWithin(directory, absolute))) {
    throw new Error("Video storage must be outside public frontend directories");
  }
}

export function getDefaultVideoStorageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../var/private/videos");
}

export function getDefaultVideoTempRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../../var/private/video-tmp");
}

export class LocalPrivateVideoStorage {
  private readonly root: string;
  // Players request a video in many byte ranges. Re-hash it only when the file
  // on disk has changed since the last successful check.
  private readonly verifiedVideos = new Map<string, string>();

  constructor(root = getDefaultVideoStorageRoot()) {
    assertPrivateRoot(root);
    this.root = resolve(root);
  }

  async storeValidatedFile(
    userId: string,
    sourcePath: string,
    maxBytes: number,
  ): Promise<StoredVideo> {
    const storageId = randomUUID();
    assertVideoIdentifiers(userId, storageId);
    if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
      throw new Error("invalid_video_size_limit");
    }

    const sourceInfo = await lstat(sourcePath);
    if (sourceInfo.isSymbolicLink() || !sourceInfo.isFile()) {
      throw new Error("invalid_render_output");
    }
    if (sourceInfo.size <= 0 || sourceInfo.size > maxBytes) {
      throw new Error("video_size_limit_exceeded");
    }

    const directory = resolve(this.root, userId);
    await this.ensurePrivateDirectory(directory);
    const destination = resolve(directory, `${storageId}.mp4`);
    const digest = createHash("sha256");
    let byteSize = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        byteSize += chunk.length;
        if (byteSize > maxBytes) {
          callback(new Error("video_size_limit_exceeded"));
          return;
        }
        digest.update(chunk);
        callback(null, chunk);
      },
    });

    try {
      const file = await open(destination, "wx", 0o600);
      try {
        await pipeline(createReadStream(sourcePath), meter, file.createWriteStream());
      } finally {
        await file.close();
      }
    } catch (error) {
      await rm(destination, { force: true });
      throw error;
    }

    if (byteSize !== sourceInfo.size) {
      await rm(destination, { force: true });
      throw new Error("render_output_changed_during_storage");
    }
    return { storageId, byteSize, sha256: digest.digest("hex") };
  }

  async storeThumbnail(
    userId: string,
    sourcePath: string,
    maxBytes: number,
  ): Promise<StoredVideo> {
    const storageId = randomUUID();
    assertVideoIdentifiers(userId, storageId);
    if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
      throw new Error("invalid_thumbnail_size_limit");
    }
    const sourceInfo = await lstat(sourcePath);
    if (sourceInfo.isSymbolicLink() || !sourceInfo.isFile()) {
      throw new Error("invalid_thumbnail_output");
    }
    if (sourceInfo.size <= 0 || sourceInfo.size > maxBytes) {
      throw new Error("thumbnail_size_limit_exceeded");
    }
    const directory = resolve(this.root, userId);
    await this.ensurePrivateDirectory(directory);
    const destination = resolve(directory, `${storageId}.jpg`);
    const digest = createHash("sha256");
    let byteSize = 0;
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        byteSize += chunk.length;
        if (byteSize > maxBytes) {
          callback(new Error("thumbnail_size_limit_exceeded"));
          return;
        }
        digest.update(chunk);
        callback(null, chunk);
      },
    });
    try {
      const file = await open(destination, "wx", 0o600);
      try {
        await pipeline(createReadStream(sourcePath), meter, file.createWriteStream());
      } finally {
        await file.close();
      }
    } catch (error) {
      await rm(destination, { force: true });
      throw error;
    }
    if (byteSize !== sourceInfo.size) {
      await rm(destination, { force: true });
      throw new Error("thumbnail_changed_during_storage");
    }
    return { storageId, byteSize, sha256: digest.digest("hex") };
  }

  async resolveVerifiedThumbnail(
    userId: string,
    storageId: string,
    expectedSize: number,
    expectedSha256: string,
  ): Promise<string> {
    assertVideoIdentifiers(userId, storageId);
    if (
      !Number.isSafeInteger(expectedSize) ||
      expectedSize <= 0 ||
      !/^[0-9a-f]{64}$/i.test(expectedSha256)
    ) {
      throw new Error("invalid_thumbnail_metadata");
    }
    const directory = resolve(this.root, userId);
    await this.ensurePrivateDirectory(directory);
    const path = resolve(directory, `${storageId}.jpg`);
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile() || info.size !== expectedSize) {
      throw new Error("stored_thumbnail_integrity_failed");
    }
    const digest = createHash("sha256");
    for await (const chunk of createReadStream(path)) {
      digest.update(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (digest.digest("hex") !== expectedSha256.toLowerCase()) {
      throw new Error("stored_thumbnail_integrity_failed");
    }
    return path;
  }

  async resolveVerifiedFile(
    userId: string,
    storageId: string,
    expectedSize: number,
    expectedSha256: string,
  ): Promise<string> {
    assertVideoIdentifiers(userId, storageId);
    if (
      !Number.isSafeInteger(expectedSize) ||
      expectedSize <= 0 ||
      !/^[0-9a-f]{64}$/i.test(expectedSha256)
    ) {
      throw new Error("invalid_video_metadata");
    }
    const directory = resolve(this.root, userId);
    await this.ensurePrivateDirectory(directory);
    const path = resolve(directory, `${storageId}.mp4`);
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile() || info.size !== expectedSize) {
      throw new Error("stored_video_integrity_failed");
    }
    const fingerprint = [
      info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs,
      expectedSha256.toLowerCase(),
    ].join(":");
    if (this.verifiedVideos.get(path) === fingerprint) return path;
    const digest = createHash("sha256");
    for await (const chunk of createReadStream(path)) {
      digest.update(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    if (digest.digest("hex") !== expectedSha256.toLowerCase()) {
      throw new Error("stored_video_integrity_failed");
    }
    if (this.verifiedVideos.size >= 1_000) this.verifiedVideos.clear();
    this.verifiedVideos.set(path, fingerprint);
    return path;
  }

  async withVerifiedFile<T>(
    userId: string,
    storageId: string,
    expectedSize: number,
    expectedSha256: string,
    task: (path: string) => Promise<T>,
  ): Promise<T> {
    return task(await this.resolveVerifiedFile(userId, storageId, expectedSize, expectedSha256));
  }

  async delete(userId: string, storageId: string): Promise<void> {
    assertVideoIdentifiers(userId, storageId);
    await rm(resolve(this.root, userId, `${storageId}.mp4`), { force: true });
  }

  /** Every file of one person. */
  async deleteAll(userId: string): Promise<void> {
    if (!uuidPattern.test(userId)) throw new Error("invalid_video_storage_identifier");
    await rm(resolve(this.root, userId), { recursive: true, force: true });
  }

  async deleteThumbnail(userId: string, storageId: string): Promise<void> {
    assertVideoIdentifiers(userId, storageId);
    await rm(resolve(this.root, userId, `${storageId}.jpg`), { force: true });
  }

  async createPrivateTempDirectory(root: string): Promise<string> {
    assertPrivateRoot(root);
    const privateRoot = resolve(root);
    await this.ensurePrivateDirectory(privateRoot);
    const directory = resolve(privateRoot, randomUUID());
    await mkdir(directory, { mode: 0o700 });
    if (process.platform !== "win32") await chmod(directory, 0o700);
    return directory;
  }

  private async ensurePrivateDirectory(directory: string): Promise<void> {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") await chmod(directory, 0o700);
    const info = await lstat(directory);
    if (info.isSymbolicLink() || !info.isDirectory()) {
      throw new Error("unsafe_video_storage_directory");
    }
    assertPrivateRoot(await realpath(directory));
  }
}
