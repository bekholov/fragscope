// Writes the public profile of the bot: name, icon, command menu and description.
// Run once by hand (npm run telegram-setup) and after changing these texts.
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { telegramApiRequest, type TelegramApiMethod, type TelegramUpload } from "./telegramApi.js";
import { telegramSiteUrl } from "./telegramBot.js";
import { botCommands } from "./telegramBotCopy.js";
import { appLanguages, type AppLanguage } from "./momentText.js";

const descriptions: Record<AppLanguage, { full: string; short: string }> = {
  uz: {
    full: "Siz o‘ynang. Klipni biz topamiz.\n\n🎬 CS2 matchingizdan tayyor klip\n🏅 Yutuqlar va do‘stlar bilan solishtirish\n🎁 Birinchi klip sovg‘a, har do‘st uchun yana +2\n\nParolingizni so‘ramayman. Start’ni bosing 👇",
    short: "CS2 matchingizdan tayyor kliplar. Steam orqali ulanadi.",
  },
  ru: {
    full: "Вы играете. Клип найдём мы.\n\n🎬 Готовые клипы из ваших матчей CS2\n🏅 Достижения и сравнение с друзьями\n🎁 Первый клип в подарок, и ещё +2 за каждого друга\n\nПароль не спрашиваю. Нажмите Start 👇",
    short: "Готовые клипы из ваших матчей CS2. Вход через Steam.",
  },
  en: {
    full: "You play. We find the clip.\n\n🎬 Finished clips from your CS2 matches\n🏅 Achievements and a comparison with friends\n🎁 The first clip is a gift, +2 more for each friend\n\nI never ask for your password. Press Start 👇",
    short: "Finished clips from your CS2 matches. Sign in through Steam.",
  },
};

if (!config.TELEGRAM_BOT_TOKEN) {
  console.error("TELEGRAM_BOT_TOKEN is not configured");
  process.exitCode = 1;
} else {
  const token = config.TELEGRAM_BOT_TOKEN;
  const call = (
    method: TelegramApiMethod,
    payload: Record<string, unknown>,
    upload?: TelegramUpload,
  ) => telegramApiRequest(token, method, payload, fetch, AbortSignal.timeout(30_000), upload);
  await call("setMyName", { name: "Nishon" });
  await call("setMyProfilePhoto", {
    photo: { type: "static", photo: "attach://icon" },
  }, {
    field: "icon",
    path: fileURLToPath(new URL("../../assets/bot/avatar.jpg", import.meta.url)),
    type: "image/jpeg",
  });
  // Without language_code a text is the default for every other language.
  const targets: Array<{ language: AppLanguage; code?: string }> = [
    { language: "en" },
    ...appLanguages.map((language) => ({ language, code: language })),
  ];
  for (const { language, code } of targets) {
    const scope = code ? { language_code: code } : {};
    await call("setMyCommands", { commands: botCommands(language), ...scope });
    await call("setMyDescription", { description: descriptions[language].full, ...scope });
    await call("setMyShortDescription", { short_description: descriptions[language].short, ...scope });
  }
  // The admin command shows up only in the owner's own chat.
  for (const id of config.TELEGRAM_ADMIN_IDS) {
    await call("setMyCommands", {
      commands: [...botCommands("uz"), { command: "admin", description: "Boshqaruv paneli" }],
      scope: { type: "chat", chat_id: Number(id) },
    });
  }
  // The mini app needs a public address; until then the button lists commands.
  const siteUrl = telegramSiteUrl(config);
  await call("setChatMenuButton", {
    menu_button: siteUrl
      ? { type: "web_app", text: "Nishon", web_app: { url: `${siteUrl}/app.html` } }
      : { type: "commands" },
  });
  console.log("Telegram bot profile updated");
}
