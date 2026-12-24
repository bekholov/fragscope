// Writes the public profile of the bot: command menu and description.
// Run once by hand (npm run telegram-setup) and after changing these texts.
import { config } from "../config.js";
import { telegramApiRequest, type TelegramApiMethod } from "./telegramApi.js";
import { botCommands } from "./telegramBot.js";
import { appLanguages, type AppLanguage } from "./momentText.js";

const descriptions: Record<AppLanguage, { full: string; short: string }> = {
  uz: {
    full: "CS2 matchingizdagi eng zo‘r momentlarni topamiz va tayyor klipni shu yerga yuboramiz.\n\nSaytga Steam orqali kiring, profilda Telegram’ni ulang va o‘ynang. Bot parolingizni so‘ramaydi.",
    short: "CS2 matchingizdan tayyor kliplar. Steam orqali ulanadi.",
  },
  ru: {
    full: "Находим лучшие моменты в ваших матчах CS2 и присылаем готовый клип сюда.\n\nВойдите на сайт через Steam, подключите Telegram в профиле и играйте. Бот не спрашивает пароль.",
    short: "Готовые клипы из ваших матчей CS2. Вход через Steam.",
  },
  en: {
    full: "We find the best moments in your CS2 matches and send the finished clip here.\n\nSign in to the site through Steam, connect Telegram in your profile and play. The bot never asks for your password.",
    short: "Finished clips from your CS2 matches. Sign in through Steam.",
  },
};

if (!config.TELEGRAM_BOT_TOKEN) {
  console.error("TELEGRAM_BOT_TOKEN is not configured");
  process.exitCode = 1;
} else {
  const token = config.TELEGRAM_BOT_TOKEN;
  const call = (method: TelegramApiMethod, payload: Record<string, unknown>) =>
    telegramApiRequest(token, method, payload, fetch, AbortSignal.timeout(15_000));
  // Without language_code a text is the default for every other language.
  const targets: Array<{ language: AppLanguage; code?: string }> = [
    { language: "en" },
    ...appLanguages.map((language) => ({ language, code: language })),
  ];
  for (const { language, code } of targets) {
    const scope = code ? { language_code: code } : {};
    await call("setMyCommands", { commands: botCommands[language], ...scope });
    await call("setMyDescription", { description: descriptions[language].full, ...scope });
    await call("setMyShortDescription", { short_description: descriptions[language].short, ...scope });
  }
  await call("setChatMenuButton", { menu_button: { type: "commands" } });
  console.log("Telegram bot profile updated");
}
