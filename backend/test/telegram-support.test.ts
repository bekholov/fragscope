import assert from "node:assert/strict";
import test from "node:test";
import { problemScreen } from "../src/highlights/support.js";
import { supportCopy } from "../src/highlights/supportCopy.js";
import type { SupportFacts, SupportStore, SupportThread } from "../src/highlights/supportStore.js";
import { handleTelegramUpdate, type BotDependencies } from "../src/highlights/telegramBot.js";
import type { BotAccount, TelegramBotStore } from "../src/highlights/telegramBotStore.js";

const account: BotAccount = {
  userId: "user-1", steamName: "<b>Ali</b>", steamLinked: true, matchCodesSaved: false,
  notificationsEnabled: true, clipsUsed: 2, clipLimit: 5, clipDays: null, nextClipDay: null, storage: null, matches: 3, moments: 9,
};
const facts: SupportFacts = {
  lastMatchAt: null, syncError: null, clip: null, finding: true, recording: true,
};
const group = { id: -1001, type: "supergroup" };

type Payload = {
  chat_id: string;
  from_chat_id: string;
  message_id: number;
  text: string;
  reply_parameters: { message_id: number };
};
type Call = { method: string; payload: Payload };

function bot(options: { group?: string | null; member?: string; fail?: string } = {}) {
  const calls: Call[] = [];
  const threads = new Map<number, SupportThread>();
  const answered: string[] = [];
  let chatId = options.group === undefined ? "-1001" : options.group;
  let asking = false;
  let sent = 0;
  let nextId = 500;
  const support: SupportStore = {
    group: async () => chatId,
    setGroup: async (id) => { chatId = id; },
    facts: async () => facts,
    listen: async (_id, minutes) => { asking = minutes > 0; },
    sentLastHour: async () => sent,
    save: async ({ groupMessageIds, telegramUserId, userMessageId }) => {
      sent += 1;
      for (const id of groupMessageIds) threads.set(id, { telegramUserId, userMessageId, language: "uz" });
    },
    thread: async (chat, id) => chat === chatId ? threads.get(id) ?? null : null,
    setAnswered: async (id) => { answered.push(id); },
  };
  const deps = {
    support,
    store: {
      user: async () => ({ language: "uz", languageChosen: true, newsEnabled: true, paperEnabled: true, asking }),
      account: async () => account,
      stopProgress: async () => {},
    } as unknown as TelegramBotStore,
    siteUrl: null,
    call: async (method: string, payload: Record<string, unknown>) => {
      calls.push({ method, payload: payload as Payload });
      if (method === options.fail) throw new Error("refused");
      if (method === "getChatMember") return { status: options.member ?? "member" };
      if (method === "getChatAdministrators") return [
        { status: "creator", user: { id: 7, is_bot: false, first_name: "Ega" } },
        { status: "administrator", user: { id: 9, is_bot: false, first_name: "Sardor <b>" } },
        { status: "administrator", is_anonymous: true, user: { id: 10, is_bot: false, first_name: "Yashirin" } },
        { status: "administrator", user: { id: 11, is_bot: true, first_name: "Bot" } },
      ];
      return method === "sendMessage" || method === "copyMessage" ? { message_id: nextId++ } : true;
    },
    onSendError: () => {},
    fileIds: new Map(),
    admin: { ids: new Set(["7"]), drafts: new Map() },
  } as unknown as BotDependencies;
  const from = { id: 42, first_name: "Vali <i>", username: "vali_cs" };
  return {
    calls, answered,
    isAsking: () => asking,
    setSent: (count: number) => { sent = count; },
    of: (method: string) => calls.filter((call) => call.method === method),
    say: (message: object) => handleTelegramUpdate({
      message: { message_id: 70, chat: { id: 42, type: "private" }, from, ...message },
    }, deps),
    press: (data: string) => handleTelegramUpdate({
      callback_query: {
        id: "q", data, from,
        message: { message_id: 7, text: "menu", chat: { id: 42, type: "private" } },
      },
    }, deps),
    inGroup: (message: object, personId = 7, chat: object = group) => handleTelegramUpdate({
      message: { message_id: 900, chat, from: { id: personId }, ...message },
    }, deps),
    pressInGroup: (messageId: number, personId = 7, data = "sup:done") => handleTelegramUpdate({
      callback_query: {
        id: "q", data, from: { id: personId }, message: { message_id: messageId, chat: group },
      },
    }, deps),
  };
}

test("a question reaches the admin's group and the reply comes back", async () => {
  const chat = bot();
  await chat.press("ask");
  assert.match(chat.of("editMessageText")[0].payload.text, /Adminga yozing/);
  assert.equal(chat.isAsking(), true);

  await chat.say({ text: "Kod <xato> deyapti" });
  const [card, thanks] = chat.of("sendMessage").map((call) => call.payload);
  assert.equal(card.chat_id, "-1001");
  assert.match(card.text, /<b>Vali &lt;i&gt;<\/b> @vali_cs \(uz\)/);
  assert.match(card.text, /Kod &lt;xato&gt; deyapti/);
  assert.match(card.text, /Steam: &lt;b&gt;Ali/);
  assert.match(card.text, /Match kodi yo‘q/);
  assert.match(thanks.text, /Adminga yetdi/);
  assert.equal(thanks.chat_id, "42");

  // More words in the same talk: no second list of facts, no second thanks.
  await chat.say({ message_id: 71, text: "yana" });
  assert.equal(chat.of("sendMessage").length, 3);
  assert.doesNotMatch(chat.of("sendMessage")[2].payload.text, /Match kodi/);
  assert.deepEqual(chat.of("setMessageReaction")[0].payload.message_id, 71);

  await chat.inGroup({ text: "Bo‘sh joysiz <kiriting>", reply_to_message: { message_id: 500 } });
  const answer = chat.of("sendMessage").at(-1)?.payload;
  assert.equal(answer?.chat_id, "42");
  assert.equal(answer?.reply_parameters.message_id, 70);
  assert.match(answer?.text ?? "", /Admin javobi<\/b>\n\nBo‘sh joysiz &lt;kiriting&gt;/);
  assert.deepEqual(chat.answered, ["42"]);
  assert.equal(chat.isAsking(), true);
});

test("a screenshot is copied to the group and answered from either message", async () => {
  const chat = bot();
  await chat.press("ask");
  await chat.say({ photo: [{ file_id: "x" }] });
  assert.equal(chat.of("copyMessage")[0].payload.chat_id, "-1001");
  const copied = chat.of("sendMessage")[0].payload.reply_parameters.message_id;
  await chat.inGroup({ photo: [{ file_id: "y" }], reply_to_message: { message_id: copied } });
  assert.equal(chat.of("copyMessage")[1].payload.chat_id, "42");
  assert.equal(chat.of("copyMessage")[1].payload.from_chat_id, "-1001");
});

test("ordinary words go nowhere, and leaving the talk ends it", async () => {
  const chat = bot();
  await chat.say({ text: "salom" });
  assert.equal(chat.of("sendMessage")[0].payload.chat_id, "42");
  await chat.press("ask");
  await chat.press("help");
  assert.equal(chat.isAsking(), false);
  await chat.say({ text: "maxfiy" });
  assert.ok(chat.of("sendMessage").every((call) => call.payload.chat_id === "42"));
});

test("without a group, or when it is refused, the person is sent to the admin", async () => {
  const none = bot({ group: null });
  await none.press("ask");
  assert.match(none.of("editMessageText")[0].payload.text, /@nishoncs_admin/);
  assert.equal(none.isAsking(), false);

  const refused = bot({ fail: "copyMessage" });
  await refused.press("ask");
  await refused.say({ poll: {} });
  assert.match(refused.of("sendMessage").at(-1)?.payload.text ?? "", /yetib bormadi/);

  const many = bot();
  await many.press("ask");
  many.setSent(20);
  await many.say({ text: "yana" });
  assert.deepEqual(many.of("sendMessage").map((call) => call.payload.chat_id), ["42"]);
});

test("only the owner names the group, and never a public one", async () => {
  const chat = bot({ group: null });
  await chat.inGroup({ text: "/support" }, 8);
  assert.equal(chat.calls.length, 0);
  await chat.inGroup({ text: "/support" }, 7, { ...group, username: "ochiq" });
  assert.match(chat.of("sendMessage")[0].payload.text, /ochiq/);
  await chat.press("ask");
  assert.equal(chat.isAsking(), false);
  await chat.inGroup({ text: "/support@nishoncs2_bot" });
  await chat.press("ask");
  assert.equal(chat.isAsking(), true);
});

test("the owner may write under the name of a group they created", async () => {
  for (const [member, allowed] of [["creator", true], ["administrator", false], ["left", false]] as const) {
    const chat = bot({ group: null, member });
    await chat.inGroup({ text: "/support", sender_chat: { id: group.id } }, 1087968824);
    assert.equal(chat.of("sendMessage").length, allowed ? 1 : 0);
    await chat.press("ask");
    assert.equal(chat.isAsking(), allowed);
  }
  // Another channel's name says nothing about the group.
  const other = bot({ group: null, member: "creator" });
  await other.inGroup({ text: "/support", sender_chat: { id: -1002 } }, 136817688);
  assert.equal(other.calls.length, 0);
});

test("an administrator who is stuck calls the others", async () => {
  const chat = bot();
  await chat.press("ask");
  await chat.say({ text: "savol" });
  await chat.inGroup({ text: "Hozir ko‘ramiz", reply_to_message: { message_id: 500 } });
  await chat.pressInGroup(500, 7, "sup:help");
  const call = chat.of("sendMessage").at(-1)?.payload;
  assert.equal(call?.chat_id, "-1001");
  assert.equal(call?.reply_parameters.message_id, 500);
  assert.match(call?.text ?? "", /tg:\/\/user\?id=9">Sardor &lt;b&gt;<\/a>, bu savolga/);
  assert.doesNotMatch(call?.text ?? "", /Ega|Yashirin|Bot/);
  assert.doesNotMatch(JSON.stringify(chat.of("editMessageReplyMarkup").at(-1)?.payload), /sup:help/);

  // A reply to the call reaches the same person.
  const callId = 500 + chat.of("sendMessage").length - 1;
  await chat.inGroup({ text: "Mana yechimi", reply_to_message: { message_id: callId } }, 7);
  const answer = chat.of("sendMessage").at(-1)?.payload;
  assert.equal(answer?.chat_id, "42");
  assert.equal(answer?.reply_parameters.message_id, 70);

  const member = bot({ member: "member" });
  await member.press("ask");
  await member.say({ text: "savol" });
  const before = member.of("sendMessage").length;
  await member.pressInGroup(500, 12, "sup:help");
  assert.equal(member.of("sendMessage").length, before);

  // The button is already gone: somebody else has just called.
  const twice = bot({ fail: "editMessageReplyMarkup" });
  await twice.press("ask");
  await twice.say({ text: "savol" });
  await twice.pressInGroup(500, 7, "sup:help");
  assert.equal(twice.of("getChatAdministrators").length, 0);
});

test("a note for the other administrators stays in the group", async () => {
  const chat = bot();
  await chat.press("ask");
  await chat.say({ text: "savol" });
  const before = chat.of("sendMessage").length;
  await chat.inGroup({ text: "// buni sen ko‘rchi", reply_to_message: { message_id: 500 } });
  await chat.inGroup({ photo: [{}], caption: "//rasm", reply_to_message: { message_id: 500 } });
  assert.equal(chat.of("sendMessage").length, before);
  assert.equal(chat.of("copyMessage").length, 0);
  assert.deepEqual(chat.answered, []);
  await chat.inGroup({ text: "https://nishoncs.uz", reply_to_message: { message_id: 500 } });
  assert.equal(chat.of("sendMessage").at(-1)?.payload.chat_id, "42");
});

test("only the group's administrators answer", async () => {
  for (const [member, allowed] of [["member", false], ["administrator", true]] as const) {
    const chat = bot({ member });
    await chat.press("ask");
    await chat.say({ text: "savol" });
    await chat.pressInGroup(500, 9);
    assert.equal(chat.answered.length, allowed ? 1 : 0);
    await chat.inGroup({ text: "javob", reply_to_message: { message_id: 500 } }, 9);
    assert.equal(chat.of("sendMessage").at(-1)?.payload.chat_id, allowed ? "42" : "-1001");
  }
  // Another group that quotes the same message number reaches nobody.
  const chat = bot();
  await chat.press("ask");
  await chat.say({ text: "savol" });
  const before = chat.calls.length;
  await chat.inGroup({ text: "x", reply_to_message: { message_id: 500 } }, 7, { id: -2, type: "group" });
  await chat.inGroup({ text: "o‘zaro gap" });
  assert.equal(chat.calls.length, before);
});

test("the bot names the reason it can see", () => {
  const see = (
    problem: "clip" | "match" | "steam",
    change: Partial<SupportFacts> = {},
    person: Partial<BotAccount> | null = { matchCodesSaved: true },
  ) => {
    const screen = problemScreen(problem, {
      language: "uz", account: person && { ...account, ...person },
      facts: person && { ...facts, ...change }, profileButton: [], failure: () => "Sababi shu.",
    });
    return `${screen.text} ${screen.buttons.flat().map((item) => item.callback_data).join(" ")}`;
  };
  const clip = (status: string) => ({ clip: { momentId: "m1", status, error: "demo_expired" } });
  assert.match(see("clip", {}, null), /Avval akkauntingizni ulang/);
  assert.match(see("clip"), /Hali klip so‘ramagansiz/);
  assert.match(see("clip", clip("queued")), /navbatda yoki yozilyapti/);
  assert.match(see("clip", { ...clip("queued"), recording: false }), /to‘xtab turibdi/);
  assert.match(see("clip", clip("failed")), /Sababi shu\..* moment:m1/s);
  assert.match(see("clip", clip("completed"), { notificationsEnabled: false }), /notify:on/);
  assert.match(see("clip", clip("completed")), /tayyor.* clips/s);
  assert.match(see("match", {}, { steamLinked: false }), /Steam ulanmagan/);
  assert.match(see("match", {}, {}), /Match kodlari kiritilmagan/);
  assert.match(see("match", { syncError: "steam_access_denied" }), /qabul qilmadi/);
  assert.match(see("match", { finding: false }), /to‘xtab turibdi/);
  assert.match(see("match", { lastMatchAt: new Date("2026-12-26T10:05:00Z") }), /26\.12, 15:05/);
  assert.match(see("steam"), /Hammasi joyida/);
  for (const problem of ["clip", "match", "steam"] as const) assert.match(see(problem), / ask help$/);
});

test("the texts fit under a picture in every language", () => {
  for (const s of Object.values(supportCopy)) {
    for (const text of Object.values(s)) {
      assert.ok(typeof text === "function" || text.length < 600);
    }
  }
});
