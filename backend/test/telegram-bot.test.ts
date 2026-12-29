import type { Friend } from "../src/statistics/friends.js";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  runBroadcast,
  type AdminOverview,
  type AdminStore,
  type Broadcast,
  type BroadcastProgress,
} from "../src/highlights/telegramAdmin.js";
import { TelegramBotApiError, type TelegramUpload } from "../src/highlights/telegramApi.js";
import {
  clipCaption,
  clipKeyboard,
  clipFailureScreen,
  handleTelegramUpdate,
  telegramSiteUrl,
} from "../src/highlights/telegramBot.js";
import { botCommands, botCopy } from "../src/highlights/telegramBotCopy.js";
import type { SupportStore } from "../src/highlights/supportStore.js";
import type {
  BotAccount,
  BotClip,
  BotMoment,
  TelegramBotStore,
} from "../src/highlights/telegramBotStore.js";

const clip: BotClip = {
  videoId: "00000000-0000-4000-8000-000000000001",
  momentType: "ace",
  mapName: "de_inferno",
  roundNumber: 14,
  killCount: 5,
  headshotCount: 3,
  fileId: "file-1",
  hasVertical: true,
  verticalFileId: null,
};
const moment: BotMoment = {
  momentId: "00000000-0000-4000-8000-000000000002",
  momentType: "clutch_1v4",
  mapName: "de_mirage",
  roundNumber: 9,
  killCount: 4,
  headshotCount: 1,
  renderStatus: null,
  progress: null,
  renderError: null,
  hasVoices: false,
};
const account: BotAccount = {
  userId: "user-1",
  steamName: "<b>Ali</b>",
  steamLinked: true,
  matchCodesSaved: true,
  notificationsEnabled: true,
  clipsUsed: 2,
  clipLimit: 5,
  clipDays: null,
  nextClipDay: null,
  storage: null,
  matches: 3,
  moments: 9,
};
const overview: AdminOverview = {
  users: 12, usersToday: 1, usersWeek: 4, botUsers: 10, botLinked: 8, botBlocked: 1,
  matches: 40, matchesToday: 3, clips: 20, clipsToday: 2, storageBytes: 1024 ** 3,
  demosWaiting: 0, rendersWaiting: 1, oldestRenderMinutes: 45, deliveriesWaiting: 0,
  errorsToday: 2,
  supportWaiting: 0,
};
// The questions to the admin have their own tests in telegram-support.test.ts.
const noSupport: SupportStore = {
  group: async () => null, setGroup: async () => {}, listen: async () => {},
  facts: async () => ({ lastMatchAt: null, syncError: null, clip: null, finding: true, recording: true }),
  sentLastHour: async () => 0, save: async () => {}, thread: async () => null, setAnswered: async () => {},
};

const adminStore: AdminStore = {
  overview: async () => overview,
  errors: async () => [{ stage: "Klip yozish", code: "capture_failed", count: 2, minutesAgo: 5 }],
  audience: async () => ({ all: 3, uz: 2, ru: 1, en: 0 }),
  recipients: async (_audience, after) => ["1", "2", "3"].filter((id) => id > (after ?? "")),
  createBroadcast: async (broadcast) => ({
    ...broadcast, id: "b1", lastUserId: null, sent: 0, blocked: 0, failed: 0,
  }),
  saveBroadcast: async () => {},
  unfinishedBroadcast: async () => null,
};

type Button = { text: string; web_app?: { url: string }; callback_data?: string; url?: string; style?: string };
type Payload = {
  chat_id?: unknown;
  message_id?: unknown;
  video?: unknown;
  photo?: unknown;
  media?: { media: string; caption: string };
  text: string;
  caption: string;
  show_alert?: boolean;
  reply_markup: { inline_keyboard: Button[][] };
};

function bot(options: {
  account?: BotAccount | null;
  clips?: BotClip[];
  moments?: BotMoment[];
  siteUrl?: string | null;
  fail?: string;
  chosen?: boolean;
  admin?: boolean;
  gift?: boolean;
  createResult?: string | null;
  friends?: Friend[];
  drill?: import("../src/statistics/coachText.js").Drill;
  member?: boolean;
  held?: number;
} = {}) {
  const calls: Array<{ method: string; payload: Payload; upload?: TelegramUpload }> = [];
  const events: unknown[][] = [];
  const watching: unknown[][] = [];
  const broadcasts: Broadcast[] = [];
  let language: "uz" | "ru" | "en" | null = null;
  let chosen = options.chosen ?? true;
  let current = options.account === undefined ? account : options.account;
  const clips = options.clips ?? [clip];
  const moments = options.moments ?? [moment];
  const store: TelegramBotStore = {
    user: async (_id, detected) => ({
      language: language ??= detected, languageChosen: chosen, newsEnabled: true, paperEnabled: true, asking: false,
    }),
    setLanguage: async (_id, next) => { language = next; chosen = true; },
    setNews: async (...args) => { events.push(["news", ...args]); },
    setPaper: async (...args) => { events.push(["paper", ...args]); },
    setBlocked: async (...args) => { events.push(["blocked", ...args]); },
    link: async (...args) => { events.push(["link", ...args]); return "linked"; },
    unlink: async (userId) => { events.push(["unlink", userId]); current = null; return true; },
    account: async () => current,
    moments: async (_userId, limit, offset) => moments.slice(offset, offset + limit),
    moment: async (_userId, id) => moments.find((item) => item.momentId === id) ?? null,
    watchProgress: async (message) => { watching.push(["watch", message]); },
    stopProgress: async (...args) => { watching.push(["stop", ...args]); },
    createClip: async (...args) => {
      events.push(["create", ...args]);
      return options.createResult ?? null;
    },
    createRoundClip: async () => null,
    clips: async (_userId, limit, offset) => clips.slice(offset, offset + limit),
    clip: async (userId, id) => {
      events.push(["clip", userId, id]);
      return clips.find((item) => item.videoId === id) ?? null;
    },
    queueClip: async (...args) => { events.push(["queue", ...args]); return true; },
    deleteClip: async (...args) => { events.push(["delete", ...args]); return true; },
    keepClip: async () => false,
    shareClip: async () => null,
    unshareClip: async () => false,
    setNotifications: async (...args) => { events.push(["notify", ...args]); },
    releaseHeldClips: async () => { events.push(["release"]); return options.held ?? 0; },
    giveWelcomeClip: async () => options.gift ?? false,
    achievements: async () => ({
      matches: options.friends ? 1 : 0, name: "Ali", bestClutch: 2,
      counts: {
        ace: 1, clutch: 1, quad: 0, knife: 0, zeus: 0, grenade: 0, fire: 0, noscope: 0, wallbang: 0,
      },
    }),
    friends: async () => ({ friends: options.friends ?? [], note: null }),
    saves: async () => ({ name: null, matches: 0, saved: 0, savedMe: 0, last: null, closest: null, people: [], savers: [] }),
    coach: async () => ({ matches: {}, drill: options.drill ?? null, goals: {} }),
    growth: async () => { throw new Error("Not used by the bot"); },
    startDrill: async (_userId, kind) => {
      events.push(["drill", kind]);
      return {
        matches: {}, goals: {},
        drill: kind && { kind, goal: 25, before: 10, finished: false, results: [] },
      };
    },
    invite: async () => ({ url: "https://nishon.test/?invite=abcdefgh", joined: 2, rewarded: 1 }),
  };
  const deps = {
    store,
    support: noSupport,
    siteUrl: options.siteUrl ?? null,
    call: async (method: string, payload: Record<string, unknown>, upload?: TelegramUpload) => {
      if (method === "getChatMember") {
        if (method === options.fail) throw new Error("member list is inaccessible");
        return { status: options.member === false ? "left" : "member" };
      }
      calls.push({ method, payload: payload as Payload, upload });
      if (method === options.fail) throw new Error("expired");
      return method === "sendPhoto" || method === "editMessageMedia"
        ? { photo: [{ file_id: "small" }, { file_id: "picture-id" }] }
        : { message_id: 1 };
    },
    onSendError: () => {},
    fileIds: new Map<string, string>(),
    admin: {
      ids: new Set(options.admin ? ["42"] : ["7"]),
      store: adminStore,
      panelUrl: options.siteUrl ? `${options.siteUrl}/admin.html` : null,
      drafts: new Map(),
      startBroadcast: async (broadcast: Broadcast) => broadcasts.push(broadcast) > 0,
    },
  };
  const from = { id: 42, first_name: "Ali", language_code: "uz" };
  const chat = { id: 42, type: "private" };
  const update = (body: object) => handleTelegramUpdate(body, deps);
  return {
    calls,
    events,
    watching,
    broadcasts,
    update,
    last: (method: string) => calls.filter((call) => call.method === method).at(-1)?.payload,
    say: (text: string, where: object = chat) =>
      update({ message: { message_id: 70, text, chat: where, from } }),
    press: (data: string, kind: "text" | "photo" | "video" = "text") => update({
      callback_query: {
        id: "q1",
        data,
        from,
        message: {
          message_id: 7,
          chat,
          ...(kind === "text" ? { text: "menu" } : {}),
          ...(kind === "photo" ? { photo: [{ file_id: "x" }] } : {}),
        },
      },
    }),
  };
}

const actions = (payload: Payload | undefined) =>
  payload?.reply_markup.inline_keyboard.flat().map((button) => button.callback_data) ?? [];

test("a new person picks a language first and is greeted in it", async () => {
  const chat = bot({ chosen: false, account: null });
  await chat.say("/start");
  assert.deepEqual(chat.calls.map((call) => call.method), ["sendPhoto"]);
  const upload = chat.calls[0].upload;
  assert.ok(upload && "path" in upload && existsSync(upload.path));
  assert.match(chat.calls[0].payload.caption, /Tilni tanlang, выберите язык, choose a language/);
  assert.deepEqual(actions(chat.calls[0].payload), ["lang:uz", "lang:ru", "lang:en"]);

  await chat.press("lang:ru", "photo");
  const greeting = chat.last("editMessageMedia");
  assert.match(greeting?.media?.caption ?? "", /Привет, Ali!/);
  assert.match(greeting?.media?.caption ?? "", /1\. Войдите на сайт через Steam/);
  assert.equal(chat.last("answerCallbackQuery")?.text, "Язык: русский");

  // The sample clip follows by itself, this once.
  assert.match(greeting?.media?.caption ?? "", /первый клип мы подарим/);
  assert.equal(chat.calls.filter((call) => call.method === "sendVideo").length, 1);

  // Next time there is no question, and the picture is not uploaded again.
  await chat.say("/start");
  assert.match(chat.last("sendPhoto")?.caption ?? "", /Привет, Ali!/);
  assert.equal(chat.calls.at(-1)?.upload, undefined);
  assert.equal(chat.calls.filter((call) => call.method === "sendVideo").length, 1);
  assert.equal(chat.last("sendPhoto")?.photo, "picture-id");
});

test("the greeting survives a picture that cannot be sent", async () => {
  const chat = bot({ account: null, fail: "sendPhoto" });
  await chat.say("/start");
  assert.match(chat.last("sendMessage")?.text ?? "", /Salom, Ali!/);
  for (const language of ["uz", "ru", "en"]) {
    assert.ok(existsSync(new URL(`../../public/media/klip-namuna-${language}.mp4`, import.meta.url)));
  }
  await chat.press("sample", "photo");
  assert.ok(chat.calls.some((call) => call.method === "sendVideo" && call.upload?.field === "video"));
});

test("buttons open the site only through a public address", async () => {
  const local = bot({ account: null });
  await local.say("/start");
  assert.doesNotMatch(JSON.stringify(local.calls), /"url"|web_app/);
  const live = bot({ account: null, siteUrl: "https://nishoncs.uz" });
  await live.say("/start");
  assert.equal(
    live.calls[0].payload.reply_markup.inline_keyboard[0][0].url,
    "https://nishoncs.uz/#dashboard",
  );
  assert.equal(
    live.calls[0].payload.reply_markup.inline_keyboard[1][0].web_app?.url,
    "https://nishoncs.uz/app.html",
  );
  const site = { FRONTEND_ORIGIN: "http://localhost:5173" };
  assert.equal(telegramSiteUrl(site), null);
  assert.equal(
    telegramSiteUrl({ ...site, TELEGRAM_SITE_URL: "https://nishoncs.uz" }),
    "https://nishoncs.uz",
  );
});

test("a valid start code links the account and turns delivery on", async () => {
  const chat = bot({ chosen: false });
  await chat.say(`/start ${"A".repeat(43)}`);
  assert.deepEqual(chat.events, [
    ["link", "42", "A".repeat(43), "Ali"],
    ["notify", "user-1", true],
  ]);
  assert.deepEqual(chat.calls.map((call) => call.method), ["sendPhoto", "sendPhoto"]);
  await chat.say("/start short");
  assert.equal(chat.events.length, 2);

  // Their match was already there, so the gift clip starts at once.
  const gifted = bot({ gift: true });
  await gifted.say(`/start ${"A".repeat(43)}`);
  assert.match(gifted.last("sendMessage")?.text ?? "", /Birinchi klipingiz bizdan sovg‘a/);
});

test("menus name what is missing and escape names", async () => {
  const chat = bot({ account: { ...account, matchCodesSaved: false } });
  await chat.press("home");
  const home = chat.last("editMessageText");
  assert.match(home?.text ?? "", /&lt;b&gt;Ali/);
  assert.match(home?.text ?? "", /match kodlarini kiriting/);
  assert.match(home?.text ?? "", /2 \/ 5/);
});

test("a clip can be made from the bot, page by page", async () => {
  const many = Array.from({ length: 7 }, (_, index) => ({
    ...moment, momentId: `00000000-0000-4000-8000-00000000001${index}`,
  }));
  const chat = bot({ moments: many });
  await chat.press("moments", "photo");
  const list = chat.last("editMessageCaption");
  assert.equal(list?.reply_markup.inline_keyboard[0][0].text, "🟡 1 ga 4 clutch, Mirage, 9-raund");
  assert.ok(actions(list).includes("moments:1"));
  await chat.press("moments:1");
  assert.ok(actions(chat.last("editMessageText")).includes("moments:0"));
  assert.ok(!actions(chat.last("editMessageText")).includes("moments:2"));

  await chat.press(`moment:${many[0].momentId}`);
  assert.ok(actions(chat.last("editMessageText")).includes(`make:${many[0].momentId}:wide`));
  await chat.press(`make:${many[0].momentId}`);
  assert.deepEqual(chat.events, [["create", "user-1", many[0].momentId, { voices: false, format: "wide" }]]);
  assert.match(chat.last("answerCallbackQuery")?.text ?? "", /Boshladim/);

  // Only a FACEIT recording has voices to offer, and they start switched off.
  const id = moment.momentId;
  const plain = bot({ moments: [moment] });
  await plain.press(`moment:${id}`);
  assert.deepEqual(actions(plain.last("editMessageText")).slice(0, 4),
    [`moment:${id}:wide`, `moment:${id}:vertical`, `moment:${id}:both`, `make:${id}:wide`]);
  assert.match(plain.last("editMessageText")?.text ?? "", /limitdan 1 ta|Limitdan 1 ta/);
  const talk = bot({ moments: [{ ...moment, hasVoices: true }] });
  await talk.press(`moment:${id}:both`);
  assert.match(talk.last("editMessageText")?.text ?? "", /limitdan 2 ta/);
  assert.deepEqual(actions(talk.last("editMessageText")).slice(3, 5),
    [`moment:${id}:both+`, `make:${id}:both`]);
  await talk.press(`moment:${id}:vertical+`);
  assert.deepEqual(actions(talk.last("editMessageText")).slice(3, 5),
    [`moment:${id}:vertical`, `make:${id}:vertical+`]);
  await talk.press(`make:${id}:vertical+`);
  assert.deepEqual(talk.events, [["create", "user-1", id, { voices: true, format: "vertical" }]]);

  const full = bot({ createResult: "monthly_highlight_limit_reached" });
  await full.press(`make:${moment.momentId}`);
  assert.match(full.last("answerCallbackQuery")?.text ?? "", /limiti tugadi/);
  assert.equal(full.last("answerCallbackQuery")?.show_alert, true);

});

test("a clip being made shows its steps and the message is kept up to date", async () => {
  const progress = { step: "record" as const, ahead: 0, minutesLeft: 3 };
  const working = bot({ moments: [{ ...moment, renderStatus: "processing", progress }] });
  await working.press(`moment:${moment.momentId}`, "photo");
  const text = working.last("editMessageCaption")?.caption ?? "";
  assert.match(text, /✅ Navbat keldi\n🎥 <b>O‘yindan yozib olinmoqda<\/b>\n▫️ Dizayn qo‘shiladi\n▫️ Sizga yuboriladi/);
  assert.match(text, /Yana taxminan 3 daqiqa\.\nKutib o‘tirmang/);
  assert.doesNotMatch(text, /%/);
  assert.deepEqual(actions(working.last("editMessageCaption")), ["moments", "home"]);
  assert.deepEqual(working.watching, [
    ["stop", "42", 7],
    ["watch", {
      telegramUserId: "42", messageId: 7, isPhoto: true,
      userId: "user-1", momentId: moment.momentId, shownText: text,
    }],
  ]);
  // Leaving the screen ends the updates and starts none.
  await working.press("home", "photo");
  assert.deepEqual(working.watching.slice(2), [["stop", "42", 7]]);

  // From a match report the steps open in a message of their own.
  await working.press(`new:moment:${moment.momentId}`, "photo");
  assert.deepEqual(
    { ...(working.watching.at(-1)?.[1] as object), shownText: "" },
    { telegramUserId: "42", messageId: 1, isPhoto: false,
      userId: "user-1", momentId: moment.momentId, shownText: "" },
  );
});

test("a clip is sent again by file id and queued when that fails", async () => {
  const chat = bot();
  await chat.say("/clips");
  assert.equal(actions(chat.calls[0].payload)[0], `clip:${clip.videoId}`);
  await chat.press(`clip:${clip.videoId}`);
  assert.equal(chat.last("sendVideo")?.video, "file-1");
  assert.ok(!chat.events.some(([name]) => name === "queue"));

  const expired = bot({ fail: "sendVideo" });
  await expired.press(`clip:${clip.videoId}`);
  assert.deepEqual(expired.events.at(-1), ["queue", "user-1", clip.videoId, false]);

  const forged = bot({ clips: [] });
  await forged.press("clip:00000000-0000-4000-8000-000000000009");
  assert.deepEqual(forged.calls.map((call) => call.method), ["answerCallbackQuery"]);
});

test("settings change in place; disconnecting asks first", async () => {
  const chat = bot();
  await chat.press("notify:off");
  await chat.press("news:off");
  assert.deepEqual(chat.events, [["notify", "user-1", false], ["news", "42", false]]);
  assert.equal(chat.calls[0].method, "editMessageText");
  assert.equal(chat.calls[0].payload.message_id, 7);

  await chat.press("unlink");
  assert.equal(chat.events.length, 2);
  await chat.press("unlink:yes");
  assert.deepEqual(chat.events.at(-1), ["unlink", "user-1"]);

  const paper = bot();
  await paper.press("paper:off");
  assert.deepEqual(paper.events, [["paper", "42", false]]);
  assert.match(JSON.stringify(paper.calls[0].payload), /paper:on/);
  // Telegram refuses a longer answer to a button.
  await paper.press("passon");
  const answer = paper.calls.at(-1);
  assert.equal(answer?.method, "answerCallbackQuery");
  assert.ok(Object.values(botCopy).every((words) => words.paper.shareHow.length <= 200));

  // Under a delivered clip the menu comes as a new message.
  const underVideo = bot();
  await underVideo.press("clips", "video");
  assert.equal(underVideo.calls[0].method, "sendMessage");
});

test("bot stays silent in groups except for /start and notes who blocked it", async () => {
  const chat = bot();
  const group = { id: -100, type: "group" };
  await chat.say("hello", group);
  assert.equal(chat.calls.length, 0);
  await chat.say("/start", group);
  assert.equal(chat.calls[0].payload.chat_id, -100);
  await chat.update({
    my_chat_member: {
      chat: { type: "private" }, from: { id: 42 }, new_chat_member: { status: "kicked" },
    },
  });
  assert.deepEqual(chat.events, [["blocked", "42", true]]);
});

test("the admin panel answers its owner only", async () => {
  const stranger = bot();
  await stranger.say("/admin");
  assert.doesNotMatch(JSON.stringify(stranger.calls), /Boshqaruv|adm:/);
  await stranger.press("adm:send:70");
  await stranger.press("adm:errors");
  assert.ok(stranger.calls.slice(1).every((call) => call.method === "answerCallbackQuery"));
  assert.deepEqual(stranger.broadcasts, []);

  const owner = bot({ admin: true });
  await owner.say("/admin");
  assert.match(owner.calls[0].payload.text, /Saytda: 12 \(bugun \+1/);
  assert.match(owner.calls[0].payload.text, /45 daqiqadan beri/);
  assert.doesNotMatch(JSON.stringify(owner.calls), /web_app/);
  const live = bot({ admin: true, siteUrl: "https://nishoncs.uz" });
  await live.say("/admin");
  assert.equal(
    live.calls[0].payload.reply_markup.inline_keyboard[0][0].web_app?.url,
    "https://nishoncs.uz/admin.html",
  );
  await owner.press("adm:errors");
  assert.match(owner.last("editMessageText")?.text ?? "", /capture_failed/);
});

test("a broadcast is previewed, confirmed and sent once", async () => {
  const owner = bot({ admin: true });
  await owner.press("adm:cast:uz");
  await owner.say("Yangilik!");
  assert.equal(owner.last("copyMessage")?.message_id, 70);
  assert.match(owner.last("sendMessage")?.text ?? "", /<b>2<\/b> kishiga/);
  assert.deepEqual(owner.broadcasts, []);
  await owner.press("adm:send:69");
  assert.deepEqual(owner.broadcasts, []);
  await owner.press("adm:cast:uz");
  await owner.say("Yangilik!");
  await owner.press("adm:send:70");
  await owner.press("adm:send:70");
  assert.deepEqual(owner.broadcasts, [{ adminId: "42", messageId: 70, audience: "uz" }]);

  await owner.press("adm:cast:all");
  await owner.say("/cancel");
  await owner.say("hello");
  assert.equal(owner.calls.filter((call) => call.method === "copyMessage").length, 2);
});

test("a broadcast counts blocked people and waits when Telegram asks", async () => {
  const blocked: string[] = [];
  const sent: unknown[] = [];
  let limited = false;
  const result = await runBroadcast(await adminStore.createBroadcast(
    { adminId: "42", messageId: 70, audience: "all" },
  ), {
    store: adminStore,
    call: async (method, payload) => {
      if (method === "copyMessage" && payload.chat_id === "2") {
        throw new TelegramBotApiError(403, 403, "Forbidden", "token");
      }
      if (method === "copyMessage" && payload.chat_id === "3" && !limited) {
        limited = true;
        throw new TelegramBotApiError(429, 429, "Too many", "token", 0);
      }
      sent.push([method, payload.chat_id]);
    },
    setBlocked: async (id) => { blocked.push(id); },
    onError: () => {},
    signal: new AbortController().signal,
    pauseMs: 0,
  });
  assert.equal(result.lastUserId, "3");
  assert.deepEqual([result.sent, result.blocked, result.failed], [2, 1, 0]);
  assert.deepEqual(blocked, ["2"]);
  assert.deepEqual(sent, [["copyMessage", "1"], ["copyMessage", "3"], ["sendMessage", "42"]]);
});

test("a stopped broadcast continues after the last person it reached", async () => {
  const sent: unknown[] = [];
  let saved: BroadcastProgress | null = null;
  let finished = false;
  const run = (from: BroadcastProgress, controller: AbortController, stopAfter: string) =>
    runBroadcast(from, {
      store: {
        ...adminStore,
        saveBroadcast: async (progress, done) => { saved = { ...progress }; finished = done; },
      },
      call: async (method, payload) => {
        sent.push([method, payload.chat_id]);
        if (payload.chat_id === stopAfter) controller.abort();
      },
      setBlocked: async () => {},
      onError: () => {},
      signal: controller.signal,
      pauseMs: 0,
    });
  const start = await adminStore.createBroadcast({ adminId: "42", messageId: 70, audience: "all" });
  await run(start, new AbortController(), "1");
  assert.equal(finished, false);
  assert.deepEqual(sent, [["copyMessage", "1"]]);
  await run(saved!, new AbortController(), "none");
  assert.equal(finished, true);
  assert.deepEqual(sent.slice(1), [
    ["copyMessage", "2"], ["copyMessage", "3"], ["sendMessage", "42"],
  ]);
  assert.equal(saved!.sent, 3);
});

test("a plan without a limit shows the infinity sign", async () => {
  const chat = bot({ account: { ...account, clipLimit: 1_000_000 } });
  await chat.press("status");
  assert.match(JSON.stringify(chat.calls), /\/ ∞/);
  assert.doesNotMatch(JSON.stringify(chat.calls), /1000000/);
});

test("the vertical copy is offered under the clip and sent on its own", async () => {
  const chat = bot();
  await chat.press(`clip:${clip.videoId}`);
  assert.ok(actions(chat.last("sendVideo")).includes(`tall:${clip.videoId}`));
  await chat.press(`tall:${clip.videoId}`);
  assert.deepEqual(chat.events.at(-1), ["queue", "user-1", clip.videoId, true]);

  const known = bot({ clips: [{ ...clip, verticalFileId: "tall-1" }] });
  await known.press(`tall:${clip.videoId}`);
  assert.equal(known.last("sendVideo")?.video, "tall-1");
  assert.ok(actions(known.last("sendVideo")).includes(`clip:${clip.videoId}`));

  const old = bot({ clips: [{ ...clip, hasVertical: false }] });
  await old.press(`clip:${clip.videoId}`);
  assert.ok(!actions(old.last("sendVideo")).includes(`tall:${clip.videoId}`));
  await old.press(`tall:${clip.videoId}`);
  assert.ok(!old.events.some(([name]) => name === "queue"));
});

test("a clip is deleted only after the second tap", async () => {
  const chat = bot();
  await chat.press(`drop:${clip.videoId}`, "video");
  assert.deepEqual(chat.events.filter(([name]) => name === "delete"), []);
  assert.deepEqual(actions(chat.last("sendMessage")), [`dropyes:${clip.videoId}`, "clips"]);
  await chat.press(`dropyes:${clip.videoId}`);
  assert.deepEqual(chat.events.filter(([name]) => name === "delete"), [
    ["delete", "user-1", clip.videoId],
  ]);
  assert.ok(`dropyes:${clip.videoId}`.length <= 64);
  assert.ok(clipKeyboard("uz", null, clip.videoId, null).inline_keyboard.flat()
    .some((button) => "callback_data" in button && button.callback_data === `drop:${clip.videoId}`));
});

test("a failed clip names the reason and offers a retry only when it can help", async () => {
  const failed = { ...moment, errorCode: "capture_recording_failed" };
  const screen = clipFailureScreen(failed, "uz");
  assert.match(screen.text, /Klip chiqmadi/);
  assert.match(screen.text, /texnik xato/);
  assert.match(screen.text, /limitingizdan olinmadi/);
  assert.equal(screen.buttons[0][0].callback_data, `make:${moment.momentId}`);
  const expired = clipFailureScreen({ ...failed, errorCode: "demo_expired" }, "ru");
  assert.match(expired.text, /истёк/);
  assert.doesNotMatch(JSON.stringify(expired.buttons), /make:/);

  const full = bot({ moments: [{
    ...moment, renderStatus: "blocked", renderError: "video_storage_limit_reached",
  }] });
  await full.press(`moment:${moment.momentId}`);
  assert.match(full.last("editMessageText")?.text ?? "", /joy to‘lgan/);
  // Deleting a clip frees the space, so trying again can help.
  assert.ok(actions(full.last("editMessageText")).includes(`make:${moment.momentId}`));
});

test("texts fit Telegram's limits in every language", () => {
  assert.equal(
    clipCaption(clip, "uz", null),
    "<b>🔴 ACE</b>\nInferno, 14-raund. 5 kill, 3 headshot",
  );
  assert.ok(clipCaption(clip, "ru", "<".repeat(900)).startsWith("<b>&lt;"));
  for (const language of ["uz", "ru", "en"] as const) {
    const t = botCopy[language];
    // Menus live under a picture, where a caption holds 1024 characters.
    assert.ok(t.help.length < 1024 && t.unlinkAsk.length < 1024);
    // A pop-up holds 200.
    for (const text of [
      ...Object.values(t.createErrors), t.createStarted, t.createStartedSilent,
      t.deliveryOn, t.deliveryOff, t.newsOff, t.gift, t.giftStarted, t.clipNeedsDelivery, t.unlinkFailed,
    ]) assert.ok(text.length <= 200, text);
    for (const { command, description } of botCommands(language)) {
      assert.match(command, /^[a-z_]{1,32}$/);
      assert.ok(description.length <= 256);
    }
  }
});

test("buttons under a match report leave the report in place", async () => {
  const chat = bot();
  await chat.press("new:clips", "photo");
  assert.equal(chat.last("editMessageCaption"), undefined);
  assert.ok(chat.last("sendMessage"));
});

test("achievements, friends and the invite open from the menu", async () => {
  const mate = "76561198000000002";
  const friends: Friend[] = [
    {
      steamId: mate, name: "Jasur", avatarUrl: null, source: "matches", matches: 3, wins: 2,
      comparison: {
        you: { name: "Ali", matches: 4, level: 3, score: 1 },
        friend: { name: "Jasur", matches: 9, level: 2, score: 0 },
        rows: [{ metric: "adr", you: 90, friend: 80, winner: "you" }],
      },
    },
  ];
  const chat = bot({ friends });
  await chat.say("/start");
  for (const name of ["achievements", "friends", "invite"]) {
    assert.ok(actions(chat.last("sendPhoto") ?? chat.last("sendMessage")).includes(name));
  }
  await chat.press("achievements");
  const picture = chat.calls.filter((call) => call.method === "sendPhoto").at(-1);
  assert.ok(picture?.upload && "data" in picture.upload);
  assert.deepEqual(actions(picture.payload), ["new:friends", "new:home"]);

  await chat.press("friends");
  assert.match(String(chat.last("editMessageText")?.text), /Do‘stingizni tanlang/);
  assert.ok(actions(chat.last("editMessageText")).includes(`friend:${mate}`));
  const before = chat.calls.filter((call) => call.method === "sendPhoto").length;
  await chat.press("friend:76561198000000003");
  await chat.press("friend:1");
  assert.equal(chat.calls.filter((call) => call.method === "sendPhoto").length, before);
  await chat.press(`friend:${mate}`);
  assert.equal(chat.calls.filter((call) => call.method === "sendPhoto").length, before + 1);

  await chat.press("invite");
  assert.match(String(chat.last("editMessageText")?.text), /invite=abcdefgh/);
  assert.match(String(chat.last("editMessageText")?.text), /Olgan kliplaringiz: 2/);
});

test("the film about connecting Steam is one press away", async () => {
  const chat = bot();
  await chat.press("fix:steam");
  await chat.press("how");
  assert.ok(actions(chat.last("editMessageText")).includes("guide"));
  await chat.press("guide");
  const film = chat.calls.filter((call) => call.method === "sendVideo").at(-1);
  assert.ok(film?.upload && "path" in film.upload);
  assert.match(film.upload.path, /steam-ulash-uz\.mp4$/);
  assert.ok(existsSync(film.upload.path));
});

test("without an analysed match the achievements are only words", async () => {
  const chat = bot();
  await chat.press("achievements");
  assert.equal(chat.last("sendPhoto"), undefined);
  assert.match(String(chat.last("editMessageText")?.text), /Match tahlil qilingach/);
});

test("the mini app stands beside every way back to the menu", async () => {
  const siteUrl = "https://nishoncs.uz";
  const chat = bot({ siteUrl });
  await chat.press("moments");
  const rows = () => chat.last("editMessageText")!.reply_markup.inline_keyboard;
  const app = { text: "📱 Ilova", web_app: { url: `${siteUrl}/app.html` } };
  assert.deepEqual(rows().at(-1), [{ text: "‹ Menyu", callback_data: "home" }, app]);
  await chat.press("home");
  assert.equal(rows().flat().filter((item) => item.web_app).length, 1);

  await chat.press("lang:ru");
  const button = chat.calls.find((call) => call.method === "setChatMenuButton")?.payload;
  assert.match(JSON.stringify(button), /"text":"Приложение"/);

  const local = bot();
  await local.press("moments");
  assert.doesNotMatch(JSON.stringify(local.calls), /web_app/);
});

test("clips are only for people in the channel, and the bot says why", async () => {
  const outside = bot({ member: false });
  for (const press of [`clip:${clip.videoId}`, `make:${moment.momentId}`, "moments"]) {
    await outside.press(press);
    const asked = outside.last("editMessageText");
    assert.match(asked?.text ?? "", /@nishoncs2/);
    assert.deepEqual(actions(asked), [undefined, "joined"]);
  }
  await outside.say("/start");
  assert.match(outside.last("sendMessage")?.text ?? "", /obuna bo‘ling/);
  assert.equal(outside.last("sendVideo"), undefined);
  assert.deepEqual(outside.events, []);
  await outside.press("joined");
  assert.equal(outside.last("answerCallbackQuery")?.show_alert, true);
  assert.deepEqual(outside.events, []);
  // Settings and deleting stay open.
  await outside.press("settings");
  assert.match(outside.last("editMessageText")?.text ?? "", /Sozlamalar/);

  const joined = bot({ held: 1 });
  await joined.press("joined");
  assert.deepEqual(joined.events, [["release"]]);
  assert.match(joined.last("answerCallbackQuery")?.text ?? "", /yuboryapman/);

  // Telegram does not answer while the bot is not an administrator there.
  const unknown = bot({ member: false, fail: "getChatMember" });
  await unknown.press(`clip:${clip.videoId}`);
  assert.ok(unknown.last("sendVideo"));
});

test("leaving the channel brings a warning and coming back brings the clips", async () => {
  const change = (from: string, to: string, username = "nishoncs2") => ({
    chat_member: {
      chat: { username },
      old_chat_member: { status: from },
      new_chat_member: { status: to, user: { id: 42, first_name: "Ali", language_code: "uz" } },
    },
  });
  const chat = bot({ held: 2 });
  await chat.update(change("member", "left"));
  assert.match(chat.last("sendMessage")?.text ?? "", /chiqibsiz/);
  await chat.update(change("left", "member"));
  assert.match(chat.last("sendMessage")?.text ?? "", /yuboryapman/);
  assert.equal(chat.calls.length, 2);
  await chat.update(change("member", "administrator"));
  await chat.update(change("member", "left", "other"));
  assert.equal(chat.calls.length, 2);

  const stranger = bot({ account: null });
  await stranger.update(change("member", "left"));
  assert.equal(stranger.calls.length, 0);
});

test("a drill starts from the match report and never replaces the one in progress", async () => {
  const fresh = bot();
  await fresh.press("new:drill:opening");
  assert.deepEqual(fresh.events, [["drill", "opening"]]);
  assert.equal(fresh.last("answerCallbackQuery")?.show_alert, true);

  const busy = bot({ drill: { kind: "together", goal: 25, before: 10, finished: false, results: [] } });
  await busy.press("new:drill:opening");
  assert.deepEqual(busy.events, []);
  assert.equal(busy.last("answerCallbackQuery")?.show_alert, true);

  const unknown = bot();
  await unknown.press("new:drill:nothing");
  assert.deepEqual(unknown.events, []);
});
