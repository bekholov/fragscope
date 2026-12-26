import { clipLimitText } from "../clipLimit";
import type { AppLanguage } from "./api";

const uz = {
  matches: "Matchlar", clips: "Kliplar", settings: "Sozlamalar", sections: "Bo‘limlar",
  usage: (used: number, limit: number | null) =>
    limit === null ? `Shu oyda ${used} ta klip` : `Shu oyda ${used} / ${clipLimitText(limit)} klip`,
  unknownMap: "Noma’lum xarita", newMatch: "Yangi match",
  rounds: (n: number) => `${n} raund`,
  round: (n: number) => `${n}-raund`,
  timeline: "Raundlar",
  kills: (kills: number, headshots: number) => `${kills} kill, ${headshots} headshot`,
  seconds: (n: number) => `${n} soniya`,
  waiting: "Match tahlil qilinmoqda. Tayyor bo‘lsa, momentlari shu yerda chiqadi.",
  parseFailed: "Bu matchni tahlil qilib bo‘lmadi.",
  noMoments: "Bu matchda ajralib turgan moment topilmadi.",
  showAll: (n: number) => `Yana ${n} ta moment`,
  showLess: "Kamroq ko‘rsatish",
  create: "Klip yaratish", retry: "Qayta urinish", watch: "Ko‘rish",
  expired: "Match yozuvi eskirgan",
  matchesEmpty: "Hali match yo‘q",
  matchesEmptyText: "Competitive yoki Premier o‘ynang. Matchingizni o‘zimiz topamiz va eng zo‘r momentlarini shu yerda ko‘rsatamiz.",
  clipsEmpty: "Hali klip yo‘q",
  clipsEmptyText: "Matchlar bo‘limida momentni tanlang. Tayyor klip shu yerda va Telegram chatida chiqadi.",
  openMatches: "Matchlarni ko‘rish",
  setupLeft: (n: number) => n === 1 ? "Bitta qadam qoldi" : `${n} ta qadam qoldi`,
  setupSteam: "Steam’ni ulang", setupSteamDone: "Steam ulangan",
  setupTelegramDone: "Telegram ulangan", setupCodes: "Match kodlarini kiriting",
  enterCodes: "Kodlarni kiritish", connectSteam: "Steam’ni ulash",
  codesText: "Kodlarni saytda bir marta kiritasiz. Keyin matchlaringizni o‘zimiz topamiz.",
  steamText: "Momentlaringizni topish uchun saytda Steam akkauntingizni ulang.",
  sampleTitle: "Klipingiz mana shunday keladi",
  openSite: "Saytni ochish",
  send: "Chatga yuborish", sendVertical: "TikTok uchun yuborish", sending: "Yuborilmoqda",
  sent: "Klip bot chatiga yuborildi.", sendQueued: "Klip tez orada bot chatiga keladi.",
  videoError: "Video ochilmadi. Orqaga qaytib, klipni qayta oching.",
  outcome: { win: "G‘alaba", loss: "Mag‘lubiyat", draw: "Durang" }, killsDeaths: "Kill / o‘lim", rating: "Reyting",
  helpTitle: "Reyting va KAST nima?",
  helpRating: "Reyting butun o‘yiningizni bitta songa yig‘adi: kill, o‘lim, assist, zarar va KAST. 1.00 o‘rtacha o‘yin, 1.20 va undan yuqorisi zo‘r. Bu Nishonning o‘z hisobi, boshqa saytlardagi son biroz farq qilishi mumkin.",
  helpKast: "KAST: jamoaga foydangiz tekkan raundlar foizi. Raundda kill yoki assist qilgan, tirik qolgan yoki sizni o‘ldirgan raqibni sherigingiz 5 soniya ichida o‘ldirgan bo‘lsa, u hisobga kiradi.",
  share: "Havola bilan ulashish",
  shareText: "Havolani olgan har kim klipni kirmasdan ko‘radi.",
  shareCopy: "Nusxa olish",
  shareCopied: "Nusxalandi",
  shareTelegram: "Telegramda yuborish",
  shareClose: "Havolani yopish",
  remove: "Klipni o‘chirish", removing: "O‘chirilmoqda", keep: "Qolsin", removeYes: "Ha, o‘chirish",
  removeAsk: "Klip butunlay o‘chadi va oylik limit qaytmaydi. Bot chatiga kelgan video chatda qoladi.",
  back: "Orqaga",
  clipMessages: "Kliplar", delivery: "Tayyor klipni chatga yuborish",
  autoClips: "Avtomatik klip",
  autoClipsText: "Har matchdan keyin eng zo‘r moment o‘zi klip bo‘ladi. U oylik limitga kiradi.",
  autoNeedsDelivery: "Avval klipni chatga yuborishni yoqing.",
  news: "Yangiliklarni olish",
  language: "Til", accountTitle: "Akkaunt",
  codes: "Match kodlari", month: "Shu oydagi kliplar", yes: "kiritilgan", no: "kiritilmagan",
  steamNo: "ulanmagan",
  welcome: ["Siz o‘ynang.", "Klipni biz topamiz."],
  welcomeClip: "Mana shunday klip olasiz", sampleLabel: "Namuna klip",
  steps: [
    "Saytni oching va Steam orqali kiring",
    "Profilda «Telegram’ni ulash»ni bosing",
    "Match kodlarini kiriting va o‘ynang",
  ],
  connect: "Saytda boshlash", connected: "Ulab bo‘ldim",
  safe: "Steam parolingizni hech qachon so‘ramaymiz.",
  errors: {
    network: "Server bilan aloqa yo‘q. Internetni tekshiring.",
    telegram_sign_in_required: "Kirish muddati tugadi. Ilovani yopib, botdan qayta oching.",
    other: "Ma’lumotni yuklab bo‘lmadi.",
  },
  again: "Qayta urinish",
  outside: "Bu ilova Telegram ichida ochiladi.", openBot: "Botni ochish",
};

export type Copy = typeof uz;

const ruPlural = (n: number, one: string, few: string, many: string) => {
  const form = new Intl.PluralRules("ru").select(n);
  return `${n} ${form === "one" ? one : form === "few" ? few : many}`;
};

const ru: Copy = {
  matches: "Матчи", clips: "Клипы", settings: "Настройки", sections: "Разделы",
  usage: (used, limit) =>
    limit === null ? `Клипов за месяц: ${used}` : `Клипы за месяц: ${used} из ${clipLimitText(limit)}`,
  unknownMap: "Неизвестная карта", newMatch: "Новый матч",
  rounds: (n) => ruPlural(n, "раунд", "раунда", "раундов"),
  round: (n) => `раунд ${n}`,
  timeline: "Раунды",
  kills: (kills, headshots) => `убийств: ${kills}, в голову: ${headshots}`,
  seconds: (n) => ruPlural(n, "секунда", "секунды", "секунд"),
  waiting: "Матч разбирается. Моменты появятся здесь, когда всё будет готово.",
  parseFailed: "Не удалось разобрать этот матч.",
  noMoments: "Ярких моментов в этом матче не нашлось.",
  showAll: (n) => `Ещё ${ruPlural(n, "момент", "момента", "моментов")}`,
  showLess: "Свернуть",
  create: "Создать клип", retry: "Повторить", watch: "Смотреть",
  expired: "Запись матча устарела",
  matchesEmpty: "Матчей пока нет",
  matchesEmptyText: "Сыграйте Competitive или Premier. Мы сами найдём матч и покажем здесь лучшие моменты.",
  clipsEmpty: "Клипов пока нет",
  clipsEmptyText: "Выберите момент в разделе «Матчи». Готовый клип появится здесь и в чате Telegram.",
  openMatches: "Посмотреть матчи",
  setupLeft: (n: number) => n === 1 ? "Остался один шаг" : `Осталось шагов: ${n}`,
  setupSteam: "Подключите Steam", setupSteamDone: "Steam подключён",
  setupTelegramDone: "Telegram подключён", setupCodes: "Введите коды матчей",
  enterCodes: "Ввести коды", connectSteam: "Подключить Steam",
  codesText: "Коды вводят на сайте один раз. Дальше мы сами находим ваши матчи.",
  steamText: "Подключите аккаунт Steam на сайте, чтобы мы нашли ваши моменты.",
  sampleTitle: "Вот таким придёт ваш клип",
  openSite: "Открыть сайт",
  send: "Отправить в чат", sendVertical: "Отправить для TikTok", sending: "Отправляется",
  sent: "Клип отправлен в чат с ботом.", sendQueued: "Клип скоро придёт в чат с ботом.",
  videoError: "Видео не открылось. Вернитесь назад и откройте клип снова.",
  outcome: { win: "Победа", loss: "Поражение", draw: "Ничья" }, killsDeaths: "Убийства / смерти", rating: "Рейтинг",
  helpTitle: "Что такое рейтинг и KAST?",
  helpRating: "Рейтинг сводит всю игру к одному числу: убийства, смерти, ассисты, урон и KAST. 1.00 значит средняя игра, от 1.20 отличная. Это собственный расчёт Nishon, на других сайтах число может немного отличаться.",
  helpKast: "KAST: доля раундов, где вы принесли пользу команде. Раунд засчитывается, если вы сделали убийство или ассист, выжили или вашего убийцу за 5 секунд убил напарник.",
  share: "Поделиться ссылкой",
  shareText: "Любой, у кого есть ссылка, посмотрит клип без входа.",
  shareCopy: "Скопировать",
  shareCopied: "Скопировано",
  shareTelegram: "Отправить в Telegram",
  shareClose: "Закрыть ссылку",
  remove: "Удалить клип", removing: "Удаляется", keep: "Оставить", removeYes: "Да, удалить",
  removeAsk: "Клип удалится навсегда, месячный лимит не вернётся. Видео, уже присланное в чат с ботом, останется там.",
  back: "Назад",
  clipMessages: "Клипы", delivery: "Присылать готовый клип в чат",
  autoClips: "Автоклип",
  autoClipsText: "После каждого матча лучший момент сам становится клипом. Он входит в месячный лимит.",
  autoNeedsDelivery: "Сначала включите отправку клипов в чат.",
  news: "Получать новости",
  language: "Язык", accountTitle: "Аккаунт",
  codes: "Коды матчей", month: "Клипы за месяц", yes: "введены", no: "не введены",
  steamNo: "не подключён",
  welcome: ["Вы играете.", "Клип найдём мы."],
  welcomeClip: "Вот такой клип вы получите", sampleLabel: "Пример клипа",
  steps: [
    "Откройте сайт и войдите через Steam",
    "В профиле нажмите «Подключить Telegram»",
    "Введите коды матчей и играйте",
  ],
  connect: "Начать на сайте", connected: "Уже подключил",
  safe: "Мы никогда не спрашиваем пароль Steam.",
  errors: {
    network: "Нет связи с сервером. Проверьте интернет.",
    telegram_sign_in_required: "Время входа истекло. Закройте приложение и откройте его из бота.",
    other: "Не удалось загрузить данные.",
  },
  again: "Повторить",
  outside: "Это приложение открывается внутри Telegram.", openBot: "Открыть бота",
};

const enPlural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const en: Copy = {
  matches: "Matches", clips: "Clips", settings: "Settings", sections: "Sections",
  usage: (used, limit) =>
    limit === null ? `${enPlural(used, "clip")} this month` : `${used} of ${clipLimitText(limit)} clips this month`,
  unknownMap: "Unknown map", newMatch: "New match",
  rounds: (n) => enPlural(n, "round"),
  round: (n) => `round ${n}`,
  timeline: "Rounds",
  kills: (kills, headshots) => `${enPlural(kills, "kill")}, ${enPlural(headshots, "headshot")}`,
  seconds: (n) => enPlural(n, "second"),
  waiting: "This match is being analysed. Its moments will show up here.",
  parseFailed: "This match could not be analysed.",
  noMoments: "No standout moments in this match.",
  showAll: (n) => `${n} more ${n === 1 ? "moment" : "moments"}`,
  showLess: "Show less",
  create: "Create clip", retry: "Try again", watch: "Watch",
  expired: "Match recording expired",
  matchesEmpty: "No matches yet",
  matchesEmptyText: "Play Competitive or Premier. We find the match ourselves and show its best moments here.",
  clipsEmpty: "No clips yet",
  clipsEmptyText: "Pick a moment in Matches. The finished clip appears here and in your Telegram chat.",
  openMatches: "See matches",
  setupLeft: (n: number) => n === 1 ? "One step left" : `${n} steps left`,
  setupSteam: "Connect Steam", setupSteamDone: "Steam connected",
  setupTelegramDone: "Telegram connected", setupCodes: "Enter your match codes",
  enterCodes: "Enter the codes", connectSteam: "Connect Steam",
  codesText: "You enter the codes once on the site. After that we find your matches ourselves.",
  steamText: "Connect your Steam account on the site so we can find your moments.",
  sampleTitle: "Your clip will look like this",
  openSite: "Open the site",
  send: "Send to chat", sendVertical: "Send for TikTok", sending: "Sending",
  sent: "The clip is in your chat with the bot.", sendQueued: "The clip will arrive in your chat with the bot soon.",
  videoError: "The video did not open. Go back and open the clip again.",
  outcome: { win: "Win", loss: "Loss", draw: "Draw" }, killsDeaths: "Kills / deaths", rating: "Rating",
  helpTitle: "What are the rating and KAST?",
  helpRating: "The rating sums up your whole game in one number: kills, deaths, assists, damage and KAST. 1.00 is an average game, 1.20 and above is excellent. It is Nishon’s own count, so other sites may show a slightly different number.",
  helpKast: "KAST is the share of rounds where you helped the team. A round counts if you got a kill or an assist, survived, or a teammate killed your killer within 5 seconds.",
  share: "Share a link",
  shareText: "Anyone with the link can watch the clip without signing in.",
  shareCopy: "Copy",
  shareCopied: "Copied",
  shareTelegram: "Send on Telegram",
  shareClose: "Close the link",
  remove: "Delete clip", removing: "Deleting", keep: "Keep it", removeYes: "Yes, delete",
  removeAsk: "The clip is deleted for good, and your monthly limit does not come back. A video already sent to the bot chat stays there.",
  back: "Back",
  clipMessages: "Clips", delivery: "Send finished clips to the chat",
  autoClips: "Automatic clip",
  autoClipsText: "After each match the best moment becomes a clip by itself. It counts towards your monthly limit.",
  autoNeedsDelivery: "Turn on sending clips to the chat first.",
  news: "Receive news",
  language: "Language", accountTitle: "Account",
  codes: "Match codes", month: "Clips this month", yes: "entered", no: "missing",
  steamNo: "not connected",
  welcome: ["You play.", "We find the clip."],
  welcomeClip: "This is the clip you get", sampleLabel: "Sample clip",
  steps: [
    "Open the site and sign in through Steam",
    "Press \"Connect Telegram\" on the Profile page",
    "Enter your match codes and play",
  ],
  connect: "Start on the site", connected: "I've connected",
  safe: "We never ask for your Steam password.",
  errors: {
    network: "Can't reach the server. Check your internet.",
    telegram_sign_in_required: "Your sign-in expired. Close the app and open it from the bot again.",
    other: "The data could not be loaded.",
  },
  again: "Try again",
  outside: "This app opens inside Telegram.", openBot: "Open the bot",
};

export const copy: Record<AppLanguage, Copy> = { uz, ru, en };

export const languageNames: Record<AppLanguage, string> = {
  uz: "O‘zbekcha", ru: "Русский", en: "English",
};

export function guessLanguage(code: string | undefined): AppLanguage {
  const short = code?.slice(0, 2).toLowerCase();
  return short === "uz" || short === "ru" ? short : "en";
}

const uzMonths = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

// Phones often have no Uzbek dates, so those are written here.
export function dayText(value: string, language: AppLanguage): string {
  const date = new Date(value);
  return language === "uz"
    ? `${date.getDate()}-${uzMonths[date.getMonth()]}`
    : date.toLocaleDateString(language, { day: "numeric", month: "long" });
}
