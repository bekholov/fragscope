import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import Fastify from "fastify";
import test from "node:test";
import { registerHighlightVideoRoutes } from "../src/highlights/videoRoutes.js";

test("private highlight video routes enforce authentication and owner-scoped access", async () => {
  const app = Fastify();
  const directory = await mkdtemp(resolve(tmpdir(), "fragscope-video-route-"));
  const filePath = resolve(directory, "video.mp4");
  const content = Buffer.from("mp4-content");
  await writeFile(filePath, content);
  const videoId = randomUUID();
  let lookupUser: string | null = null;
  registerHighlightVideoRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer owner" ? "owner-id" : null,
    listVideos: async () => [],
    findVideo: async (userId, requestedId) => {
      lookupUser = userId;
      if (userId !== "owner-id" || requestedId !== videoId) return null;
      return {
        videoId,
        storageId: randomUUID(),
        fileSizeBytes: content.length,
        sha256: createHash("sha256").update(content).digest("hex"),
        thumbnailStorageId: null,
        thumbnailFileSizeBytes: null,
        thumbnailSha256: null,
      };
    },
    storage: {
      resolveVerifiedFile: async () => filePath,
      resolveVerifiedThumbnail: async () => filePath,
    },
  });

  try {
    const unauthenticated = await app.inject({
      method: "GET",
      url: `/api/player/highlights/videos/${videoId}`,
    });
    assert.equal(unauthenticated.statusCode, 401);
    assert.equal(lookupUser, null);

    const denied = await app.inject({
      method: "GET",
      url: `/api/player/highlights/videos/${randomUUID()}`,
      headers: { authorization: "Bearer owner" },
    });
    assert.equal(denied.statusCode, 404);
    assert.equal(lookupUser, "owner-id");

    const range = await app.inject({
      method: "GET",
      url: `/api/player/highlights/videos/${videoId}`,
      headers: {
        authorization: "Bearer owner",
        range: "bytes=0-2",
      },
    });
    assert.equal(range.statusCode, 206);
    assert.equal(range.headers["content-range"], `bytes 0-2/${content.length}`);
    assert.equal(range.body, "mp4");
    assert.equal(range.headers["cache-control"], "private, no-store");
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
