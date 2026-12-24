import assert from "node:assert/strict";
import test from "node:test";
import {
  botCommands,
  clipCaption,
  handleTelegramUpdate,
  telegramSiteUrl,
} from "../src/highlights/telegramBot.js";
import type { BotAccount, BotClip, TelegramBotStore } from "../src/highlights/telegramBotStore.js";

const clip: BotClip = {
  videoId: "00000000-0000-4000-8000-000000000001",
  momentType: "ace",
  mapName: "de_inferno",
  roundNumber: 14,
  killCount: 5,
  headshotCount: 3,
  fileId: "file-1",
};
const account: BotAccount = {
  userId: "user-1",
  steamName: "<b>Ali</b>",
  steamLinked: true,
  matchCodesSaved: true,
  notificationsEnabled: true,
  clipsUsed: 2,
  clipLimit: 5,
  matches: 3,
  moments: 9,
};

type Payload = {
  chat_id?: unknown;
  message_id?: unknown;
  video?: unknown;
  text: string;
  reply_markup: { inline_keyboard: Array<Array<{ callback_data?: string }>> };
};

function bot(options: {
  account?: BotAccount | null;
  clips?: BotClip[];
  siteUrl?: string | null;
  failVideo?: boolean;
} = {}) {
  const calls: Array<{ method: string; payload: Payload }> = [];
  const events: unknown[][] = [];
  let language: "uz" | "ru" | "en" | null = null;
  const current = options.account === undefined ? account : options.account;
  const clips = options.clips ?? [clip];
  const store: TelegramBotStore = {
    language: async (_id, detected) => language ??= detected,
    setLanguage: async (_id, next) => { language = next; },
    link: async (...args) => { events.push(["link", ...args]); return "linked"; },
    account: async () => current,
    clips: async () => clips,
    clip: async (userId, id) => {
      events.push(["clip", userId, id]);
      return clips.find((item) => item.videoId === id) ?? null;
    },
    queueClip: async (...args) => { events.push(["queue", ...args]); return true; },
    setNotifications: async (...args) => { events.push(["notify", ...args]); },
  };
  const deps = {
    store,
    siteUrl: options.siteUrl ?? null,
    call: async (method: string, payload: Record<string, unknown>) => {
      calls.push({ method, payload: payload as Payload });
      if (method === "sendVideo" && options.failVideo) throw new Error("expired");
    },
    onSendError: () => {},
  };
  const from = { id: 42, first_name: "Ali", language_code: "uz" };
  return {
    calls,
    events,
    say: (text: string, chat: object = { id: 42, type: "private" }) =>
      handleTelegramUpdate({ message: { text, chat, from } }, deps),
    press: (data: string, text: string | undefined = "menu") => handleTelegramUpdate({
      callback_query: {
        id: "q1",
        data,
        from,
        message: { message_id: 7, text, chat: { id: 42, type: "private" } },
      },
    }, deps),
  };
}

test("bot explains how to connect and never offers a localhost button", async () => {
  const guest = bot({ account: null });
  await guest.say("/start");
  assert.match(guest.calls[0].payload.text, /Steam orqali kiring/);
  assert.doesNotMatch(JSON.stringify(guest.calls), /"url"/);

  const site = { FRONTEND_ORIGIN: "http://localhost:5173" };
  assert.equal(telegramSiteUrl(site), null);
  assert.equal(
    telegramSiteUrl({ ...site, TELEGRAM_SITE_URL: "https://fragscope.vercel.app" }),
    "https://fragscope.vercel.app",
  );
});

test("bot links with a valid start code only", async () => {
  const chat = bot();
  await chat.say(`/start ${"A".repeat(43)}`);
  assert.deepEqual(chat.events, [["link", "42", "A".repeat(43), "Ali"]]);
  await chat.say("/start short");
  assert.equal(chat.events.length, 1);
});

test("bot answers in the chosen language and escapes names", async () => {
  const chat = bot();
  await chat.say("/status");
  assert.match(chat.calls[0].payload.text, /Akkaunt holati/);
  assert.match(chat.calls[0].payload.text, /&lt;b&gt;Ali/);
  assert.match(chat.calls[0].payload.text, /2 \/ 5/);

  await chat.press("lang:ru");
  assert.equal(chat.calls.at(-1)?.method, "answerCallbackQuery");
  await chat.say("/status");
  assert.match(chat.calls.at(-1)?.payload.text ?? "", /Состояние аккаунта/);
});

test("bot sends a clip again by file id and queues it when that fails", async () => {
  const chat = bot();
  await chat.say("/clips");
  assert.equal(
    chat.calls[0].payload.reply_markup.inline_keyboard[0][0].callback_data,
    `clip:${clip.videoId}`,
  );
  await chat.press(`clip:${clip.videoId}`);
  assert.equal(chat.calls[1].method, "sendVideo");
  assert.equal(chat.calls[1].payload.video, "file-1");
  assert.equal(chat.calls[2].method, "answerCallbackQuery");
  assert.ok(!chat.events.some(([name]) => name === "queue"));

  const expired = bot({ failVideo: true });
  await expired.press(`clip:${clip.videoId}`);
  assert.deepEqual(expired.events.at(-1), ["queue", "user-1", clip.videoId]);

  const forged = bot({ clips: [] });
  await forged.press("clip:00000000-0000-4000-8000-000000000009");
  assert.deepEqual(forged.calls.map((call) => call.method), ["answerCallbackQuery"]);
});

test("bot toggles delivery, edits menus and does not edit a video", async () => {
  const chat = bot();
  await chat.press("notify:off");
  assert.deepEqual(chat.events, [["notify", "user-1", false]]);
  assert.equal(chat.calls[0].method, "editMessageText");
  assert.equal(chat.calls[0].payload.message_id, 7);

  const underVideo = bot();
  await underVideo.press("clips", "");
  assert.equal(underVideo.calls[0].method, "editMessageText");
  const noText = bot();
  await handleNoText(noText);
  assert.equal(noText.calls[0].method, "sendMessage");
});

async function handleNoText(chat: ReturnType<typeof bot>) {
  await chat.press("clips", null as unknown as string);
}

test("bot stays silent in groups except for /start", async () => {
  const chat = bot();
  const group = { id: -100, type: "group" };
  await chat.say("hello", group);
  assert.equal(chat.calls.length, 0);
  await chat.say("/start", group);
  assert.equal(chat.calls[0].payload.chat_id, -100);
  assert.deepEqual(chat.events, []);
});

test("clip captions and commands fit Telegram's limits", () => {
  assert.equal(
    clipCaption(clip, "uz", null),
    "<b>ACE</b>\nInferno, 14-raund. 5 kill, 3 headshot",
  );
  assert.ok(clipCaption(clip, "ru", "<".repeat(900)).startsWith("<b>&lt;"));
  for (const commands of Object.values(botCommands)) {
    for (const { command, description } of commands) {
      assert.match(command, /^[a-z_]{1,32}$/);
      assert.ok(description.length <= 256);
    }
  }
});
