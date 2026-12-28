import { clipFormats, type ClipFormat } from "./renderRoutes.js";
import { unlimitedClips } from "./subscriptions.js";
import { fileURLToPath } from "node:url";
import { handleAdminInput, type AdminDependencies } from "./telegramAdmin.js";
import { channelName, channelScreen, isChannelMember, isInside } from "./channelMembership.js";
import { limitText } from "./limitText.js";
import type { ClipProgress, ClipStep } from "./clipProgress.js";
import type { TelegramApiMethod, TelegramUpload } from "./telegramApi.js";
import {
  botCopy,
  languageButtons,
  languagePrompt,
} from "./telegramBotCopy.js";
import type {
  BotAccount,
  BotUser,
  BotClip,
  ClipFacts,
  BotMoment,
  TelegramBotStore,
} from "./telegramBotStore.js";
import {
  appLanguages,
  escapeTelegramHtml,
  mapTitle,
  momentBadge,
  momentFacts,
  momentTitle,
  type AppLanguage,
} from "./momentText.js";
import { isTelegramLinkCode } from "./telegramLinking.js";
import { achievementCards } from "../statistics/achievementCards.js";
import type { Achievements } from "../statistics/achievements.js";
import { coachText, drillKinds, peppersOf } from "../statistics/coachText.js";
import type { FriendList } from "../statistics/friends.js";
import { renderAchievementsImage, renderFriendsImage } from "../statistics/friendsImage.js";
import {
  clipsPerFriend,
  friendsNotes,
  friendsPerMonth,
  friendsText,
  inviteShareUrl,
} from "../statistics/friendsText.js";
import type { Invite } from "../statistics/invites.js";
import {
  askScreen, handleSupportGroup, passQuestion, problemScreen, supportScreen,
} from "./support.js";
import { supportCopy } from "./supportCopy.js";
import type { SupportStore } from "./supportStore.js";

type TelegramUser = {
  id?: unknown;
  is_bot?: unknown;
  username?: unknown;
  first_name?: unknown;
  last_name?: unknown;
  language_code?: unknown;
};

type TelegramMessage = {
  message_id?: unknown;
  reply_to_message?: { message_id?: unknown };
  sender_chat?: { id?: unknown };
  text?: unknown;
  photo?: unknown;
  chat?: { id?: unknown; type?: unknown; username?: unknown };
  from?: TelegramUser;
};

export type TelegramUpdate = {
  update_id?: unknown;
  message?: TelegramMessage;
  callback_query?: {
    id?: unknown;
    data?: unknown;
    from?: TelegramUser;
    message?: TelegramMessage;
  };
  my_chat_member?: {
    chat?: { type?: unknown };
    from?: TelegramUser;
    new_chat_member?: { status?: unknown };
  };
  // Someone joined or left the channel.
  chat_member?: {
    chat?: { username?: unknown };
    old_chat_member?: { status?: unknown };
    new_chat_member?: { status?: unknown; user?: TelegramUser };
  };
};

export type Button = {
  text: string;
  callback_data?: string;
  url?: string;
  // A page that opens inside Telegram and receives signed sign-in data.
  web_app?: { url: string };
  // Telegram's own button colours: blue, green, red.
  style?: "primary" | "success" | "danger";
};
export type Screen = { text: string; buttons: Button[][] };

export type BotDependencies = {
  store: TelegramBotStore;
  support: SupportStore;
  siteUrl: string | null;
  call: (
    method: TelegramApiMethod,
    payload: Record<string, unknown>,
    upload?: TelegramUpload,
  ) => Promise<unknown>;
  onSendError: (error: unknown) => void;
  admin: AdminDependencies;
  // Telegram's ids of already uploaded pictures, so each is uploaded once.
  fileIds: Map<string, string>;
};

const pageSize = 5;
const gatedCommands = new Set(["moments", "clips", "achievements", "friends", "invite"]);
// Failures that would only repeat, so no "try again" is offered.
export const finalFailures = new Set([
  "demo_expired",
  "clip_boundaries_unavailable",
  "subscription_required",
  "rendering_disabled",
]);
// Open to people outside the channel: the language, the settings and deleting.
const openActions = new Set([
  "lang", "language", "help", "how", "fix", "ask", "guide", "settings", "status", "notifications", "notify", "news", "paper", "passon",
  "unlink", "sample", "drop", "dropyes", "home", "joined", "drill",
]);
const uuidPattern = /^[0-9a-f-]{36}$/;

const assetFile = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const pictures = {
  language: assetFile("../../assets/bot/language.jpg"),
  uz: assetFile("../../assets/bot/welcome-uz.jpg"),
  ru: assetFile("../../assets/bot/welcome-ru.jpg"),
  en: assetFile("../../assets/bot/welcome-en.jpg"),
};
const linkedPicture = assetFile("../../assets/bot/linked.jpg");
const failurePictures = {
  failed: assetFile("../../assets/bot/failed.jpg"),
  limit: assetFile("../../assets/bot/limit.jpg"),
};
const limitFailures = new Set([
  "monthly_highlight_limit_reached", "clip_day_limit_reached", "clip_two_day_limit_reached",
  "video_storage_limit_reached",
]);

/** Qoplon's picture for a clip that could not be made. */
export function failurePicture(code: string | null): string {
  return limitFailures.has(code ?? "") ? failurePictures.limit : failurePictures.failed;
}
const siteFilm = (name: "klip-namuna" | "steam-ulash", language: AppLanguage) =>
  assetFile(`../../../public/media/${name}-${language}.mp4`);

// Telegram refuses buttons that point at localhost, so they need a public site.
export function telegramSiteUrl(
  config: { TELEGRAM_SITE_URL?: string; FRONTEND_ORIGIN: string },
): string | null {
  if (config.TELEGRAM_SITE_URL) return config.TELEGRAM_SITE_URL;
  return config.FRONTEND_ORIGIN.startsWith("https://") ? config.FRONTEND_ORIGIN : null;
}

export function detectLanguage(value: unknown): AppLanguage {
  const code = typeof value === "string" ? value.slice(0, 2).toLowerCase() : "";
  return appLanguages.find((language) => language === code) ?? "en";
}

function safeTelegramId(value: unknown): string | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? String(value)
    : null;
}

function displayName(user: TelegramUser): string | null {
  if (typeof user.username === "string" && user.username) return user.username;
  const name = [user.first_name, user.last_name]
    .filter((part): part is string => typeof part === "string" && part.trim() !== "")
    .join(" ");
  return name || null;
}

function parseCommand(text: unknown): { name: string; argument: string | null } | null {
  if (typeof text !== "string") return null;
  const match = text.trim().match(/^\/([a-z_]{1,32})(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?/i);
  return match ? { name: match[1].toLowerCase(), argument: match[2] ?? null } : null;
}

function uploadedFileId(result: unknown): string | null {
  const message = result as {
    photo?: Array<{ file_id?: unknown }>;
    video?: { file_id?: unknown };
  } | null;
  const id = message?.photo?.at(-1)?.file_id ?? message?.video?.file_id;
  return typeof id === "string" ? id : null;
}

export function isUnchanged(error: unknown): boolean {
  const description = (error as { description?: unknown } | null)?.description;
  return typeof description === "string" && description.includes("message is not modified");
}

export async function handleTelegramUpdate(
  update: TelegramUpdate,
  deps: BotDependencies,
): Promise<void> {
  const { store, support, siteUrl, call, onSendError, fileIds } = deps;
  const membership = update.my_chat_member;
  if (membership) {
    const id = safeTelegramId(membership.from?.id);
    if (id && membership.chat?.type === "private") {
      await store.setBlocked(id, membership.new_chat_member?.status === "kicked");
    }
    return;
  }

  const change = update.chat_member;
  if (change) {
    await followChannel(change, deps);
    return;
  }

  const send = async (
    method: TelegramApiMethod,
    payload: Record<string, unknown>,
    upload?: TelegramUpload,
  ): Promise<{ ok: boolean; result?: unknown }> => {
    try {
      return { ok: true, result: await call(method, payload, upload) };
    } catch (error) {
      if (isUnchanged(error)) return { ok: true };
      onSendError(error);
      return { ok: false };
    }
  };

  if (await handleSupportGroup(update, { store: support, send, ownerIds: deps.admin.ids })) return;

  const query = update.callback_query;
  const user = query?.from ?? update.message?.from;
  const message = query ? query.message : update.message;
  const telegramUserId = safeTelegramId(user?.id);
  if (!user || user.is_bot === true || !telegramUserId) return;

  const command = query ? null : parseCommand(message?.text);
  if (message?.chat?.type !== "private" || safeTelegramId(message.chat.id) !== telegramUserId) {
    // In a group, only an explicit /start gets an answer.
    if (command?.name === "start" && typeof message?.chat?.id === "number") {
      await send("sendMessage", {
        chat_id: message.chat.id,
        text: botCopy[detectLanguage(user.language_code)].privateOnly,
      });
    }
    return;
  }

  const botUser = await store.user(telegramUserId, detectLanguage(user.language_code));
  let language = botUser.language;
  let t = botCopy[language];
  let notice: string | undefined;
  let alert = false;
  let languageChanged = false;

  const keyboard = (buttons: Button[][]) => ({
    inline_keyboard: withAppButton(buttons.filter((row) => row.length > 0), siteUrl, language),
  });
  // The button beside the message field, in the person's own language.
  const nameAppButton = async () => {
    if (!siteUrl) return;
    await send("setChatMenuButton", {
      chat_id: telegramUserId, menu_button: appMenuButton(siteUrl, language),
    });
  };
  // Buttons under a match report open a new message, so the report stays.
  const keepsMessage = typeof query?.data === "string" && query.data.startsWith("new:");
  if (query && keepsMessage) query.data = String(query.data).slice("new:".length);
  const pressedMessage = query && !keepsMessage && typeof message.message_id === "number"
    ? { id: message.message_id, isPhoto: Array.isArray(message.photo), isText: typeof message.text === "string" }
    : null;

  // The message is about to say something else, so it stops being updated.
  if (pressedMessage) await store.stopProgress(telegramUserId, pressedMessage.id);

  // A pressed button changes its own message instead of adding another one.
  const show = async (
    screen: Screen,
  ): Promise<{ messageId: number; isPhoto: boolean } | null> => {
    const payload = {
      chat_id: telegramUserId,
      parse_mode: "HTML",
      reply_markup: keyboard(screen.buttons),
    };
    if (pressedMessage?.isPhoto || pressedMessage?.isText) {
      const edited = await send(
        pressedMessage.isPhoto ? "editMessageCaption" : "editMessageText",
        {
          ...payload,
          message_id: pressedMessage.id,
          [pressedMessage.isPhoto ? "caption" : "text"]: screen.text,
        },
      );
      if (edited.ok) return { messageId: pressedMessage.id, isPhoto: pressedMessage.isPhoto };
    }
    const sent = await send("sendMessage", { ...payload, text: screen.text });
    const messageId = (sent.result as { message_id?: unknown } | undefined)?.message_id;
    return typeof messageId === "number" ? { messageId, isPhoto: false } : null;
  };

  // Shows a screen under a picture; without the picture, as plain text.
  const showPicture = async (name: keyof typeof pictures, screen: Screen) => {
    const known = fileIds.get(name);
    const base = {
      chat_id: telegramUserId,
      reply_markup: keyboard(screen.buttons),
    };
    const text = { caption: screen.text, parse_mode: "HTML" };
    const file = { path: pictures[name], type: "image/jpeg" };
    const sent = pressedMessage?.isPhoto
      ? await send("editMessageMedia", {
          ...base,
          message_id: pressedMessage.id,
          media: { type: "photo", media: known ?? "attach://picture", ...text },
        }, known ? undefined : { field: "picture", ...file })
      : await send("sendPhoto", {
          ...base,
          ...text,
          ...(known ? { photo: known } : {}),
        }, known ? undefined : { field: "photo", ...file });
    if (!sent.ok) {
      fileIds.delete(name);
      await show(screen);
      return;
    }
    const fileId = uploadedFileId(sent.result);
    if (fileId) fileIds.set(name, fileId);
  };

  const siteButton = (text: string, style?: Button["style"]): Button[] =>
    siteUrl ? [{ text, url: `${siteUrl}/#dashboard`, ...(style ? { style } : {}) }] : [];
  // The mini app; Telegram opens it only from a public address.
  const appButton = (style?: Button["style"]): Button[] => siteUrl
    ? [{ text: t.buttonApp, web_app: { url: `${siteUrl}/app.html` }, ...(style ? { style } : {}) }]
    : [];
  const menuButton = (): Button => ({ text: t.buttonMenu, callback_data: "home" });
  const limits = limitText[language];
  const clipsUsed = (account: BotAccount) => account.clipLimit === null
    ? String(account.clipsUsed)
    : `${account.clipsUsed} / ${account.clipLimit >= unlimitedClips ? "∞" : account.clipLimit}`;

  const homeScreen = (account: BotAccount | null): Screen => {
    const name = escapeTelegramHtml(
      account?.steamName ??
        (typeof user.first_name === "string" && user.first_name.trim()
          ? user.first_name
          : displayName(user) ?? "CS2"),
    ).slice(0, 64);
    if (!account) {
      return {
        text: [
          t.hello(name),
          t.introGuest,
          "",
          t.gift,
          "",
          `<b>${t.stepsTitle}</b>`,
          ...t.steps.map((step, index) => `${index + 1}. ${step}`),
          "",
          t.safe,
        ].join("\n"),
        buttons: [
          siteButton(t.buttonConnect, "success"),
          appButton(),
          [{ text: t.buttonSample, callback_data: "sample", style: "primary" }],
          [{ text: t.buttonGuide, callback_data: "guide" }],
          [
            { text: t.buttonHow, callback_data: "how" },
            { text: t.buttonLanguage, callback_data: "language" },
          ],
          [{ text: t.buttonHelp, callback_data: "help" }],
        ],
      };
    }
    const missing = !account.steamLinked
      ? t.introSteam
      : account.matchCodesSaved ? null : t.introCodes;
    return {
      text: [
        t.hello(name),
        missing ?? t.introReady,
        ...(missing && account.matches === 0 ? ["", t.gift] : []),
        "",
        `${t.matches}: <b>${account.matches}</b>`,
        `${t.moments}: <b>${account.moments}</b>`,
        `${limits.usage(account.clipDays)}: <b>${clipsUsed(account)}</b>`,
        ...(account.nextClipDay ? [limits.next(account.nextClipDay)] : []),
      ].join("\n"),
      buttons: [
        missing ? siteButton(t.buttonProfile, "success") : [],
        missing ? [{ text: t.buttonGuide, callback_data: "guide" }] : [],
        appButton(missing ? undefined : "success"),
        [
          { text: t.buttonMoments, callback_data: "moments", style: "primary" },
          { text: t.buttonClips, callback_data: "clips", style: "primary" },
        ],
        [
          { text: t.buttonAchievements, callback_data: "achievements" },
          { text: t.buttonFriends, callback_data: "friends" },
        ],
        [{ text: t.buttonInvite, callback_data: "invite" }],
        [
          { text: t.buttonSettings, callback_data: "settings" },
          { text: t.buttonHelp, callback_data: "help" },
        ],
        missing ? [] : siteButton(t.buttonSite),
      ],
    };
  };

  const settingsScreen = (
    account: BotAccount | null,
    { newsEnabled: news, paperEnabled: paper }: Pick<BotUser, "newsEnabled" | "paperEnabled"> = botUser,
  ): Screen => ({
    text: [
      `<b>${t.settingsTitle}</b>`,
      ...(account
        ? [
            `Steam: ${account.steamLinked ? escapeTelegramHtml(account.steamName ?? t.yes) : t.no}`,
            `${t.codes}: ${account.matchCodesSaved ? t.yes : t.no}`,
            `${limits.usage(account.clipDays)}: ${clipsUsed(account)}`,
          ]
        : [t.notLinked]),
    ].join("\n"),
    buttons: [
      account
        ? [{
            text: t.delivery(account.notificationsEnabled),
            callback_data: account.notificationsEnabled ? "notify:off" : "notify:on",
            ...(account.notificationsEnabled ? {} : { style: "success" as const }),
          }]
        : siteButton(t.buttonConnect, "success"),
      account ? [{ text: t.paper.toggle(paper), callback_data: paper ? "paper:off" : "paper:on" }] : [],
      [{ text: t.news(news), callback_data: news ? "news:off" : "news:on" }],
      [{ text: t.buttonLanguage, callback_data: "language" }],
      account ? [{ text: t.buttonUnlink, callback_data: "unlink", style: "danger" }] : [],
      [menuButton()],
    ],
  });

  const label = (item: ClipFacts) => [
    `${momentBadge(item.momentType, item.killCount)} ${momentTitle(item.momentType, language)}`,
    mapTitle(item.mapName),
    t.round(item.roundNumber),
  ].filter((part) => part !== null).join(", ");

  const pager = (action: string, page: number, hasNext: boolean): Button[] => [
    ...(page > 0 ? [{ text: t.buttonPrevious, callback_data: `${action}:${page - 1}` }] : []),
    ...(hasNext ? [{ text: t.buttonNext, callback_data: `${action}:${page + 1}` }] : []),
  ];

  const momentScreen = (moment: BotMoment, account: BotAccount, chosen: ClipChoice): Screen => {
    if (moment.progress) {
      return clipProgressScreen(moment, moment.progress, language, account.notificationsEnabled);
    }
    const failed = moment.renderStatus === "failed" || moment.renderStatus === "blocked";
    const state = failed
      ? `⚠️ ${failureReason(moment.renderError, language)}`
      : [
          `${limits.usage(account.clipDays)}: ${clipsUsed(account)}`,
          ...(account.nextClipDay ? [limits.next(account.nextClipDay)] : []),
        ].join("\n");
    // A failed clip is made again the way it was first asked for.
    const { format } = chosen;
    const voices = chosen.voices && moment.hasVoices;
    const press = (action: "moment" | "make", next: ClipChoice) =>
      `${action}:${moment.momentId}:${writeChoice(next)}`;
    return {
      text: [
        clipCaption(moment, language, null),
        state,
        failed ? null : t.format.cost(format === "both" ? 2 : 1),
        moment.hasVoices && !failed ? t.voices.note(voices) : null,
      ]
        .filter((part) => part !== null).join("\n\n"),
      buttons: [
        failed ? [] : clipFormats.map((item) => ({
          text: `${item === format ? "✅ " : ""}${t.format[item]}`,
          callback_data: press("moment", { voices, format: item }),
        })),
        moment.hasVoices && !failed ? [{
          text: t.voices.toggle(voices),
          callback_data: press("moment", { voices: !voices, format }),
        }] : [],
        failed && finalFailures.has(moment.renderError ?? "") ? [] : [{
          text: failed ? t.buttonRetry : t.buttonCreate,
          callback_data: failed ? `make:${moment.momentId}` : press("make", { voices, format }),
          style: "success",
        }],
        [{ text: t.buttonBack, callback_data: "moments" }, menuButton()],
      ],
    };
  };

  // While its clip is being made, the message keeps itself up to date.
  const showMoment = async (
    moment: BotMoment, account: BotAccount, chosen = readChoice(undefined),
  ) => {
    const screen = momentScreen(moment, account, chosen);
    const shown = await show(screen);
    if (shown && moment.progress) {
      await store.watchProgress({
        ...shown,
        telegramUserId,
        userId: account.userId,
        momentId: moment.momentId,
        shownText: screen.text,
      });
    }
  };

  // Drawn for this person, so it is always a new message and is never kept.
  const sendPicture = async (picture: Uint8Array, buttons: Button[][]) => (await send(
    "sendPhoto",
    { chat_id: telegramUserId, reply_markup: keyboard(buttons) },
    { field: "photo", type: "image/png", data: picture, name: "nishon.png" },
  )).ok;

  const showHome = async () => {
    const screen = homeScreen(await store.account(telegramUserId));
    // Under its picture the menu only needs new words.
    if (pressedMessage?.isPhoto && !languageChanged) await show(screen);
    else if (pressedMessage?.isText) await show(screen);
    else await showPicture(language, screen);
  };
  // Telegram keeps each film after the first time it is sent.
  const sendFilm = async (
    name: string, path: string, width: number, height: number, caption: string,
  ): Promise<boolean> => {
    const known = fileIds.get(name);
    const sent = await send("sendVideo", {
      chat_id: telegramUserId,
      supports_streaming: true,
      width,
      height,
      caption,
      parse_mode: "HTML",
      ...(known ? { video: known } : {}),
    }, known ? undefined : { field: "video", path, type: "video/mp4" });
    const fileId = uploadedFileId(sent.result);
    if (fileId) fileIds.set(name, fileId);
    if (!sent.ok) fileIds.delete(name);
    return sent.ok;
  };
  const sendSample = () =>
    sendFilm(`sample-${language}`, siteFilm("klip-namuna", language), 960, 540, t.sampleCaption);
  const sendGuide = () =>
    sendFilm(`guide-${language}`, siteFilm("steam-ulash", language), 1080, 1080, t.guideCaption);
  const showLanguages = () => showPicture("language", {
    text: languagePrompt,
    buttons: appLanguages.map((item) => [{
      text: languageButtons[item],
      callback_data: `lang:${item}`,
      ...(botUser.languageChosen && item === language ? { style: "primary" as const } : {}),
    }]),
  });

  const needsAccount = async (run: (account: BotAccount) => Promise<void>) => {
    const account = await store.account(telegramUserId);
    if (account) await run(account);
    else {
      await show({
        text: t.notLinked,
        buttons: [siteButton(t.buttonConnect, "success"), [menuButton()]],
      });
    }
  };

  const open = async (name: string, value?: string): Promise<boolean> => {
    const page = Math.min(1000, Math.max(0, Number.parseInt(value ?? "0", 10) || 0));
    switch (name) {
      case "home":
        await showHome();
        return true;
      case "language":
        await showLanguages();
        return true;
      case "help":
        await show(supportScreen(language));
        return true;
      case "fix": {
        const problem = (["clip", "match", "steam"] as const).find((item) => item === value);
        if (!problem) return open("help");
        const account = await store.account(telegramUserId);
        // A ready clip waits for them to join, and that is the whole reason.
        if (problem === "clip" && account && !await isMember()) await askToJoin();
        else {
          await show(problemScreen(problem, {
            language,
            account,
            facts: account ? await support.facts(account.userId) : null,
            profileButton: siteButton(account ? t.buttonProfile : t.buttonConnect, "success"),
            failure: (code) => failureReason(code, language),
          }));
        }
        return true;
      }
      case "ask":
        await show(await askScreen(support, telegramUserId, language));
        return true;
      case "how":
        await show({
          text: t.help,
          buttons: [
            [{ text: t.buttonSample, callback_data: "sample" }, {
              text: t.buttonInvite, callback_data: "invite",
            }],
            [{ text: t.buttonGuide, callback_data: "guide" }],
            [{ text: t.buttonBack, callback_data: "help" }, menuButton()],
          ],
        });
        return true;
      case "settings":
      case "status":
      case "notifications":
        await show(settingsScreen(await store.account(telegramUserId)));
        return true;
      case "moments":
        await needsAccount(async (account) => {
          const items = await store.moments(account.userId, pageSize + 1, page * pageSize);
          await show({
            text: items.length > 0 ? t.momentsTitle : t.momentsEmpty,
            buttons: [
              ...items.slice(0, pageSize).map((item) => [{
                text: `${label(item)}${item.renderStatus === "queued" || item.renderStatus === "processing" ? " ⏳" : ""}`,
                callback_data: `moment:${item.momentId}`,
              }]),
              pager("moments", page, items.length > pageSize),
              [{ text: t.buttonClips, callback_data: "clips" }, menuButton()],
            ],
          });
        });
        return true;
      case "clips":
        await needsAccount(async (account) => {
          const items = await store.clips(account.userId, pageSize + 1, page * pageSize);
          await show({
            text: items.length > 0 ? t.clipsTitle : t.clipsEmpty,
            buttons: [
              ...items.slice(0, pageSize).map((item) => [{
                text: label(item),
                callback_data: `clip:${item.videoId}`,
              }]),
              pager("clips", page, items.length > pageSize),
              [{ text: t.buttonMoments, callback_data: "moments" }, menuButton()],
            ],
          });
        });
        return true;
      case "achievements":
        await needsAccount(async (account) => {
          const achievements = await store.achievements(account.userId);
          if (achievements.matches === 0 || !await sendPicture(
            await renderAchievementsImage(achievements, language), [[
              { text: t.buttonFriends, callback_data: "new:friends" },
              { text: t.buttonMenu, callback_data: "new:home" },
            ]],
          )) await show(achievementsScreen(achievements, language));
        });
        return true;
      case "friends":
        await needsAccount(async (account) => {
          await show(friendsScreen(await store.friends(account.userId), language));
        });
        return true;
      case "invite":
        await needsAccount(async (account) => {
          await show(inviteScreen(await store.invite(account.userId), language));
        });
        return true;
      default:
        return false;
    }
  };

  const isMember = () => isChannelMember(call, telegramUserId, onSendError);
  const askToJoin = async () => { await show(channelScreen("ask", language)); };

  const handledByAdmin = await handleAdminInput({
    telegramUserId,
    command: command?.name ?? null,
    data: typeof query?.data === "string" ? query.data : null,
    messageId: !query && typeof message.message_id === "number" ? message.message_id : null,
    show: async (screen) => { await show(screen); },
    send: async (method, payload) => (await send(method, payload)).ok,
    onError: onSendError,
  }, deps.admin);

  // Going elsewhere in the bot ends the talk with the admin.
  const asking = botUser.asking && !query && !command;
  if (botUser.asking && !asking) await support.listen(telegramUserId, 0);

  if (handledByAdmin) {
    // The admin panel has already answered.
  } else if (asking && typeof message.message_id === "number") {
    const answer = await passQuestion(
      { id: message.message_id, text: typeof message.text === "string" ? message.text : null },
      {
        telegramUserId,
        language,
        name: [user.first_name, user.last_name]
          .filter((part) => typeof part === "string" && part.trim() !== "").join(" ") || "Ismsiz",
        username: typeof user.username === "string" && user.username ? user.username : null,
      },
      { store: support, send, account: () => store.account(telegramUserId) },
    );
    if (answer) await show(answer);
  } else if (!query) {
    if (command?.name === "start" && command.argument === "ask" && botUser.languageChosen) {
      await open("ask");
    } else if (command?.name === "start") {
      if (command.argument && isTelegramLinkCode(command.argument)) {
        const result = await store.link(telegramUserId, command.argument, displayName(user));
        // Connecting the bot is asking for clips; Settings can turn them off.
        const account = result === "linked" ? await store.account(telegramUserId) : null;
        if (account) await store.setNotifications(account.userId, true);
        const answered = result === "linked" && (await send(
          "sendPhoto",
          { chat_id: telegramUserId, caption: t.link[result] },
          { field: "photo", path: linkedPicture, type: "image/jpeg" },
        )).ok;
        if (!answered) {
          await send("sendMessage", { chat_id: telegramUserId, text: t.link[result] });
        }
        // The account is connected either way; the gift can come with a later match.
        if (account && await store.giveWelcomeClip(account.userId).catch(() => false)) {
          await send("sendMessage", { chat_id: telegramUserId, text: t.giftStarted });
        }
      }
      if (botUser.languageChosen) {
        if (await isMember()) await showHome();
        else await askToJoin();
        await nameAppButton();
      } else await showLanguages();
    } else if (command?.name === "id") {
      await show({ text: `${t.yourId} <code>${telegramUserId}</code>`, buttons: [] });
    } else if (command && gatedCommands.has(command.name) && !await isMember()) {
      await askToJoin();
    } else if (!command || !await open(command.name)) {
      const screen = homeScreen(await store.account(telegramUserId));
      await show({
        text: t.unknown,
        buttons: [[{ text: supportCopy[language].ask, callback_data: "ask" }], ...screen.buttons],
      });
    }
  } else {
    const [action, value, extra] = typeof query.data === "string" ? query.data.split(":") : [""];
    const id = value && uuidPattern.test(value) ? value : null;
    if (!openActions.has(action) && !await isMember()) {
      await askToJoin();
    } else if (action === "joined") {
      if (await isMember()) {
        const sent = await store.releaseHeldClips(telegramUserId);
        notice = sent > 0 ? t.channel.released : t.channel.thanks;
        await showHome();
      } else {
        notice = t.channel.notYet;
        alert = true;
      }
    } else if (action === "lang") {
      const chosen = appLanguages.find((item) => item === value);
      if (chosen) {
        await store.setLanguage(telegramUserId, chosen);
        language = chosen;
        t = botCopy[language];
        languageChanged = true;
        await nameAppButton();
        notice = t.languageSaved;
        await showHome();
        // Newcomers see at once what they will get.
        if (!botUser.languageChosen) {
          if (!await store.account(telegramUserId)) await sendSample();
          // The greeting stays above, so they know what they are joining for.
          if (!await isMember()) {
            const screen = channelScreen("ask", language);
            await send("sendMessage", {
              chat_id: telegramUserId, text: screen.text, parse_mode: "HTML",
              reply_markup: keyboard(screen.buttons),
            });
          }
        }
      }
    } else if (action === "notify" && (value === "on" || value === "off")) {
      await needsAccount(async (account) => {
        await store.setNotifications(account.userId, value === "on");
        notice = value === "on" ? t.deliveryOn : t.deliveryOff;
        await show(settingsScreen(
          { ...account, notificationsEnabled: value === "on" },
        ));
      });
    } else if (action === "news" && (value === "on" || value === "off")) {
      await store.setNews(telegramUserId, value === "on");
      notice = value === "on" ? t.newsOn : t.newsOff;
      await show(settingsScreen(
        await store.account(telegramUserId), { ...botUser, newsEnabled: value === "on" },
      ));
    } else if (action === "paper" && (value === "on" || value === "off")) {
      await store.setPaper(telegramUserId, value === "on");
      notice = value === "on" ? t.paper.on : t.paper.off;
      await show(settingsScreen(
        await store.account(telegramUserId), { ...botUser, paperEnabled: value === "on" },
      ));
    } else if (action === "passon") {
      notice = t.paper.shareHow;
      alert = true;
    } else if (action === "unlink") {
      await needsAccount(async (account) => {
        if (value !== "yes") {
          await show({
            text: t.unlinkAsk,
            buttons: [[
              { text: t.buttonUnlinkYes, callback_data: "unlink:yes", style: "danger" },
              { text: t.buttonUnlinkNo, callback_data: "settings" },
            ]],
          });
          return;
        }
        const done = await store.unlink(account.userId);
        notice = done ? t.unlinked : t.unlinkFailed;
        alert = !done;
        await showHome();
      });
    } else if (action === "moment" && id) {
      await needsAccount(async (account) => {
        const moment = await store.moment(account.userId, id);
        if (moment) await showMoment(moment, account, readChoice(extra));
        else {
          // Its clip may have finished since the button was drawn.
          notice = t.momentMissing;
          await open("moments");
        }
      });
    } else if (action === "make" && id) {
      await needsAccount(async (account) => {
        const code = await store.createClip(account.userId, id, readChoice(extra));
        if (code) {
          notice = code in t.createErrors
            ? t.createErrors[code as keyof typeof t.createErrors]
            : t.createErrors.other;
        } else {
          notice = account.notificationsEnabled ? t.createStarted : t.createStartedSilent;
        }
        alert = code !== null || !account.notificationsEnabled;
        const moment = await store.moment(account.userId, id);
        if (moment) await showMoment(moment, account, readChoice(extra));
      });
    } else if ((action === "clip" || action === "tall") && id) {
      const vertical = action === "tall";
      const account = await store.account(telegramUserId);
      // The clip is looked up by this account, so a forged id finds nothing.
      const clip = account ? await store.clip(account.userId, id) : null;
      const fileId = vertical ? clip?.verticalFileId : clip?.fileId;
      if (!account || !clip || (vertical && !clip.hasVertical)) {
        notice = t.clipMissing;
      } else if (fileId && (await send("sendVideo", {
        chat_id: telegramUserId,
        video: fileId,
        supports_streaming: true,
        caption: clipCaption(clip, language, null),
        parse_mode: "HTML",
        reply_markup: clipKeyboard(language, siteUrl, id, otherCopy(clip, vertical)),
      })).ok) {
        notice = t.clipSent;
      } else if (!account.notificationsEnabled) {
        notice = t.clipNeedsDelivery;
        alert = true;
      } else {
        notice = await store.queueClip(account.userId, id, vertical) ? t.clipQueued : t.clipInQueue;
      }
    } else if (action === "drop" && id) {
      await needsAccount(async (account) => {
        const clip = await store.clip(account.userId, id);
        if (!clip) {
          notice = t.clipMissing;
          return;
        }
        await show({
          text: `${t.deleteAsk}\n\n${clipCaption(clip, language, null)}`,
          buttons: [[
            { text: t.buttonDeleteYes, callback_data: `dropyes:${id}`, style: "danger" },
            { text: t.buttonUnlinkNo, callback_data: "clips" },
          ]],
        });
      });
    } else if (action === "dropyes" && id) {
      await needsAccount(async (account) => {
        notice = await store.deleteClip(account.userId, id) ? t.clipDeleted : t.clipMissing;
        await open("clips");
      });
    } else if (action === "drill") {
      const kind = drillKinds.find((item) => item === value);
      if (kind) await needsAccount(async (account) => {
        const words = coachText[language];
        // An old report must not throw away the drill they are on.
        const current = (await store.coach(account.userId)).drill;
        const started = current && !current.finished
          ? null : (await store.startDrill(account.userId, kind)).drill;
        notice = started
          ? `${words.started(words.names[kind])}\n\n${words.goalLine(kind, started.goal)}.`
          : current ? words.progress(words.names[current.kind], peppersOf(current)) : words.failed;
        alert = true;
      });
    } else if (action === "friend" && value) {
      await needsAccount(async (account) => {
        // Only someone on their own list; any other id finds nothing.
        const friend = (await store.friends(account.userId)).friends
          .find((item) => item.steamId === value);
        if (!friend || !await sendPicture(
          await renderFriendsImage(friend, language), [[
            { text: t.buttonFriends, callback_data: "new:friends" },
            { text: t.buttonMenu, callback_data: "new:home" },
          ]],
        )) notice = friendsText[language].friendsError;
      });
    } else if (action === "sample") {
      if (!await sendSample()) notice = t.sampleMissing;
    } else if (action === "guide") {
      if (!await sendGuide()) notice = t.guideMissing;
    } else {
      await open(action, value);
    }
  }

  if (query && typeof query.id === "string") {
    await send("answerCallbackQuery", {
      callback_query_id: query.id,
      ...(notice ? { text: notice, show_alert: alert } : {}),
    });
  }
}

/** Warns a person who left the channel, and sends what waited for one who came back. */
async function followChannel(
  change: NonNullable<TelegramUpdate["chat_member"]>,
  { store, call, onSendError }: BotDependencies,
): Promise<void> {
  const user = change.new_chat_member?.user;
  const id = safeTelegramId(user?.id);
  if (change.chat?.username !== channelName || !id || !user || user.is_bot === true) return;
  const inside = isInside(change.new_chat_member);
  // Only people who connected the bot; other readers of the channel hear nothing.
  if (inside === isInside(change.old_chat_member) || !await store.account(id)) return;
  const { language } = await store.user(id, detectLanguage(user.language_code));
  const screen = !inside
    ? channelScreen("left", language)
    : await store.releaseHeldClips(id) > 0
      ? { text: botCopy[language].channel.released, buttons: [] }
      : null;
  if (!screen) return;
  try {
    await call("sendMessage", {
      chat_id: id, text: screen.text, parse_mode: "HTML",
      reply_markup: { inline_keyboard: screen.buttons },
    });
  } catch (error) {
    onSendError(error);
  }
}

/** Puts the mini app beside every way back to the menu. */
export function withAppButton(
  buttons: Button[][],
  siteUrl: string | null,
  language: AppLanguage,
): Button[][] {
  if (!siteUrl) return buttons;
  return buttons.flatMap((row) => {
    const menu = row.find((item) => /^(new:)?home$/.test(item.callback_data ?? ""));
    if (!menu) return [row];
    const others = row.filter((item) => item !== menu);
    return [
      ...(others.length > 0 ? [others] : []),
      [menu, {
        text: `📱 ${botCopy[language].appShort}`, web_app: { url: `${siteUrl}/app.html` },
      }],
    ];
  });
}

export const appMenuButton = (siteUrl: string, language: AppLanguage) => ({
  type: "web_app", text: botCopy[language].appShort, web_app: { url: `${siteUrl}/app.html` },
});

const backToMenu = (language: AppLanguage): Button[] =>
  [{ text: botCopy[language].buttonMenu, callback_data: "home" }];

/** The achievements in words, when there is no picture. */
function achievementsScreen(achievements: Achievements, language: AppLanguage): Screen {
  const t = friendsText[language];
  return {
    text: [
      `<b>${t.achievementsTitle}</b>`,
      ...(achievements.matches === 0
        ? [t.achievementsEmpty]
        : achievementCards(achievements, language).map(({ label, times }) => `${label}: ${times}`)),
    ].join("\n"),
    buttons: [backToMenu(language)],
  };
}

function friendsScreen({ friends, note }: FriendList, language: AppLanguage): Screen {
  const t = friendsText[language];
  return {
    text: [
      `<b>${t.friendsTitle}</b>`,
      ...(friends.length === 0 ? (note ? [] : [t.friendsEmpty]) : [
        t.friendsText,
        "",
        t.friendsBot,
      ]),
      ...(note ? ["", t[friendsNotes[note]]] : []),
    ].join("\n"),
    buttons: [
      // A chat shows a long list badly; the app has them all.
      ...friends.slice(0, 12).map(({ steamId, name, comparison }) => [{
        text: `${(name ?? t.friendsNoName).slice(0, 40)}, ${comparison.you.score} : ${comparison.friend.score}`,
        callback_data: `friend:${steamId}`,
      }]),
      [{ text: botCopy[language].buttonInvite, callback_data: "invite", style: "success" }],
      backToMenu(language),
    ],
  };
}

function inviteScreen({ url, joined, rewarded }: Invite, language: AppLanguage): Screen {
  const t = friendsText[language];
  const clips = String(clipsPerFriend);
  return {
    text: [
      `🎁 <b>${t.inviteTitle} ${t.inviteReward.replace("{n}", clips)}</b>`,
      t.inviteTextLong.replace("{n}", clips),
      "",
      t.inviteLimit.replace("{n}", String(friendsPerMonth)),
      t.inviteCounts.replace("{joined}", String(joined))
        .replace("{clips}", String(rewarded * clipsPerFriend)),
      "",
      `<code>${escapeTelegramHtml(url)}</code>`,
    ].join("\n"),
    buttons: [
      [{ text: t.inviteSend, url: inviteShareUrl(url, language), style: "success" }],
      backToMenu(language),
    ],
  };
}

export function clipCaption(
  clip: ClipFacts,
  language: AppLanguage,
  aiTitle: string | null,
): string {
  const title = `${momentBadge(clip.momentType, clip.killCount)} ${momentTitle(clip.momentType, language)}`;
  const facts = momentFacts({
    map_name: clip.mapName,
    round_number: clip.roundNumber,
    kill_count: clip.killCount,
    headshot_count: clip.headshotCount,
  }, language);
  return aiTitle
    ? `<b>${escapeTelegramHtml(aiTitle.slice(0, 200))}</b>\n${title}\n${escapeTelegramHtml(facts)}`
    : `<b>${title}</b>\n${escapeTelegramHtml(facts)}`;
}

export function failureReason(code: string | null, language: AppLanguage): string {
  const reasons: Record<string, string> = botCopy[language].failReasons;
  return reasons[code ?? ""] ?? reasons.other;
}

const clipSteps: ClipStep[] = ["queue", "record", "design", "finish"];
const stepIcons: Record<ClipStep, string> = { queue: "⏳", record: "🎥", design: "🎨", finish: "📤" };

const progressButtons = (language: AppLanguage): Button[][] => [[
  { text: botCopy[language].buttonBack, callback_data: "moments" },
  { text: botCopy[language].buttonMenu, callback_data: "home" },
]];

/** A clip on its way: what is done, what happens now and about how long is left. */
export function clipProgressScreen(
  clip: ClipFacts,
  progress: ClipProgress,
  language: AppLanguage,
  sendsClips: boolean,
): Screen {
  const t = botCopy[language].progress;
  const current = clipSteps.indexOf(progress.step);
  const names = { ...t.steps, finish: sendsClips ? t.send : t.save };
  const steps = clipSteps.map((step, index) => {
    const [later, now, done] = names[step];
    if (index < current) return `✅ ${done}`;
    return index === current ? `${stepIcons[step]} <b>${now}</b>` : `▫️ ${later}`;
  });
  return {
    text: [
      clipCaption(clip, language, null),
      "",
      ...steps,
      "",
      ...(progress.step === "queue" && progress.ahead > 0 ? [t.ahead(progress.ahead)] : []),
      progress.minutesLeft === null ? t.late : t.left(progress.minutesLeft),
      sendsClips ? t.waitSend : t.waitSave,
    ].join("\n"),
    buttons: progressButtons(language),
  };
}

/** What a progress message turns into once the clip is made. */
export function clipReadyScreen(clip: ClipFacts, language: AppLanguage, sent: boolean): Screen {
  const t = botCopy[language];
  return {
    text: `${clipCaption(clip, language, null)}\n\n✅ ${sent ? t.progress.readySent : t.progress.readySaved}`,
    buttons: [[
      { text: t.buttonMoments, callback_data: "moments" },
      { text: t.buttonClips, callback_data: "clips" },
    ], [{ text: t.buttonMenu, callback_data: "home" }]],
  };
}

// Sent when a clip the person asked for could not be made.
export function clipFailureScreen(
  clip: ClipFacts & { momentId: string; errorCode: string | null },
  language: AppLanguage,
): Screen {
  const t = botCopy[language];
  return {
    text: [
      `⚠️ <b>${t.failTitle}</b>`,
      clipCaption(clip, language, null),
      "",
      failureReason(clip.errorCode, language),
      t.failQuota,
    ].join("\n"),
    buttons: [
      finalFailures.has(clip.errorCode ?? "")
        ? []
        : [{ text: t.buttonRetry, callback_data: `make:${clip.momentId}`, style: "success" as const }],
      [
        { text: t.buttonMoments, callback_data: "moments" },
        { text: t.buttonMenu, callback_data: "home" },
      ],
    ].filter((row) => row.length > 0),
  };
}

type ClipChoice = { voices: boolean; format: ClipFormat };

// A button's data is at most 64 bytes, and 43 are taken by the moment.
const writeChoice = ({ voices, format }: ClipChoice) => `${format}${voices ? "+" : ""}`;

function readChoice(value: string | undefined): ClipChoice {
  return {
    voices: value?.endsWith("+") === true,
    format: clipFormats.find((format) => value?.startsWith(format)) ?? "wide",
  };
}

/** The copy of a clip that can be offered under the one being sent. */
export function otherCopy(
  clip: Pick<BotClip, "hasVertical">,
  sendingVertical: boolean,
): "wide" | "vertical" | null {
  if (sendingVertical) return "wide";
  return clip.hasVertical ? "vertical" : null;
}

export function clipKeyboard(
  language: AppLanguage,
  siteUrl: string | null,
  videoId: string,
  other: "wide" | "vertical" | null,
) {
  const t = botCopy[language];
  return {
    inline_keyboard: [
      ...(other === "vertical"
        ? [[{ text: t.buttonVertical, callback_data: `tall:${videoId}` }]]
        : other === "wide"
          ? [[{ text: t.buttonWide, callback_data: `clip:${videoId}` }]]
          : []),
      [
        { text: t.buttonMoments, callback_data: "moments" },
        { text: t.buttonClips, callback_data: "clips" },
      ],
      ...(siteUrl ? [[{ text: t.buttonSite, url: `${siteUrl}/#dashboard` }]] : []),
      [{ text: t.buttonDelete, callback_data: `drop:${videoId}` }],
    ],
  };
}
