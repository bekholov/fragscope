import type { TelegramApiMethod } from "./telegramApi.js";
import type { BotAccount, BotClip, TelegramBotStore } from "./telegramBotStore.js";
import {
  appLanguages,
  escapeTelegramHtml,
  mapTitle,
  momentFacts,
  momentTitle,
  type AppLanguage,
} from "./momentText.js";
import { isTelegramLinkCode, type TelegramLinkResult } from "./telegramLinking.js";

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
  text?: unknown;
  chat?: { id?: unknown; type?: unknown };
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
};

type Button = { text: string; callback_data?: string; url?: string };
type Screen = { text: string; buttons: Button[][] };

export type BotDependencies = {
  store: TelegramBotStore;
  siteUrl: string | null;
  call: (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<unknown>;
  onSendError: (error: unknown) => void;
};

type BotCopy = {
  welcome: string;
  welcomeLinked: (name: string) => string;
  link: Record<TelegramLinkResult, string>;
  help: string;
  privateOnly: string;
  notLinked: string;
  unknown: string;
  statusTitle: string;
  steam: string;
  codes: string;
  yes: string;
  no: string;
  matches: string;
  moments: string;
  clipsMonth: string;
  delivery: string;
  on: string;
  off: string;
  clipsTitle: string;
  clipsEmpty: string;
  clipQueued: string;
  clipInQueue: string;
  clipMissing: string;
  clipNeedsDelivery: string;
  deliveryOn: string;
  deliveryOff: string;
  languageTitle: string;
  languageSaved: string;
  buttonClips: string;
  buttonStatus: string;
  buttonLanguage: string;
  buttonHelp: string;
  buttonTurnOn: string;
  buttonTurnOff: string;
  buttonProfile: string;
  buttonSite: string;
};

const copy: Record<AppLanguage, BotCopy> = {
  uz: {
    welcome: "<b>FRAGSCOPE</b>\nCS2 matchingizdagi eng zo‘r momentlarni topamiz va tayyor klipni shu yerga yuboramiz.\n\nBoshlash uchun:\n1. Saytga Steam orqali kiring.\n2. Profil sahifasida «Telegram’ni ulash»ni bosing.\n3. Chiqqan havola shu botni ochadi, Start’ni bosing.",
    welcomeLinked: (name) => `Salom, <b>${name}</b>! Akkauntingiz ulangan. Yangi klip tayyor bo‘lsa, shu yerga yuboraman.`,
    link: {
      linked: "Tayyor, FRAGSCOPE akkauntingiz Telegram’ga ulandi.",
      already_linked: "Bu Telegram akkaunti FRAGSCOPE’ga allaqachon ulangan.",
      invalid_code: "Kod eskirgan yoki ishlatilgan. Saytdagi Profil sahifasidan yangi kod oling.",
      rate_limited: "Urinishlar ko‘payib ketdi. 15 daqiqadan keyin yangi kod bilan urinib ko‘ring.",
      telegram_account_already_linked: "Bu Telegram akkaunti boshqa FRAGSCOPE akkauntiga ulangan.",
      fragscope_telegram_already_linked: "FRAGSCOPE akkauntingizga boshqa Telegram ulangan. Avval uni Profil sahifasida uzing.",
    },
    help: "<b>Buyruqlar</b>\n/clips oxirgi kliplaringiz\n/status akkaunt holati va oylik limit\n/notifications kliplarni yuborishni yoqish yoki o‘chirish\n/language til\n/help shu ro‘yxat\n\nKlip saytda yaratiladi: Highlightlar sahifasida momentni tanlab, «Klip yaratish»ni bosing. Bot Steam parolingizni hech qachon so‘ramaydi.",
    privateOnly: "Bot faqat shaxsiy chatda ishlaydi.",
    notLinked: "Avval akkauntingizni ulang: saytdagi Profil sahifasida «Telegram’ni ulash»ni bosing.",
    unknown: "Bu buyruqni bilmayman. Mana nima qila olaman:",
    statusTitle: "Akkaunt holati",
    steam: "Steam", codes: "Match kodlari", yes: "ulangan", no: "ulanmagan",
    matches: "Tahlil qilingan matchlar", moments: "Topilgan momentlar",
    clipsMonth: "Shu oydagi kliplar", delivery: "Kliplarni botga yuborish",
    on: "yoqilgan", off: "o‘chirilgan",
    clipsTitle: "Oxirgi kliplaringiz. Qaysi birini yuboray?",
    clipsEmpty: "Hali tayyor klip yo‘q. Saytdagi Highlightlar sahifasida momentni tanlab, «Klip yaratish»ni bosing.",
    clipQueued: "Klip navbatga qo‘yildi, tez orada keladi.",
    clipInQueue: "Bu klip allaqachon navbatda.",
    clipMissing: "Bu klip topilmadi.",
    clipNeedsDelivery: "Avval kliplarni yuborishni yoqing.",
    deliveryOn: "Yoqildi. Tayyor kliplar shu yerga keladi.",
    deliveryOff: "O‘chirildi. Kliplaringiz saytda qoladi.",
    languageTitle: "Tilni tanlang", languageSaved: "Til: o‘zbekcha",
    buttonClips: "Kliplarim", buttonStatus: "Holat", buttonLanguage: "Til", buttonHelp: "Yordam",
    buttonTurnOn: "Yuborishni yoqish", buttonTurnOff: "Yuborishni o‘chirish",
    buttonProfile: "Profilni ochish", buttonSite: "Saytni ochish",
  },
  ru: {
    welcome: "<b>FRAGSCOPE</b>\nНаходим лучшие моменты в ваших матчах CS2 и присылаем готовый клип прямо сюда.\n\nКак начать:\n1. Войдите на сайт через Steam.\n2. На странице профиля нажмите «Подключить Telegram».\n3. Ссылка откроет этого бота, нажмите Start.",
    welcomeLinked: (name) => `Привет, <b>${name}</b>! Аккаунт подключён. Как только клип будет готов, пришлю его сюда.`,
    link: {
      linked: "Готово, ваш аккаунт FRAGSCOPE подключён к Telegram.",
      already_linked: "Этот Telegram уже подключён к вашему FRAGSCOPE.",
      invalid_code: "Код устарел или уже использован. Получите новый на странице профиля.",
      rate_limited: "Слишком много попыток. Попробуйте через 15 минут с новым кодом.",
      telegram_account_already_linked: "Этот Telegram подключён к другому аккаунту FRAGSCOPE.",
      fragscope_telegram_already_linked: "К вашему FRAGSCOPE подключён другой Telegram. Сначала отключите его в профиле.",
    },
    help: "<b>Команды</b>\n/clips последние клипы\n/status состояние аккаунта и месячный лимит\n/notifications включить или выключить отправку клипов\n/language язык\n/help этот список\n\nКлип создаётся на сайте: выберите момент на странице хайлайтов и нажмите «Создать клип». Бот никогда не спрашивает пароль Steam.",
    privateOnly: "Бот работает только в личном чате.",
    notLinked: "Сначала подключите аккаунт: на сайте в профиле нажмите «Подключить Telegram».",
    unknown: "Не знаю такой команды. Вот что я умею:",
    statusTitle: "Состояние аккаунта",
    steam: "Steam", codes: "Коды матчей", yes: "подключено", no: "не подключено",
    matches: "Разобранные матчи", moments: "Найденные моменты",
    clipsMonth: "Клипы за месяц", delivery: "Отправка клипов в бот",
    on: "включена", off: "выключена",
    clipsTitle: "Последние клипы. Какой прислать?",
    clipsEmpty: "Готовых клипов пока нет. Выберите момент на странице хайлайтов и нажмите «Создать клип».",
    clipQueued: "Клип в очереди, скоро пришлю.",
    clipInQueue: "Этот клип уже в очереди.",
    clipMissing: "Этот клип не найден.",
    clipNeedsDelivery: "Сначала включите отправку клипов.",
    deliveryOn: "Включено. Готовые клипы будут приходить сюда.",
    deliveryOff: "Выключено. Клипы останутся на сайте.",
    languageTitle: "Выберите язык", languageSaved: "Язык: русский",
    buttonClips: "Мои клипы", buttonStatus: "Состояние", buttonLanguage: "Язык", buttonHelp: "Помощь",
    buttonTurnOn: "Включить отправку", buttonTurnOff: "Выключить отправку",
    buttonProfile: "Открыть профиль", buttonSite: "Открыть сайт",
  },
  en: {
    welcome: "<b>FRAGSCOPE</b>\nWe find the best moments in your CS2 matches and send the finished clip right here.\n\nTo start:\n1. Sign in to the site through Steam.\n2. Press \"Connect Telegram\" on the Profile page.\n3. The link opens this bot. Press Start.",
    welcomeLinked: (name) => `Hi, <b>${name}</b>! Your account is connected. I will send every new clip here.`,
    link: {
      linked: "Done, your FRAGSCOPE account is connected to Telegram.",
      already_linked: "This Telegram account is already connected to your FRAGSCOPE.",
      invalid_code: "The code has expired or was already used. Get a new one on the Profile page.",
      rate_limited: "Too many attempts. Try again in 15 minutes with a new code.",
      telegram_account_already_linked: "This Telegram account is connected to another FRAGSCOPE account.",
      fragscope_telegram_already_linked: "Another Telegram account is connected to your FRAGSCOPE. Disconnect it in Profile first.",
    },
    help: "<b>Commands</b>\n/clips your latest clips\n/status account status and monthly limit\n/notifications turn clip delivery on or off\n/language language\n/help this list\n\nClips are made on the site: pick a moment on the Highlights page and press \"Create clip\". The bot never asks for your Steam password.",
    privateOnly: "The bot only works in a private chat.",
    notLinked: "Connect your account first: press \"Connect Telegram\" on the site's Profile page.",
    unknown: "I don't know that command. Here is what I can do:",
    statusTitle: "Account status",
    steam: "Steam", codes: "Match codes", yes: "connected", no: "not connected",
    matches: "Matches analysed", moments: "Moments found",
    clipsMonth: "Clips this month", delivery: "Clip delivery to the bot",
    on: "on", off: "off",
    clipsTitle: "Your latest clips. Which one should I send?",
    clipsEmpty: "No finished clips yet. Pick a moment on the Highlights page and press \"Create clip\".",
    clipQueued: "The clip is queued and will arrive soon.",
    clipInQueue: "This clip is already queued.",
    clipMissing: "That clip was not found.",
    clipNeedsDelivery: "Turn clip delivery on first.",
    deliveryOn: "On. Finished clips will arrive here.",
    deliveryOff: "Off. Your clips stay on the site.",
    languageTitle: "Choose a language", languageSaved: "Language: English",
    buttonClips: "My clips", buttonStatus: "Status", buttonLanguage: "Language", buttonHelp: "Help",
    buttonTurnOn: "Turn delivery on", buttonTurnOff: "Turn delivery off",
    buttonProfile: "Open Profile", buttonSite: "Open the site",
  },
};

const languageButtons: Record<AppLanguage, string> = {
  uz: "O‘zbekcha", ru: "Русский", en: "English",
};

export const botCommands: Record<AppLanguage, Array<{ command: string; description: string }>> = {
  uz: [
    { command: "clips", description: "Oxirgi kliplarim" },
    { command: "status", description: "Akkaunt holati va limit" },
    { command: "notifications", description: "Kliplarni yuborishni yoqish yoki o‘chirish" },
    { command: "language", description: "Tilni almashtirish" },
    { command: "help", description: "Yordam" },
  ],
  ru: [
    { command: "clips", description: "Последние клипы" },
    { command: "status", description: "Состояние аккаунта и лимит" },
    { command: "notifications", description: "Включить или выключить отправку клипов" },
    { command: "language", description: "Сменить язык" },
    { command: "help", description: "Помощь" },
  ],
  en: [
    { command: "clips", description: "My latest clips" },
    { command: "status", description: "Account status and limit" },
    { command: "notifications", description: "Turn clip delivery on or off" },
    { command: "language", description: "Change the language" },
    { command: "help", description: "Help" },
  ],
};

// Telegram refuses buttons that point at localhost, so they need a public site.
export function telegramSiteUrl(
  config: { TELEGRAM_SITE_URL?: string; FRONTEND_ORIGIN: string },
): string | null {
  if (config.TELEGRAM_SITE_URL) return config.TELEGRAM_SITE_URL;
  return config.FRONTEND_ORIGIN.startsWith("https://") ? config.FRONTEND_ORIGIN : null;
}

function detectLanguage(value: unknown): AppLanguage {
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

export async function handleTelegramUpdate(
  update: TelegramUpdate,
  { store, siteUrl, call, onSendError }: BotDependencies,
): Promise<void> {
  const query = update.callback_query;
  const user = query?.from ?? update.message?.from;
  const message = query ? query.message : update.message;
  const telegramUserId = safeTelegramId(user?.id);
  if (!user || user.is_bot === true || !telegramUserId) return;

  const send = async (method: TelegramApiMethod, payload: Record<string, unknown>) => {
    try {
      await call(method, payload);
      return true;
    } catch (error) {
      onSendError(error);
      return false;
    }
  };

  const command = query ? null : parseCommand(message?.text);
  if (message?.chat?.type !== "private" || safeTelegramId(message.chat.id) !== telegramUserId) {
    // In a group, only an explicit /start gets an answer.
    if (command?.name === "start" && typeof message?.chat?.id === "number") {
      await send("sendMessage", {
        chat_id: message.chat.id,
        text: copy[detectLanguage(user.language_code)].privateOnly,
      });
    }
    return;
  }

  let language = await store.language(telegramUserId, detectLanguage(user.language_code));
  let t = copy[language];

  const show = async (screen: Screen) => {
    const payload = {
      chat_id: telegramUserId,
      text: screen.text,
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: screen.buttons.filter((row) => row.length > 0) },
    };
    // A pressed menu button changes its own message instead of adding another.
    if (query && typeof message.text === "string" && typeof message.message_id === "number") {
      await send("editMessageText", { ...payload, message_id: message.message_id });
    } else {
      await send("sendMessage", payload);
    }
  };
  const siteButton = (text: string): Button[] =>
    siteUrl ? [{ text, url: `${siteUrl}/#dashboard` }] : [];
  const menu = (): Button[][] => [
    [
      { text: t.buttonClips, callback_data: "clips" },
      { text: t.buttonStatus, callback_data: "status" },
    ],
    [
      { text: t.buttonLanguage, callback_data: "language" },
      { text: t.buttonHelp, callback_data: "help" },
    ],
  ];
  const deliveryButton = (enabled: boolean): Button => enabled
    ? { text: t.buttonTurnOff, callback_data: "notify:off" }
    : { text: t.buttonTurnOn, callback_data: "notify:on" };
  const notLinked = (): Screen => ({
    text: t.notLinked,
    buttons: [siteButton(t.buttonProfile), [
      { text: t.buttonLanguage, callback_data: "language" },
      { text: t.buttonHelp, callback_data: "help" },
    ]],
  });
  const statusScreen = (account: BotAccount): Screen => {
    const steam = account.steamLinked
      ? escapeTelegramHtml(account.steamName ?? t.yes)
      : t.no;
    const clips = account.clipLimit === null
      ? String(account.clipsUsed)
      : `${account.clipsUsed} / ${account.clipLimit}`;
    return {
      text: [
        `<b>${t.statusTitle}</b>`,
        `${t.steam}: ${steam}`,
        `${t.codes}: ${account.matchCodesSaved ? t.yes : t.no}`,
        `${t.matches}: ${account.matches}`,
        `${t.moments}: ${account.moments}`,
        `${t.clipsMonth}: ${clips}`,
        `${t.delivery}: ${account.notificationsEnabled ? t.on : t.off}`,
      ].join("\n"),
      buttons: [
        [deliveryButton(account.notificationsEnabled)],
        [{ text: t.buttonClips, callback_data: "clips" }, { text: t.buttonHelp, callback_data: "help" }],
        siteButton(t.buttonSite),
      ],
    };
  };
  const clipLabel = (clip: BotClip) => [
    momentTitle(clip.momentType, language),
    mapTitle(clip.mapName),
    clip.roundNumber,
  ].filter((part) => part !== null).join(", ");

  const open = async (name: string, argument: string | null): Promise<void> => {
    if (name === "start" && argument && isTelegramLinkCode(argument)) {
      const result = await store.link(telegramUserId, argument, displayName(user));
      const account = await store.account(telegramUserId);
      await show({
        text: t.link[result],
        buttons: account
          ? [account.notificationsEnabled ? [] : [deliveryButton(false)], ...menu()]
          : [siteButton(t.buttonProfile)],
      });
      return;
    }
    if (name === "help") {
      await show({ text: t.help, buttons: [...menu().slice(0, 1), siteButton(t.buttonSite)] });
      return;
    }
    if (name === "language") {
      await show({
        text: t.languageTitle,
        buttons: [appLanguages.map((item) => ({
          text: languageButtons[item],
          callback_data: `lang:${item}`,
        }))],
      });
      return;
    }
    if (!["start", "status", "clips", "notifications"].includes(name)) {
      await show({ text: `${t.unknown}\n\n${t.help}`, buttons: menu() });
      return;
    }

    const account = await store.account(telegramUserId);
    if (name === "start") {
      await show(account
        ? {
            text: t.welcomeLinked(escapeTelegramHtml(
              account.steamName ?? displayName(user) ?? "FRAGSCOPE",
            )),
            buttons: [...menu(), siteButton(t.buttonSite)],
          }
        : { ...notLinked(), text: t.welcome });
    } else if (!account) {
      await show(notLinked());
    } else if (name === "status") {
      await show(statusScreen(account));
    } else if (name === "notifications") {
      await show({
        text: `${t.delivery}: ${account.notificationsEnabled ? t.on : t.off}`,
        buttons: [[deliveryButton(account.notificationsEnabled)]],
      });
    } else {
      const clips = await store.clips(account.userId, 5);
      await show(clips.length > 0
        ? {
            text: t.clipsTitle,
            buttons: clips.map((clip) => [{
              text: clipLabel(clip),
              callback_data: `clip:${clip.videoId}`,
            }]),
          }
        : { text: t.clipsEmpty, buttons: [siteButton(t.buttonSite)] });
    }
  };

  if (!query) {
    if (command) await open(command.name, command.argument);
    else await open("unknown", null);
    return;
  }

  const [action, value] = typeof query.data === "string"
    ? query.data.split(":", 2)
    : ["", undefined];
  let notice: string | undefined;

  if (action === "lang") {
    const chosen = appLanguages.find((item) => item === value);
    if (chosen) {
      await store.setLanguage(telegramUserId, chosen);
      language = chosen;
      t = copy[language];
      notice = t.languageSaved;
      await open("start", null);
    }
  } else if (action === "notify" && (value === "on" || value === "off")) {
    const account = await store.account(telegramUserId);
    if (account) {
      await store.setNotifications(account.userId, value === "on");
      notice = value === "on" ? t.deliveryOn : t.deliveryOff;
      await show(statusScreen({ ...account, notificationsEnabled: value === "on" }));
    } else {
      await show(notLinked());
    }
  } else if (action === "clip" && value && /^[0-9a-f-]{36}$/.test(value)) {
    const account = await store.account(telegramUserId);
    // The clip is looked up by this account, so a forged id finds nothing.
    const clip = account ? await store.clip(account.userId, value) : null;
    if (!account || !clip) {
      notice = t.clipMissing;
    } else if (!clip.fileId || !await send("sendVideo", {
      chat_id: telegramUserId,
      video: clip.fileId,
      supports_streaming: true,
      caption: clipCaption(clip, language, null),
      parse_mode: "HTML",
    })) {
      notice = !account.notificationsEnabled
        ? t.clipNeedsDelivery
        : await store.queueClip(account.userId, value) ? t.clipQueued : t.clipInQueue;
    }
  } else if (["status", "clips", "language", "help"].includes(action)) {
    await open(action, null);
  }

  if (typeof query.id === "string") {
    await send("answerCallbackQuery", {
      callback_query_id: query.id,
      ...(notice ? { text: notice } : {}),
    });
  }
}

export function clipCaption(
  clip: Omit<BotClip, "videoId" | "fileId">,
  language: AppLanguage,
  aiTitle: string | null,
): string {
  const title = momentTitle(clip.momentType, language);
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

export function clipKeyboard(language: AppLanguage, siteUrl: string | null) {
  const t = copy[language];
  return {
    inline_keyboard: [[
      { text: t.buttonClips, callback_data: "clips" },
      ...(siteUrl ? [{ text: t.buttonSite, url: `${siteUrl}/#dashboard` }] : []),
    ]],
  };
}
