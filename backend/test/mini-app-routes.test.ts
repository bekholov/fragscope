import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import Fastify from "fastify";
import test from "node:test";
import { growthOf } from "../src/statistics/growth.js";
import { getMutationSecurityError } from "../src/auth/requestSecurity.js";
import type { listUserFaceitDemoMoments } from "../src/highlights/momentService.js";
import type { BotAccount, TelegramBotStore } from "../src/highlights/telegramBotStore.js";
import type { listUserHighlightVideos } from "../src/highlights/videoService.js";
import { createClipKey, readClipKey } from "../src/miniapp/clipKey.js";
import { registerMiniAppRoutes } from "../src/miniapp/miniAppRoutes.js";

const botToken = "123456:test";
const clipId = "00000000-0000-4000-8000-000000000001";
const momentId = "00000000-0000-4000-8000-000000000002";

function sign(userId: number, options: { token?: string; ageSeconds?: number } = {}): string {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000) - (options.ageSeconds ?? 0)),
    user: JSON.stringify({ id: userId, first_name: "Test", language_code: "ru" }),
  });
  const text = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = createHmac("sha256", "WebAppData").update(options.token ?? botToken).digest();
  params.set("hash", createHmac("sha256", secret).update(text).digest("hex"));
  return `tma ${params}`;
}

const headers = { authorization: sign(42) };

function moment(change: Record<string, unknown>) {
  return {
    moment_id: randomUUID(), provider_match_id: "M1", match_date: null, map_name: "de_mirage",
    moment_type: "ace", weapon: "ak47", kill_count: 5, headshot_count: 2, round_number: 3,
    score: 50, render_status: null, render_error_code: null, clip_progress: null,
    demo_available: true, ...change,
  };
}

function mini(options: {
  account?: Partial<BotAccount> | null;
  token?: string;
  createError?: string;
  fileId?: string | null;
  telegramFails?: boolean;
  outside?: boolean;
  moments?: unknown[];
  processing?: unknown[];
} = {}) {
  const events: unknown[][] = [];
  const account = options.account === null ? null : {
    userId: "user-1", steamName: "Ali", steamLinked: true, matchCodesSaved: true,
    notificationsEnabled: true, clipsUsed: 1, clipLimit: 5,
    matches: 1, moments: 1, ...options.account,
  };
  const log = (name: string) => async (...args: unknown[]) => { events.push([name, ...args]); };
  const store = {
    user: async (id: string, detected: string) => {
      events.push(["user", id, detected]);
      return { language: "uz", languageChosen: true, newsEnabled: true, paperEnabled: true };
    },
    account: async () => account,
    createClip: async (...args: unknown[]) => {
      events.push(["create", ...args]);
      return options.createError ?? null;
    },
    createRoundClip: async (...args: unknown[]) => {
      events.push(["round", ...args]);
      return options.createError ?? null;
    },
    clip: async (userId: string, id: string) => id === clipId && userId === "user-1"
      ? {
        videoId: clipId, momentType: "ace", mapName: "de_mirage", roundNumber: 3,
        killCount: 5, headshotCount: 2, fileId: options.fileId ?? null,
        hasVertical: true, verticalFileId: null,
      }
      : null,
    queueClip: async (...args: unknown[]) => { events.push(["queue", ...args]); return true; },
    deleteClip: async (userId: string, id: string) => {
      events.push(["delete", userId, id]);
      return id === clipId;
    },
    shareClip: async (userId: string, id: string) => {
      events.push(["share", userId, id]);
      return id === clipId ? "/k/abcdefghijklmnop" : null;
    },
    unshareClip: async (userId: string, id: string) => {
      events.push(["unshare", userId, id]);
      return id === clipId;
    },
    achievements: async (userId: string) => ({
      matches: userId === "user-1" ? 1 : 0, name: "Ali", bestClutch: 0,
      counts: {
        ace: 1, clutch: 0, quad: 0, knife: 0, zeus: 1, grenade: 0, fire: 0, noscope: 0, wallbang: 0,
      },
    }),
    saves: async () => ({
      name: "Ali", matches: 2, saved: 3, savedMe: 1, closest: 3,
      last: { name: "Olim", map: "Inferno", round: 13, health: 3, reactionMs: 400 },
      people: [{ name: "Olim", saved: 3, savedMe: 1 }],
    }),
    coach: async () => ({ matches: {}, drill: null, goals: { opening: 1 } }),
    growth: async () => growthOf([], [], false),
    startDrill: async (userId: string, kind: string | null) => {
      events.push(["drill", userId, kind]);
      return { matches: {}, drill: null, goals: {} };
    },
    friends: async () => ({ note: null, friends: [
      {
        steamId: "76561198000000003", name: "Olim", avatarUrl: null, source: "matches", matches: 3, wins: 1,
        comparison: {
          you: { name: "Ali", matches: 3, level: 1, score: 0 },
          friend: { name: "Olim", matches: 3, level: 1, score: 0 },
          rows: [],
        },
      },
    ] }),
    invite: async () => ({ url: "https://nishon.test/?invite=abcdefgh", joined: 0, rewarded: 0 }),
    setLanguage: log("language"),
    setNews: log("news"),
    setPaper: log("paper"),
    setNotifications: log("delivery"),
  } as unknown as TelegramBotStore;
  const app = Fastify();
  registerMiniAppRoutes(app, {
    botToken: options.token ?? botToken,
    siteUrl: null,
    store,
    call: async (method, payload) => {
      if (method === "getChatMember") return { status: options.outside ? "left" : "member" };
      events.push(["telegram", method, payload.chat_id, payload.video]);
      if (options.telegramFails) throw new Error("file is gone");
      return {};
    },
    listMatches: (async () => ({
      processing: options.processing ?? [], moments: options.moments ?? [],
    })) as unknown as typeof listUserFaceitDemoMoments,
    listVideos: (async () => [
      { video_id: clipId, moment_id: momentId, moment_type: "ace", map_name: "de_mirage",
        round_number: 3, kill_count: 5, headshot_count: 2, weapon: "ak47", duration_ms: 14_900,
        created_at: "2026-12-24T10:00:00.000Z", stream_url: `/videos/${clipId}`,
        thumbnail_url: null, vertical_file_size_bytes: 700 },
    ]) as unknown as typeof listUserHighlightVideos,
  });
  return { app, events };
}

test("the mini app opens only with a fresh Telegram signature", async () => {
  const { app, events } = mini();
  const routes = [
    ["GET", "/api/app/me"], ["GET", "/api/app/matches"], ["GET", "/api/app/clips"],
    ["POST", `/api/app/moments/${momentId}/clip`], ["POST", "/api/app/matches/M1/rounds/3/clip"],
    ["POST", `/api/app/clips/${clipId}/send`],
    ["POST", `/api/app/clips/${clipId}/delete`], ["POST", `/api/app/clips/${clipId}/share`],
    ["POST", "/api/app/settings"], ["GET", "/api/app/achievements"], ["GET", "/api/app/saves"], ["GET", "/api/app/friends"],
    ["GET", "/api/app/invite"], ["POST", "/api/app/achievements/send"],
    ["POST", "/api/app/friends/76561198000000003/send"],
  ] as const;
  for (const [method, url] of routes) {
    for (const authorization of [
      undefined, "tma hash=bad", sign(42, { token: "999:other" }),
      sign(42, { ageSeconds: 25 * 3600 }),
    ]) {
      const response = await app.inject({
        method, url, headers: authorization ? { authorization } : {},
      });
      assert.equal(response.statusCode, 401, url);
    }
  }
  assert.deepEqual(events, []);
  await app.close();

  const off = mini({ token: "" });
  assert.equal((await off.app.inject({ url: "/api/app/me", headers })).statusCode, 503);
  await off.app.close();
});

test("a person without an account gets their language and no data", async () => {
  const { app, events } = mini({ account: null });
  const me = await app.inject({ url: "/api/app/me", headers });
  assert.deepEqual(me.json(), { language: "uz", newsEnabled: true, paperEnabled: true, account: null });
  assert.equal(me.headers["cache-control"], "no-store");
  assert.deepEqual(events[0], ["user", "42", "ru"]);
  for (const url of ["/api/app/matches", "/api/app/clips"]) {
    const response = await app.inject({ url, headers });
    assert.equal(response.statusCode, 409);
    assert.equal(response.json().code, "not_linked");
  }
  await app.close();
});

test("matches show which moments can become clips", async () => {
  const { app } = mini({
    processing: [
      // Its clip is being recorded, which reuses the job of the match.
      { provider_match_id: "M1", status: "processing", map_name: "de_mirage", round_count: 20,
        parsed_at: "2026-12-24T10:00:00.000Z" },
      { provider_match_id: "M2", status: "queued", map_name: null, round_count: null, parsed_at: null },
      { provider_match_id: "M3", status: "failed", map_name: null, round_count: null, parsed_at: null },
    ],
    moments: [
      moment({ score: 10 }),
      moment({ score: 90, render_status: "processing",
        clip_progress: { step: "record", ahead: 0, minutesLeft: 3 } }),
      moment({ score: 80, render_status: "failed", render_error_code: "csdm_failed" }),
      moment({ score: 70, render_status: "blocked", render_error_code: "demo_expired" }),
      moment({ score: 60, demo_available: false }),
      moment({ score: 50, render_status: "completed" }),
    ],
  });
  const { matches } = (await app.inject({ url: "/api/app/matches", headers })).json();
  assert.deepEqual(matches.map((match: { state: string }) => match.state), ["ready", "waiting", "failed"]);
  assert.deepEqual(matches[0].moments[0].progress, { step: "record", ahead: 0, minutesLeft: 3 });
  assert.deepEqual(
    matches[0].moments.map((item: { clip: string | null; canCreate: boolean; problem: string | null }) =>
      [item.clip, item.canCreate, item.problem !== null]),
    [
      ["processing", false, false], ["failed", true, true], ["blocked", false, true],
      [null, false, false], ["completed", false, false], [null, true, false],
    ],
  );
  await app.close();
});

test("creating a clip answers in words when it cannot be made", async () => {
  const good = mini();
  const url = `/api/app/moments/${momentId}/clip`;
  assert.equal((await good.app.inject({ method: "POST", url, headers })).statusCode, 202);
  assert.deepEqual(good.events.at(-1), ["create", "user-1", momentId, { voices: false, format: "wide" }]);
  // Voices are recorded only when the person says so.
  for (const [payload, chosen] of [
    [{ voices: true, format: "both" }, { voices: true, format: "both" }],
    [{ voices: "yes", format: "vertical" }, { voices: false, format: "vertical" }],
    [{ format: "cinema" }, { voices: false, format: "wide" }],
  ]) {
    await good.app.inject({ method: "POST", url, headers, payload });
    assert.deepEqual(good.events.at(-1), ["create", "user-1", momentId, chosen]);
  }
  assert.equal((await good.app.inject({
    method: "POST", url: "/api/app/moments/1/clip", headers,
  })).statusCode, 404);
  assert.equal((await good.app.inject({
    method: "POST", url: "/api/app/matches/M1/rounds/3/clip", headers,
  })).statusCode, 202);
  assert.deepEqual(good.events.at(-1), ["round", "user-1", "M1", 3, { voices: false, format: "wide" }]);
  assert.equal((await good.app.inject({
    method: "POST", url: "/api/app/matches/M1/rounds/0/clip", headers,
  })).statusCode, 404);
  await good.app.close();

  const full = mini({ createError: "monthly_highlight_limit_reached" });
  const response = await full.app.inject({ method: "POST", url, headers });
  assert.equal(response.statusCode, 409);
  assert.equal(response.json().code, "monthly_highlight_limit_reached");
  assert.ok(response.json().message.length > 10);
  await full.app.close();
});

test("a clip goes to the person's own chat, by upload when Telegram lost it", async () => {
  const send = async (options: Parameters<typeof mini>[0], id = clipId) => {
    const { app, events } = mini(options);
    const response = await app.inject({ method: "POST", url: `/api/app/clips/${id}/send`, headers });
    await app.close();
    return { status: response.statusCode, body: response.json(), events: events.slice(1) };
  };
  const known = await send({ fileId: "file-1" });
  assert.equal(known.body.status, "sent");
  assert.deepEqual(known.events, [["telegram", "sendVideo", "42", "file-1"]]);
  const lost = await send({ fileId: "file-1", telegramFails: true });
  assert.equal(lost.status, 202);
  assert.deepEqual(lost.events.at(-1), ["queue", "user-1", clipId, false]);
  const off = await send({ account: { notificationsEnabled: false } });
  assert.equal(off.body.code, "delivery_off");
  assert.deepEqual(off.events, []);
  const outside = await send({ fileId: "file-1", outside: true });
  assert.equal(outside.status, 403);
  assert.match(outside.body.message, /@nishoncs2/);
  assert.deepEqual(outside.events, []);
  assert.equal((await send({}, randomUUID())).status, 404);
});

test("a person deletes a clip of their own", async () => {
  const { app, events } = mini();
  const remove = async (id: string) => (await app.inject({
    method: "POST", url: `/api/app/clips/${id}/delete`, headers,
  })).statusCode;
  assert.equal(await remove(clipId), 200);
  assert.deepEqual(events.at(-1), ["delete", "user-1", clipId]);
  assert.equal(await remove(momentId), 404);
  assert.equal(await remove("1"), 404);
  await app.close();
});

test("a person opens and closes the link of a clip of their own", async () => {
  const { app, events } = mini();
  const share = (id: string, payload: object) =>
    app.inject({ method: "POST", url: `/api/app/clips/${id}/share`, headers, payload });
  assert.deepEqual((await share(clipId, { open: true })).json(), { sharePath: "/k/abcdefghijklmnop" });
  assert.deepEqual((await share(clipId, { open: false })).json(), { sharePath: null });
  assert.deepEqual(events.filter((event) => /share/.test(String((event as unknown[])[0]))), [["share", "user-1", clipId], ["unshare", "user-1", clipId]]);
  assert.equal((await share(momentId, { open: true })).statusCode, 404);
  assert.equal((await share(clipId, {})).statusCode, 400);
  await app.close();
});

test("settings change only what was sent", async () => {
  const { app, events } = mini();
  const save = (payload: object) =>
    app.inject({ method: "POST", url: "/api/app/settings", headers, payload });
  assert.equal((await save({ language: "en", news: false, paper: false })).statusCode, 200);
  assert.equal((await save({ delivery: false })).statusCode, 200);
  assert.deepEqual(events.filter(([name]) => name !== "user"), [
    ["language", "42", "en"], ["news", "42", false], ["paper", "42", false], ["delivery", "user-1", false],
  ]);
  assert.equal((await save({ language: "de" })).statusCode, 400);
  assert.equal((await save({ userId: "user-2" })).statusCode, 400);
  await app.close();
});

test("a clip address opens one clip for its owner until it expires", async () => {
  const { app } = mini();
  const { clips } = (await app.inject({ url: "/api/app/clips", headers })).json();
  const key = new URL(clips[0].video, "https://site.test").searchParams.get("key");
  assert.equal(readClipKey(key, clipId), "user-1");
  await app.close();

  const now = Date.now();
  const made = createClipKey(clipId, "user-1", now);
  assert.equal(readClipKey(made, momentId, now), null);
  assert.equal(readClipKey(made, clipId, now + 3 * 3600_000 + 1000), null);
  assert.equal(readClipKey(made.replace("user-1", "user-2"), clipId, now), null);
  const [expires, ...rest] = made.split(".");
  assert.equal(readClipKey([Number(expires) + 60, ...rest].join("."), clipId, now), null);
  for (const bad of [undefined, "", "a.b.c", `${made}.x`, [made]]) {
    assert.equal(readClipKey(bad, clipId, now), null);
  }
});

test("the mini app API needs no CSRF cookie but refuses other sites", () => {
  const post = (url: string, origin = "https://site.test") =>
    getMutationSecurityError({ method: "POST", url, origin }, "https://site.test");
  assert.equal(post("/api/app/settings"), null);
  assert.equal(post("/api/app/settings", "https://evil.test"), "Invalid request origin");
  assert.equal(post("/api/application"), "Invalid CSRF token");
});

test("pictures of achievements and friends go to the person's own chat", async () => {
  const { app, events } = mini();
  const post = (url: string) => app.inject({ method: "POST", url: `/api/app${url}`, headers });
  assert.equal((await app.inject({ url: "/api/app/friends", headers })).json().friends.length, 1);
  assert.equal((await app.inject({ url: "/api/app/achievements", headers })).json().counts.zeus, 1);
  assert.match((await app.inject({ url: "/api/app/invite", headers })).json().url, /abcdefgh$/);
  assert.equal((await post("/achievements/send")).statusCode, 200);
  assert.equal((await app.inject({ url: "/api/app/saves", headers })).json().saved, 3);
  assert.equal((await post("/friends/76561198000000003/send")).statusCode, 200);
  assert.equal((await post("/friends/76561198000000002/send")).statusCode, 404);
  assert.equal((await post("/friends/1/send")).statusCode, 404);
  const sent = events.filter(([name]) => name === "telegram");
  assert.deepEqual(sent.map(([, method, chat]) => [method, chat]), [
    ["sendPhoto", "42"], ["sendPhoto", "42"],
  ]);
  await app.close();

  const broken = mini({ telegramFails: true });
  const failed = await broken.app.inject({
    method: "POST", url: "/api/app/achievements/send", headers,
  });
  assert.equal(failed.statusCode, 502);
  assert.match(failed.json().message, /Rasmni tayyorlab/);
  await broken.app.close();
});

test("a person picks, changes and stops a drill of their own", async () => {
  const { app, events } = mini();
  const send = (payload: object) => app.inject({ method: "POST", url: "/api/app/coach", headers, payload });
  assert.equal((await app.inject({ url: "/api/app/coach", headers })).statusCode, 200);
  assert.equal((await app.inject({ url: "/api/app/growth", headers })).json().total, 0);
  assert.equal((await app.inject({ url: "/api/app/growth" })).statusCode, 401);
  assert.equal((await send({ kind: "headshot" })).statusCode, 200);
  assert.deepEqual(events.at(-1), ["drill", "user-1", "headshot"]);
  assert.equal((await send({ kind: null })).statusCode, 200);
  assert.deepEqual(events.at(-1), ["drill", "user-1", null]);
  assert.equal((await send({ kind: "nothing" })).statusCode, 400);
  assert.equal((await app.inject({
    method: "POST", url: "/api/app/coach", payload: { kind: "headshot" },
  })).statusCode, 401);
  await app.close();
});
