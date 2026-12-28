// Help inside the bot: the likely reason first, then a person. Questions go to
// the owner's private group, and an answer is a reply to the question there.
import { limitText } from "./limitText.js";
import { escapeTelegramHtml, type AppLanguage } from "./momentText.js";
import type { SupportFacts, SupportStore } from "./supportStore.js";
import { supportCopy } from "./supportCopy.js";
import type { TelegramApiMethod } from "./telegramApi.js";
import type { Button, Screen } from "./telegramBot.js";
import { botCopy } from "./telegramBotCopy.js";
import type { BotAccount } from "./telegramBotStore.js";

const adminUrl = "https://t.me/nishoncs_admin";
const askMinutes = 60;
const answerMinutes = 24 * 60;
const perHour = 20;
// Longer words are copied as they are: a message holds 4096 characters.
const longText = 3000;

export type SupportProblem = "clip" | "match" | "steam";

const helpButton: Button = { text: "🙋 Yordam kerak", callback_data: "sup:help" };
const doneButton: Button = { text: "Javob shart emas", callback_data: "sup:done" };
/** A reply that starts like this is for the other administrators only. */
const internalNote = /^\s*\/\//;

type Send = (
  method: TelegramApiMethod,
  payload: Record<string, unknown>,
) => Promise<{ ok: boolean; result?: unknown }>;

const askButton = (language: AppLanguage): Button =>
  ({ text: supportCopy[language].ask, callback_data: "ask" });

export function supportScreen(language: AppLanguage): Screen {
  const s = supportCopy[language], t = botCopy[language];
  return {
    text: s.title,
    buttons: [
      [{ text: s.clip, callback_data: "fix:clip" }],
      [{ text: s.match, callback_data: "fix:match" }],
      [{ text: s.steam, callback_data: "fix:steam" }],
      [{ ...askButton(language), style: "primary" }],
      [{ text: t.buttonHow, callback_data: "how" }, { text: t.buttonMenu, callback_data: "home" }],
    ],
  };
}

/** The reason as far as the bot can see it, with the button that helps. */
export function problemScreen(problem: SupportProblem, state: {
  language: AppLanguage;
  account: BotAccount | null;
  facts: SupportFacts | null;
  profileButton: Button[];
  failure: (code: string | null) => string;
}): Screen {
  const { language, account, facts, profileButton } = state;
  const s = supportCopy[language], t = botCopy[language];
  const guide: Button[] = [{ text: t.buttonGuide, callback_data: "guide" }];
  const moments: Button[] = [{ text: t.buttonMoments, callback_data: "moments" }];
  const clips: Button[] = [{ text: t.buttonClips, callback_data: "clips" }];

  const found = (): { text: string; buttons: Button[][] } => {
    if (!account || !facts) return { text: s.connectFirst, buttons: [profileButton, guide] };
    if (problem === "clip") {
      const clip = facts.clip;
      if (!clip) return { text: s.noClip, buttons: [moments] };
      if (clip.status === "queued" || clip.status === "processing") {
        return { text: facts.recording ? s.clipMaking : s.clipPaused, buttons: [moments] };
      }
      if (clip.status === "failed" || clip.status === "blocked") {
        return {
          text: s.clipFailed(state.failure(clip.error)),
          buttons: [[{ text: s.openMoment, callback_data: `moment:${clip.momentId}` }]],
        };
      }
      if (!account.notificationsEnabled) {
        return {
          text: s.deliveryOff,
          buttons: [[{ text: s.turnOn, callback_data: "notify:on", style: "success" }], clips],
        };
      }
      return { text: s.clipReady, buttons: [clips] };
    }
    if (!account.steamLinked) return { text: s.noSteam, buttons: [profileButton, guide] };
    if (!account.matchCodesSaved) return { text: s.noCodes, buttons: [profileButton, guide] };
    if (facts.syncError === "steam_access_denied" || facts.syncError === "steam_match_code_rejected") {
      return { text: s.badCodes, buttons: [profileButton, guide] };
    }
    if (problem === "steam") return { text: s.steamFine, buttons: [] };
    const last = facts.lastMatchAt ? `\n${s.lastMatch(dayOf(facts.lastMatchAt))}` : "";
    return { text: `${facts.finding ? s.matchFine : s.matchPaused}${last}`, buttons: [] };
  };

  const { text, buttons } = found();
  return {
    text: `<b>${s[problem]}</b>\n${text}\n\n${s.noHelp}`,
    buttons: [
      ...buttons,
      [askButton(language)],
      [{ text: t.buttonBack, callback_data: "help" }],
    ],
  };
}

const dayOf = (date: Date) => new Intl.DateTimeFormat("ru", {
  timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
}).format(date);

/** Starts listening for a question, or names the admin while no group is set. */
export async function askScreen(
  store: SupportStore,
  telegramUserId: string,
  language: AppLanguage,
): Promise<Screen> {
  const s = supportCopy[language];
  const profile: Button[] = [{ text: s.profile, url: adminUrl }];
  const back: Button[] = [{ text: s.cancel, callback_data: "help" }];
  if (!await store.group()) return { text: s.direct, buttons: [profile, back] };
  await store.listen(telegramUserId, askMinutes);
  return { text: s.write, buttons: [profile, back] };
}

export type Asker = {
  telegramUserId: string;
  name: string;
  username: string | null;
  language: AppLanguage;
};

/** What the owner sees under a question, in Uzbek like the rest of their panel. */
export function personFacts(account: BotAccount | null, facts: SupportFacts | null): string[] {
  if (!account || !facts) return ["⚠️ Akkaunt ulanmagan"];
  const mark = (good: boolean, yes: string, no: string) => good ? `✅ ${yes}` : `⚠️ ${no}`;
  const { clip } = facts;
  return [
    mark(account.steamLinked, `Steam: ${escapeTelegramHtml(account.steamName ?? "ulangan")}`, "Steam ulanmagan"),
    mark(account.matchCodesSaved, "Match kodlari bor", "Match kodi yo‘q"),
    ...(facts.syncError ? [`⚠️ Match topish: <code>${escapeTelegramHtml(facts.syncError)}</code>`] : []),
    `⚡ Matchlar: ${account.matches}${facts.lastMatchAt ? `, oxirgisi ${dayOf(facts.lastMatchAt)}` : ""}`,
    `🎬 ${limitText.uz.usage(account.clipDays)}: ${account.clipsUsed}${account.clipLimit === null || account.clipLimit >= 1_000_000 ? "" : ` / ${account.clipLimit}`}`,
    ...(clip && (clip.status === "failed" || clip.status === "blocked")
      ? [`⚠️ Oxirgi klip: <code>${escapeTelegramHtml(clip.error ?? clip.status)}</code>`]
      : []),
    ...(account.notificationsEnabled ? [] : ["🔕 Klip yuborish o‘chirilgan"]),
  ];
}

const idOf = (result: unknown): number | null => {
  const id = (result as { message_id?: unknown } | undefined)?.message_id;
  return typeof id === "number" ? id : null;
};

/** Hands one message to the group. Returns what to tell the person, if anything. */
export async function passQuestion(
  message: { id: number; text: string | null },
  asker: Asker,
  { store, send, account }: {
    store: SupportStore;
    send: Send;
    account: () => Promise<BotAccount | null>;
  },
): Promise<Screen | null> {
  const { telegramUserId, language } = asker;
  const s = supportCopy[language];
  const menu: Button[] = [{ text: botCopy[language].buttonMenu, callback_data: "home" }];
  const failed: Screen = { text: s.notSent, buttons: [[{ text: s.profile, url: adminUrl }], menu] };
  const chatId = await store.group();
  if (!chatId) return failed;
  const sent = await store.sentLastHour(telegramUserId);
  if (sent >= perHour) return { text: s.tooMany, buttons: [menu] };

  const words = message.text !== null && message.text.length <= longText ? message.text : null;
  const groupMessageIds: number[] = [];
  if (words === null) {
    const copied = idOf((await send("copyMessage", {
      chat_id: chatId, from_chat_id: telegramUserId, message_id: message.id,
    })).result);
    if (copied === null) return failed;
    groupMessageIds.push(copied);
  }
  // The state of the account is told once, not under every message in a row.
  const known = sent > 0 ? null : await account();
  const facts = sent > 0
    ? []
    : ["", ...personFacts(known, known ? await store.facts(known.userId) : null)];
  const card = idOf((await send("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text: [
      `👥 <b>${escapeTelegramHtml(asker.name)}</b>${asker.username ? ` @${asker.username}` : ""} (${language})`,
      ...(words === null ? [] : ["", escapeTelegramHtml(words)]),
      ...facts,
    ].join("\n"),
    ...(groupMessageIds[0]
      ? { reply_parameters: { message_id: groupMessageIds[0], allow_sending_without_reply: true } }
      : {}),
    link_preview_options: { is_disabled: true },
    reply_markup: {
      inline_keyboard: [[
        ...(asker.username ? [{ text: "Profiliga yozish", url: `https://t.me/${asker.username}` }] : []),
        doneButton,
      ], [helpButton]],
    },
  })).result);
  if (card !== null) groupMessageIds.push(card);
  if (groupMessageIds.length === 0) return failed;
  await store.save({ chatId, groupMessageIds, telegramUserId, userMessageId: message.id });
  if (sent === 0) return { text: s.sent, buttons: [menu] };
  // Later words in the same talk get a quiet sign instead of one more message.
  await send("setMessageReaction", {
    chat_id: telegramUserId, message_id: message.id,
    reaction: [{ type: "emoji", emoji: "👌" }],
  });
  return null;
}

type GroupMessage = {
  message_id?: unknown;
  text?: unknown;
  caption?: unknown;
  reply_markup?: { inline_keyboard?: Button[][] };
  chat?: { id?: unknown; type?: unknown; username?: unknown };
  from?: { id?: unknown; is_bot?: unknown };
  sender_chat?: { id?: unknown };
  reply_to_message?: { message_id?: unknown; from?: { is_bot?: unknown } };
};

type Administrator = {
  user?: { id?: unknown; is_bot?: unknown; first_name?: unknown };
  is_anonymous?: unknown;
};

/** Names the other administrators, so that Telegram notifies them. */
async function callOthers(send: Send, chatId: string, callerId: unknown): Promise<string> {
  const { result } = await send("getChatAdministrators", { chat_id: chatId });
  const names = (Array.isArray(result) ? result as Administrator[] : [])
    // Someone who hides behind the group's name is not named here either.
    .filter(({ user, is_anonymous }) => typeof user?.id === "number" && user.is_bot !== true &&
      user.id !== callerId && is_anonymous !== true)
    .slice(0, 10)
    .map(({ user }) =>
      `<a href="tg://user?id=${user?.id}">${escapeTelegramHtml(String(user?.first_name || "Admin"))}</a>`);
  return names.length > 0 ? names.join(", ") : "Adminlar";
}

/** Everything that happens in the admin's group. True when it was dealt with. */
export async function handleSupportGroup(
  update: {
    message?: GroupMessage;
    callback_query?: {
      id?: unknown; data?: unknown; from?: { id?: unknown }; message?: GroupMessage;
    };
  },
  { store, send, ownerIds }: { store: SupportStore; send: Send; ownerIds: ReadonlySet<string> },
): Promise<boolean> {
  const query = update.callback_query;
  const message = query?.message ?? update.message;
  const chat = message?.chat;
  if (!message || !chat || typeof chat.id !== "number" ||
    (chat.type !== "group" && chat.type !== "supergroup")) return false;
  const chatId = String(chat.id);
  const personId = query ? query.from?.id : message.from?.id;
  const reply = (text: string) => send("sendMessage", {
    chat_id: chatId, text,
    reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
  });

  // Telegram hides who writes under the group's name. Such a message counts as the
  // owner's only in a group the owner created: anyone can add the bot to their own.
  const fromOwner = async () => {
    if (ownerIds.has(String(personId))) return true;
    if (message.sender_chat?.id !== chat.id) return false;
    for (const ownerId of ownerIds) {
      const member = await send("getChatMember", { chat_id: chatId, user_id: Number(ownerId) });
      if ((member.result as { status?: unknown } | undefined)?.status === "creator") return true;
    }
    return false;
  };

  // Only the owner decides where people's questions go.
  if (!query && typeof message.text === "string" && /^\/support(@\w+)?\s*$/i.test(message.text) &&
    await fromOwner()) {
    if (chat.username) {
      await reply("Bu guruh ochiq, savollarni hamma ko‘radi. Avval guruhni yoping, keyin /support ni qayta yozing.");
      return true;
    }
    await store.setGroup(chatId);
    await reply("Tayyor. Odamlarning savollari shu guruhga keladi. Javob berish uchun savolga Reply qiling, buni guruhning har bir admini qila oladi.\n\nHal bo‘lmasa, savol ostidagi “Yordam kerak”ni bosing. // bilan boshlangan Reply odamga yuborilmaydi, faqat adminlar ko‘radi.");
    return true;
  }
  if (await store.group() !== chatId) return false;

  const mayAnswer = async () => {
    if (ownerIds.has(String(personId))) return true;
    // An administrator who writes under the group's name.
    if (!query && message.sender_chat?.id === chat.id) return true;
    if (typeof personId !== "number" || (!query && message.from?.is_bot === true)) return false;
    const member = await send("getChatMember", { chat_id: chatId, user_id: personId });
    const status = (member.result as { status?: unknown } | undefined)?.status;
    return status === "creator" || status === "administrator";
  };

  if (query) {
    let notice = "Bu tugma eskirgan.";
    if (query.data === "sup:done" && typeof message.message_id === "number") {
      const thread = await store.thread(chatId, message.message_id);
      if (!await mayAnswer()) notice = "Buni faqat guruh adminlari qila oladi.";
      else if (thread) {
        await store.setAnswered(thread.telegramUserId);
        await send("editMessageReplyMarkup", { chat_id: chatId, message_id: message.message_id });
        notice = "Yopildi.";
      }
    } else if (query.data === "sup:help" && typeof message.message_id === "number") {
      const thread = await store.thread(chatId, message.message_id);
      if (!await mayAnswer()) notice = "Buni faqat guruh adminlari qila oladi.";
      else if (thread) {
        // The button moves to the call, so that one question does not call twice.
        const moved = await send("editMessageReplyMarkup", {
          chat_id: chatId, message_id: message.message_id,
          reply_markup: {
            inline_keyboard: (message.reply_markup?.inline_keyboard ?? [[doneButton]])
              .map((row) => row.filter((button) => button.callback_data !== "sup:help"))
              .filter((row) => row.length > 0),
          },
        });
        const call = moved.ok ? idOf((await send("sendMessage", {
          chat_id: chatId,
          parse_mode: "HTML",
          text: `🙋 ${await callOthers(send, chatId, personId)}, bu savolga yordam kerak. Javobni shu xabarga yoki savolning o‘ziga Reply qiling.`,
          reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
          reply_markup: { inline_keyboard: [[doneButton], [helpButton]] },
        })).result) : null;
        // Saved like a new question: it waits for an answer again.
        if (call !== null) {
          await store.save({ chatId, groupMessageIds: [call], ...thread });
          notice = "Boshqa adminlar chaqirildi.";
        }
      }
    }
    await send("answerCallbackQuery", { callback_query_id: query.id, text: notice });
    return true;
  }

  const question = message.reply_to_message;
  if (typeof question?.message_id !== "number" || typeof message.message_id !== "number") return true;
  const thread = await store.thread(chatId, question.message_id);
  // People in the group also talk among themselves.
  if (!thread) return true;
  if (!await mayAnswer()) {
    await reply("Faqat guruh adminlari javob bera oladi.");
    return true;
  }
  const words = typeof message.text === "string" ? message.text : message.caption;
  if (typeof words === "string" && internalNote.test(words)) {
    await send("setMessageReaction", {
      chat_id: chatId, message_id: message.message_id,
      reaction: [{ type: "emoji", emoji: "✍" }],
    });
    return true;
  }
  const s = supportCopy[thread.language];
  const common = {
    chat_id: thread.telegramUserId,
    reply_parameters: { message_id: thread.userMessageId, allow_sending_without_reply: true },
    reply_markup: {
      inline_keyboard: [[
        { text: s.again, callback_data: "new:ask" },
        { text: botCopy[thread.language].buttonMenu, callback_data: "new:home" },
      ]],
    },
  };
  const delivered = typeof message.text === "string" && message.text.length <= longText
    ? await send("sendMessage", {
        ...common, parse_mode: "HTML",
        text: `${s.answer}\n\n${escapeTelegramHtml(message.text)}`,
      })
    : await send("copyMessage", {
        ...common, from_chat_id: chatId, message_id: message.message_id,
      });
  if (!delivered.ok) {
    await reply("⚠️ Javob yetib bormadi. Bu odam botni bloklagan bo‘lishi mumkin.");
    return true;
  }
  await store.setAnswered(thread.telegramUserId);
  // They can simply write back.
  await store.listen(thread.telegramUserId, answerMinutes);
  await send("setMessageReaction", {
    chat_id: chatId, message_id: message.message_id,
    reaction: [{ type: "emoji", emoji: "👍" }],
  });
  return true;
}
