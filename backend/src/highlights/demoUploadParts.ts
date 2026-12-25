import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { config } from "../config.js";
import { r2Bucket, type R2Bucket } from "../storage/r2.js";
import { getDefaultDemoStorageRoot } from "./storage.js";

/** Small enough for every proxy between the browser and this server. */
export const uploadPartBytes = 4 * 1024 * 1024;

/** Holds the parts of an upload until the worker, maybe on another computer, takes them. */
export interface DemoPartStore {
  write(uploadId: string, part: number, bytes: Buffer): Promise<void>;
  read(uploadId: string, part: number): Promise<Buffer>;
  remove(uploadId: string, partCount: number): Promise<void>;
}

const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function partPath(uploadId: string, part: number): string {
  if (!uuidPattern.test(uploadId) || !Number.isSafeInteger(part) || part < 0) {
    throw new Error("invalid_upload_part");
  }
  return `uploads/${uploadId}/${part}`;
}

export class LocalDemoPartStore implements DemoPartStore {
  constructor(private readonly root: string) {}

  async write(uploadId: string, part: number, bytes: Buffer): Promise<void> {
    const path = resolve(this.root, partPath(uploadId, part));
    await mkdir(join(path, ".."), { recursive: true, mode: 0o700 });
    // The same part can arrive twice; a reader never sees half of it.
    const partial = `${path}.${randomUUID()}`;
    await writeFile(partial, bytes, { mode: 0o600 });
    await rename(partial, path);
  }

  read(uploadId: string, part: number): Promise<Buffer> {
    return readFile(resolve(this.root, partPath(uploadId, part)));
  }

  async remove(uploadId: string): Promise<void> {
    await rm(join(resolve(this.root, partPath(uploadId, 0)), ".."), {
      recursive: true, force: true,
    });
  }
}

export class R2DemoPartStore implements DemoPartStore {
  constructor(private readonly bucket: R2Bucket) {}

  write(uploadId: string, part: number, bytes: Buffer): Promise<void> {
    return this.bucket.putBytes(partPath(uploadId, part), bytes);
  }

  read(uploadId: string, part: number): Promise<Buffer> {
    return this.bucket.getBytes(partPath(uploadId, part), uploadPartBytes);
  }

  async remove(uploadId: string, partCount: number): Promise<void> {
    const parts = Array.from({ length: partCount }, (_, part) => part);
    while (parts.length > 0) {
      await Promise.all(parts.splice(0, 8).map((part) =>
        this.bucket.delete(partPath(uploadId, part))));
    }
  }
}

export function createDemoPartStore(): DemoPartStore {
  return r2Bucket
    ? new R2DemoPartStore(r2Bucket)
    : new LocalDemoPartStore(config.DEMO_STORAGE_DIR || getDefaultDemoStorageRoot());
}
