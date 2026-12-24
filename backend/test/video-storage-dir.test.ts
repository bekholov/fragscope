import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import Fastify from "fastify";

test("video API reads from the configured VIDEO_STORAGE_DIR", async () => {
  const directory = await mkdtemp(resolve(tmpdir(), "fragscope-video-dir-"));
  const root = resolve(directory, "videos");
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: "postgresql://test:test@127.0.0.1:1/fragscope",
    FRONTEND_ORIGIN: "http://localhost:5173",
    SESSION_SECRET: "video-storage-dir-test-secret-long-enough",
    STEAM_REALM: "http://localhost:4000",
    STEAM_RETURN_URL: "http://localhost:4000/api/auth/steam/callback",
    VIDEO_STORAGE_DIR: root,
  });
  const { registerHighlightVideoRoutes } = await import("../src/highlights/videoRoutes.js");
  const { LocalPrivateVideoStorage } = await import("../src/highlights/videoStorage.js");

  const app = Fastify();
  try {
    const userId = randomUUID();
    const videoId = randomUUID();
    const source = resolve(directory, "rendered.mp4");
    await writeFile(source, "mp4-content");
    const stored = await new LocalPrivateVideoStorage(root)
      .storeValidatedFile(userId, source, 1024);
    registerHighlightVideoRoutes(app, {
      getUserId: async () => userId,
      findVideo: async () => ({
        videoId,
        storageId: stored.storageId,
        fileSizeBytes: stored.byteSize,
        sha256: stored.sha256,
        thumbnailStorageId: null,
        thumbnailFileSizeBytes: null,
        thumbnailSha256: null,
        vertical: null,
      }),
    });
    const response = await app.inject({
      method: "GET",
      url: `/api/player/highlights/videos/${videoId}`,
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.body, "mp4-content");
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
