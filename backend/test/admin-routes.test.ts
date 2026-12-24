import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import Fastify from "fastify";
import test from "node:test";
import type { AdminPanelStore } from "../src/admin/adminPanelStore.js";
import { registerAdminRoutes } from "../src/admin/adminRoutes.js";
import { getMutationSecurityError } from "../src/auth/requestSecurity.js";

const botToken = "123456:test";
const clipId = "00000000-0000-4000-8000-000000000001";

function sign(userId: number, options: { token?: string; ageSeconds?: number } = {}): string {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000) - (options.ageSeconds ?? 0)),
    user: JSON.stringify({ id: userId, first_name: "Test" }),
  });
  const text = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(options.token ?? botToken).digest();
  params.set("hash", createHmac("sha256", secret).update(text).digest("hex"));
  return `tma ${params}`;
}

function panel(adminIds = ["42"], token: string | undefined = botToken) {
  const events: unknown[][] = [];
  const store = {
    overview: async () => { events.push(["overview"]); return { users: 1 }; },
    days: async () => [],
    errors: async () => [],
    failedClips: async () => [],
    retryClip: async (id: string) => { events.push(["retry", id]); return null; },
    users: async (...args: unknown[]) => {
      events.push(["users", ...args]);
      return Array.from({ length: 21 }, (_, index) => ({ id: String(index) }));
    },
    user: async () => null,
  } as unknown as AdminPanelStore;
  const app = Fastify();
  registerAdminRoutes(app, { botToken: token, adminIds, store });
  return { app, events };
}

test("every admin route refuses anyone but the owner before reading data", async () => {
  const { app, events } = panel();
  const routes = [
    ["GET", "/api/admin/overview"],
    ["GET", "/api/admin/problems"],
    ["GET", "/api/admin/users"],
    ["GET", `/api/admin/users/${clipId}`],
    ["POST", `/api/admin/clips/${clipId}/retry`],
  ] as const;
  try {
    for (const [method, url] of routes) {
      const status = async (authorization?: string) => (await app.inject({
        method, url, headers: authorization ? { authorization } : {},
      })).statusCode;
      assert.equal(await status(), 401, url);
      assert.equal(await status("tma hash=bad"), 401, url);
      assert.equal(await status(sign(42, { token: "999:other" })), 401, url);
      assert.equal(await status(sign(42, { ageSeconds: 3700 })), 401, url);
      assert.equal(await status(sign(4)), 403, url);
      assert.equal(await status(sign(421)), 403, url);
    }
    assert.deepEqual(events, []);
  } finally {
    await app.close();
  }
});

test("the panel is off without a bot token or a list of owners", async () => {
  for (const { app } of [panel([]), panel(["42"], "")]) {
    const response = await app.inject({
      url: "/api/admin/overview", headers: { authorization: sign(42) },
    });
    assert.equal(response.statusCode, 503);
    await app.close();
  }
});

test("the owner reads numbers, searches people and retries a clip", async () => {
  const { app, events } = panel();
  const headers = { authorization: sign(42) };
  try {
    const overview = await app.inject({ url: "/api/admin/overview", headers });
    assert.equal(overview.statusCode, 200);
    assert.equal(overview.headers["cache-control"], "no-store");
    const users = await app.inject({ url: "/api/admin/users?search=%20Ali%20&page=2", headers });
    assert.equal(users.json().users.length, 20);
    assert.equal(users.json().hasNext, true);
    const retry = await app.inject({
      method: "POST", url: `/api/admin/clips/${clipId}/retry`, headers,
    });
    assert.equal(retry.statusCode, 202);
    assert.deepEqual(events, [
      ["overview"], ["users", "Ali", 21, 40], ["retry", clipId],
    ]);
    assert.equal((await app.inject({
      method: "POST", url: "/api/admin/clips/1/retry", headers,
    })).statusCode, 404);
  } finally {
    await app.close();
  }
});

test("only the admin API goes without a CSRF cookie, and never from another site", () => {
  const post = (url: string, origin = "https://site.test") =>
    getMutationSecurityError({ method: "POST", url, origin }, "https://site.test");
  assert.equal(post("/api/admin/clips/1/retry"), null);
  assert.equal(post("/api/admin/clips/1/retry", "https://evil.test"), "Invalid request origin");
  assert.equal(post("/api/administrators"), "Invalid CSRF token");
  assert.equal(post("/api/player/sync"), "Invalid CSRF token");
});
