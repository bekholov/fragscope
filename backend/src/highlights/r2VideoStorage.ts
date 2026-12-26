import { randomUUID } from "node:crypto";
import { lstat, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { config } from "../config.js";
import { digestFile, r2Bucket, type R2Bucket } from "../storage/r2.js";
import {
  assertVideoIdentifiers,
  LocalPrivateVideoStorage,
  type StoredVideo,
} from "./videoStorage.js";

// As long as a clip address of the mini app: enough to watch, too short to share.
export const clipLinkSeconds = 3 * 60 * 60;

/**
 * Keeps clips in a private R2 bucket, so the computer that records them and the
 * server that shows them need not share a disk.
 */
export class R2VideoStorage {
  constructor(private readonly bucket: R2Bucket) {}

  storeValidatedFile(userId: string, path: string, maxBytes: number): Promise<StoredVideo> {
    return this.store(userId, path, maxBytes, "mp4", "video/mp4");
  }

  storeThumbnail(userId: string, path: string, maxBytes: number): Promise<StoredVideo> {
    return this.store(userId, path, maxBytes, "jpg", "image/jpeg");
  }

  async delete(userId: string, storageId: string): Promise<void> {
    await this.bucket.delete(key(userId, storageId, "mp4"));
  }

  /** Every file of one person. */
  async deleteAll(userId: string): Promise<void> {
    assertVideoIdentifiers(userId, userId);
    for (;;) {
      // One answer lists at most 1000 files, so ask until none are left.
      const keys = await this.bucket.list(`videos/${userId}/`);
      if (keys.length === 0) return;
      while (keys.length > 0) {
        await Promise.all(keys.splice(0, 8).map((file) => this.bucket.delete(file)));
      }
    }
  }

  async deleteThumbnail(userId: string, storageId: string): Promise<void> {
    await this.bucket.delete(key(userId, storageId, "jpg"));
  }

  videoLink(userId: string, storageId: string, disposition: string): Promise<string> {
    return this.bucket.signedLink(key(userId, storageId, "mp4"), clipLinkSeconds, {
      "response-content-disposition": disposition,
    });
  }

  thumbnailLink(userId: string, storageId: string): Promise<string> {
    return this.bucket.signedLink(key(userId, storageId, "jpg"), clipLinkSeconds);
  }

  async withVerifiedFile<T>(
    userId: string,
    storageId: string,
    expectedSize: number,
    expectedSha256: string,
    task: (path: string) => Promise<T>,
  ): Promise<T> {
    const directory = await mkdtemp(join(tmpdir(), "fragscope-clip-"));
    try {
      const path = join(directory, "clip.mp4");
      await this.bucket.download(key(userId, storageId, "mp4"), path, expectedSize);
      const digest = await digestFile(path);
      if (digest.byteSize !== expectedSize || digest.sha256 !== expectedSha256.toLowerCase()) {
        throw new Error("stored_video_integrity_failed");
      }
      return await task(path);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private async store(
    userId: string,
    path: string,
    maxBytes: number,
    extension: "mp4" | "jpg",
    type: string,
  ): Promise<StoredVideo> {
    const storageId = randomUUID();
    const destination = key(userId, storageId, extension);
    const info = await lstat(path);
    if (!info.isFile()) throw new Error("invalid_render_output");
    if (info.size <= 0 || info.size > maxBytes) throw new Error("video_size_limit_exceeded");
    const digest = await digestFile(path);
    if (digest.byteSize !== info.size) throw new Error("render_output_changed_during_storage");
    await this.bucket.upload(destination, path, type, digest);
    return { storageId, byteSize: digest.byteSize, sha256: digest.sha256 };
  }
}

function key(userId: string, storageId: string, extension: "mp4" | "jpg"): string {
  assertVideoIdentifiers(userId, storageId);
  return `videos/${userId}/${storageId}.${extension}`;
}

export type VideoStorage = LocalPrivateVideoStorage | R2VideoStorage;

// Clips live in R2 when it is configured, otherwise on this computer's disk.
export function createVideoStorage(): VideoStorage {
  return r2Bucket
    ? new R2VideoStorage(r2Bucket)
    : new LocalPrivateVideoStorage(config.VIDEO_STORAGE_DIR || undefined);
}
