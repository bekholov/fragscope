import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import cookie from "@fastify/cookie";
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

type SiteOwner = "signed_out" | string | null;

function panel(
  adminIds = ["42"],
  token: string | undefined = botToken,
  siteOwner?: SiteOwner,
) {
  const events: unknown[][] = [];
  const store = {
    overview: async () => { events.push(["overview"]); return { users: 1 }; },
    days: async () => [],
    services: async () => [],
    system: async () => ({}),
    problems: async () => [],
    queue: async () => [],
    switches: async () => ({}),
    notice: async () => ({}),
    log: async () => [],
    userName: async () => "Ali",
    retry: async (...args: unknown[]) => { events.push(["retry", ...args]); return null; },
    hide: async (...args: unknown[]) => { events.push(["hide", ...args]); },
    cancelClip: async () => "clip_already_started",
    setBlocked: async (...args: unknown[]) => { events.push(["blocked", ...args]); return null; },
    setPlan: async (...args: unknown[]) => { events.push(["plan", ...args]); return null; },
    addBonus: async (...args: unknown[]) => { events.push(["bonus", ...args]); return null; },
    setSwitch: async (...args: unknown[]) => { events.push(["switch", ...args]); },
    setNotice: async (...args: unknown[]) => { events.push(["notice", ...args]); },
    record: async (...args: unknown[]) => { events.push(["record", ...args]); },
    users: async (...args: unknown[]) => {
      events.push(["users", ...args]);
      return Array.from({ length: 21 }, (_, index) => ({ id: String(index) }));
    },
    countUsers: async (search: string) => ({ all: search ? 21 : 60, played: 20, waiting: 1, blocked: 0 }),
    user: async () => null,
  } as unknown as AdminPanelStore;
  const app = Fastify();
  void app.register(cookie);
  registerAdminRoutes(app, {
    botToken: token,
    adminIds,
    store,
    ...(siteOwner === undefined
      ? {}
      : { site: { origin: "https://site.test", owner: async () => siteOwner } }),
  });
  return { app, events };
}

test("every admin route refuses anyone but the owner before reading data", async () => {
  const { app, events } = panel();
  const routes = [
    ["GET", "/api/admin/overview"],
    ["GET", "/api/admin/problems"],
    ["GET", "/api/admin/users"],
    ["GET", `/api/admin/users/${clipId}`],
    ["GET", "/api/admin/settings"],
    ["GET", "/api/admin/log"],
    ["POST", `/api/admin/problems/clip/${clipId}/retry`],
    ["POST", `/api/admin/queue/${clipId}/cancel`],
    ["POST", `/api/admin/users/${clipId}/blocked`],
    ["POST", `/api/admin/users/${clipId}/plan`],
    ["POST", `/api/admin/users/${clipId}/bonus`],
    ["POST", "/api/admin/settings/switches/clips"],
    ["POST", "/api/admin/settings/notice"],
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
    const users = await app.inject({ url: "/api/admin/users?search=%20Ali%20&group=played&page=2", headers });
    assert.equal(users.json().users.length, 20);
    assert.equal(users.json().hasNext, true);
    assert.equal(users.json().counts.all, 21);
    assert.equal((await app.inject({ url: "/api/admin/users?group=x", headers })).statusCode, 400);
    const retry = await app.inject({
      method: "POST", url: `/api/admin/problems/clip/${clipId}/retry`, headers,
    });
    assert.equal(retry.statusCode, 200);
    assert.deepEqual(events, [
      ["overview"], ["users", "Ali", "played", 21, 40],
      ["retry", "clip", clipId], ["record", "42", "problem_retried", "clip"],
    ]);
    assert.equal((await app.inject({
      method: "POST", url: "/api/admin/problems/clip/1/retry", headers,
    })).statusCode, 400);
  } finally {
    await app.close();
  }
});

test("every change is checked and written into the log, a refused one is not", async () => {
  const { app, events } = panel();
  const headers = { authorization: sign(42) };
  const post = async (url: string, payload?: object) => (await app.inject({
    method: "POST", url: `/api/admin${url}`, headers, payload,
  })).statusCode;
  try {
    assert.equal(await post(`/users/${clipId}/blocked`, { blocked: true }), 200);
    assert.equal(await post(`/users/${clipId}/bonus`, { clips: 5 }), 200);
    assert.equal(await post("/settings/switches/clips", { enabled: false }), 200);
    assert.deepEqual(events, [
      ["blocked", clipId, true], ["record", "42", "user_blocked", "Ali"],
      ["bonus", clipId, 5], ["record", "42", "bonus_added", "Ali: +5"],
      ["switch", "clips", false], ["record", "42", "switched_off", "clips"],
    ]);
    events.length = 0;
    assert.equal(await post(`/queue/${clipId}/cancel`), 409);
    assert.equal(await post(`/users/${clipId}/bonus`, { clips: 1000 }), 400);
    assert.equal(await post("/settings/switches/other", { enabled: false }), 400);
    // A shown notice needs all three languages.
    assert.equal(await post("/settings/notice", { enabled: true, uz: "Salom", ru: "", en: "Hi" }), 400);
    assert.deepEqual(events, []);
  } finally {
    await app.close();
  }
});

test("on the site the owner's session opens the panel, and changes need the CSRF token", async () => {
  for (const [owner, status] of [["signed_out", 401], [null, 403], ["42", 200]] as const) {
    const { app } = panel(["42"], botToken, owner);
    assert.equal((await app.inject({ url: "/api/admin/overview" })).statusCode, status);
    await app.close();
  }
  const { app, events } = panel(["42"], botToken, "42");
  const change = async (headers: Record<string, string>) => (await app.inject({
    method: "POST", url: "/api/admin/settings/switches/clips", headers,
    payload: { enabled: false },
  })).statusCode;
  const token = { cookie: "nishon_csrf=abc", "x-nishon-csrf": "abc" };
  try {
    assert.equal(await change({}), 403);
    assert.equal(await change({ cookie: "nishon_csrf=abc" }), 403);
    assert.equal(await change({ ...token, "x-nishon-csrf": "other" }), 403);
    assert.equal(await change({ ...token, origin: "https://evil.test" }), 403);
    // A bad Telegram signature does not fall back to the session.
    assert.equal(await change({ ...token, authorization: "tma hash=bad" }), 401);
    assert.deepEqual(events, []);
    assert.equal(await change({ ...token, origin: "https://site.test" }), 200);
    assert.deepEqual(events.at(-1), ["record", "42", "switched_off", "clips"]);
  } finally {
    await app.close();
  }
});

test("only the admin API goes without a CSRF cookie, and never from another site", () => {
  const post = (url: string, origin = "https://site.test") =>
    getMutationSecurityError({ method: "POST", url, origin }, "https://site.test");
  assert.equal(post("/api/admin/problems/clip/1/retry"), null);
  assert.equal(post("/api/admin/problems/clip/1/retry", "https://evil.test"), "Invalid request origin");
  assert.equal(post("/api/administrators"), "Invalid CSRF token");
  assert.equal(post("/api/player/sync"), "Invalid CSRF token");
});
