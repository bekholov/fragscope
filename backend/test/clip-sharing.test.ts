import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import test from "node:test";
import type { SharedClip } from "../src/highlights/clipSharing.js";
import { registerClipSharingRoutes } from "../src/highlights/clipSharingRoutes.js";
import { pageLanguage } from "../src/highlights/sharedClipPage.js";
import { registerSecurityHeaders } from "../src/securityHeaders.js";

const videoId = randomUUID();
const shareId = "abcdefghijklmnop";
const clip: SharedClip = {
  shareId,
  userId: "owner-id",
  video: {
    videoId, storageId: "wide", fileSizeBytes: 3, sha256: "a".repeat(64),
    thumbnailStorageId: "picture", thumbnailFileSizeBytes: 3, thumbnailSha256: "b".repeat(64),
    vertical: null,
  },
  momentType: "ace", mapName: "de_mirage", roundNumber: 9, killCount: 5, headshotCount: 1,
  playerName: `"><script>alert(1)</script>`, width: 1920, height: 1080,
};

function build() {
  const events: unknown[] = [];
  let open = true;
  const app = Fastify();
  registerSecurityHeaders(app, false);
  registerClipSharingRoutes(app, {
    origin: "https://site.test",
    getUserId: async (request) => request.headers.authorization === "Bearer owner" ? "owner-id" : null,
    share: async (userId, id) => {
      events.push(["share", userId, id]);
      return id === videoId ? `/k/${shareId}` : null;
    },
    unshare: async (userId, id) => {
      events.push(["unshare", userId, id]);
      open = false;
      return id === videoId;
    },
    find: async (id) => open && id === shareId ? clip : null,
    storage: {
      videoLink: async (userId, storageId) => `https://files.test/${userId}/${storageId}.mp4`,
      thumbnailLink: async (userId, storageId) => `https://files.test/${userId}/${storageId}.jpg`,
    },
  });
  return { app, events };
}

test("only the owner opens and closes the link of a clip", async () => {
  const { app, events } = build();
  const url = `/api/player/highlights/videos/${videoId}/share`;
  const headers = { authorization: "Bearer owner" };
  assert.equal((await app.inject({ method: "POST", url })).statusCode, 401);
  assert.equal((await app.inject({ method: "DELETE", url })).statusCode, 401);
  assert.deepEqual(events, []);
  const shared = await app.inject({ method: "POST", url, headers });
  assert.deepEqual(shared.json(), { share_path: `/k/${shareId}` });
  const other = `/api/player/highlights/videos/${randomUUID()}/share`;
  assert.equal((await app.inject({ method: "POST", url: other, headers })).statusCode, 404);
  const broken = "/api/player/highlights/videos/not-an-id/share";
  assert.equal((await app.inject({ method: "POST", url: broken, headers })).statusCode, 404);
  assert.equal((await app.inject(`/k/${shareId}`)).statusCode, 200);
  assert.deepEqual(
    (await app.inject({ method: "DELETE", url, headers })).json(), { share_path: null },
  );
  for (const path of ["", "/video", "/picture"]) {
    assert.equal((await app.inject(`/k/${shareId}${path}`)).statusCode, 404);
  }
  await app.close();
});

test("the public page shows the clip, builds a preview and lets no markup in", async () => {
  const { app } = build();
  const page = await app.inject({ url: `/k/${shareId}`, headers: { "accept-language": "en-GB,ru" } });
  assert.match(String(page.headers["content-type"]), /^text\/html/);
  assert.match(String(page.headers["content-security-policy"]), /media-src 'self'/);
  assert.match(String(page.headers["content-security-policy"]), /frame-ancestors 'none'/);
  assert.equal(page.headers["x-robots-tag"], "noindex");
  assert.equal(page.headers["cache-control"], "private, no-store");
  assert.match(page.body, /<html lang="en">/);
  assert.match(page.body, /og:title" content="ACE, Mirage"/);
  assert.match(page.body, new RegExp(`og:image" content="https://site.test/k/${shareId}/picture"`));
  assert.match(page.body, new RegExp(`src="/k/${shareId}/video"`));
  assert.ok(!page.body.includes("<script"));
  assert.ok(!page.body.includes(videoId) && !page.body.includes("owner-id"));
  const video = await app.inject(`/k/${shareId}/video`);
  assert.equal(video.statusCode, 302);
  assert.equal(video.headers.location, "https://files.test/owner-id/wide.mp4");
  const picture = await app.inject(`/k/${shareId}/picture`);
  assert.equal(picture.headers.location, "https://files.test/owner-id/picture.jpg");
  await app.close();
});

test("the public page speaks the browser's language, otherwise Uzbek", () => {
  assert.equal(pageLanguage("de-DE,ru;q=0.8,en;q=0.5"), "ru");
  assert.equal(pageLanguage("fr"), "uz");
  assert.equal(pageLanguage(undefined), "uz");
});
