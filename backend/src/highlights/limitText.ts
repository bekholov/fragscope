// Limits and storage in people's words, for the site, the mini app and the bot.
// The site imports this file too, so no Node code may be imported here.
export type LimitLanguage = "uz" | "ru" | "en";

const months: Record<LimitLanguage, string[]> = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

// Days here are always the ones in Tashkent, where the limits turn over.
function dayAndMonth(value: string, language: LimitLanguage): string {
  const time = value.length === 10 ? Date.parse(value) : Date.parse(value) + 5 * 60 * 60 * 1000;
  const date = new Date(time);
  const month = months[language][date.getUTCMonth()];
  if (language === "en") return `${month} ${date.getUTCDate()}`;
  return language === "uz" ? `${date.getUTCDate()}-${month}` : `${date.getUTCDate()} ${month}`;
}

const size = (bytes: number, megabytes: string, gigabytes: string) => bytes < 1_000_000_000
  ? `${Math.round(bytes / 1_000_000)} ${megabytes}`
  : `${Math.round(bytes / 100_000_000) / 10} ${gigabytes}`;

type LimitCopy = {
  /** Heading of "used / limit"; null days mean a month. */
  usage: (days: number | null) => string;
  next: (day: string) => string;
  date: (value: string) => string;
  size: (bytes: number) => string;
  keep: string;
  kept: string;
  keepNote: string;
  keepError: string;
  goesFirst: string;
  full: string;
  allKept: string;
  grace: (limit: string, day: string) => string;
  botFull: (limit: string, clip: string) => string;
  botKept: (limit: string) => string;
  botGrace: (limit: string, day: string) => string;
  openApp: string;
};

export const limitText: Record<LimitLanguage, LimitCopy> = {
  uz: {
    usage: (days) => days === null ? "Shu oydagi kliplar" : days === 1 ? "Bugungi kliplar" : "Oxirgi 2 kundagi kliplar",
    next: (day) => `Keyingi klip: ${dayAndMonth(day, "uz")}dan`,
    date: (value) => dayAndMonth(value, "uz"),
    size: (bytes) => size(bytes, "MB", "GB"),
    keep: "Saqlab qo‘yish",
    kept: "Saqlab qo‘yilgan",
    keepNote: "Joy to‘lsa, eng eski klip o‘zi o‘chadi. Saqlab qo‘yilgan klip o‘chmaydi.",
    keepError: "Saqlab bo‘lmadi. Qayta urinib ko‘ring.",
    goesFirst: "Joy to‘lgan: keyingi klipda shu o‘chadi",
    full: "Joy to‘ldi. Yangi klip tayyor bo‘lganda eng eskisi o‘chadi. Keraklisini saqlab qo‘ying yoki yuklab oling.",
    allKept: "Joy to‘ldi va hamma klip saqlab qo‘yilgan. Yangi klip uchun bittasini o‘chiring yoki belgisini oling.",
    grace: (limit, day) => `Tarifingizda joy ${limit}. ${day}gacha hamma klip turadi, keyin ortig‘i eng eskisidan boshlab o‘chadi. Keraklisini saqlab qo‘ying yoki yuklab oling.`,
    botFull: (limit, clip) => `📦 Kliplaringiz uchun joy to‘ldi (${limit}). Endi har yangi klip tayyor bo‘lganda eng eskisi o‘chadi${clip ? `, birinchisi: ${clip}` : ""}.\n\nKerakli klipni «Saqlab qo‘yish» bilan belgilang, u o‘chmaydi.`,
    botKept: (limit) => `📦 Kliplaringiz uchun joy to‘ldi (${limit}) va hammasi saqlab qo‘yilgan. Yangi klip uchun bittasini o‘chiring yoki belgisini oling.`,
    botGrace: (limit, day) => `📦 Tarifingizda kliplar uchun joy ${limit}, sizda esa undan ko‘p. ${day}gacha hammasi turadi, keyin ortig‘i eng eskisidan boshlab o‘chadi.\n\nKerakli klipni «Saqlab qo‘yish» bilan belgilang yoki yuklab oling.`,
    openApp: "Kliplarni ochish",
  },
  ru: {
    usage: (days) => days === null ? "Клипы за месяц" : days === 1 ? "Клипы за сегодня" : "Клипы за 2 дня",
    next: (day) => `Следующий клип: с ${dayAndMonth(day, "ru")}`,
    date: (value) => dayAndMonth(value, "ru"),
    size: (bytes) => size(bytes, "МБ", "ГБ"),
    keep: "Сохранить",
    kept: "Сохранён",
    keepNote: "Когда место закончится, самый старый клип удалится сам. Сохранённый клип не удаляется.",
    keepError: "Не удалось сохранить. Попробуйте ещё раз.",
    goesFirst: "Места нет: со следующим клипом удалится этот",
    full: "Место закончилось. Когда новый клип будет готов, самый старый удалится. Нужные сохраните или скачайте.",
    allKept: "Место закончилось, и все клипы сохранены. Для нового удалите один или снимите отметку.",
    grace: (limit, day) => `В вашем тарифе ${limit} места. До ${day} останутся все клипы, потом лишние удалятся, начиная с самых старых. Нужные сохраните или скачайте.`,
    botFull: (limit, clip) => `📦 Место для ваших клипов закончилось (${limit}). Теперь с каждым новым клипом удаляется самый старый${clip ? `, первым: ${clip}` : ""}.\n\nНужный клип отметьте кнопкой «Сохранить», он не удалится.`,
    botKept: (limit) => `📦 Место для ваших клипов закончилось (${limit}), и все они сохранены. Для нового удалите один или снимите отметку.`,
    botGrace: (limit, day) => `📦 В вашем тарифе ${limit} места для клипов, а у вас занято больше. До ${day} останутся все, потом лишние удалятся, начиная с самых старых.\n\nНужный клип отметьте кнопкой «Сохранить» или скачайте.`,
    openApp: "Открыть клипы",
  },
  en: {
    usage: (days) => days === null ? "Clips this month" : days === 1 ? "Clips today" : "Clips in the last 2 days",
    next: (day) => `Next clip: from ${dayAndMonth(day, "en")}`,
    date: (value) => dayAndMonth(value, "en"),
    size: (bytes) => size(bytes, "MB", "GB"),
    keep: "Keep",
    kept: "Kept",
    keepNote: "When the space runs out, the oldest clip is deleted by itself. A kept clip stays.",
    keepError: "Could not keep it. Try again.",
    goesFirst: "No space left: the next clip replaces this one",
    full: "The space is full. When a new clip is ready, the oldest one is deleted. Keep or download the ones you need.",
    allKept: "The space is full and every clip is kept. Delete one or unmark it to make a new clip.",
    grace: (limit, day) => `Your plan has ${limit} of space. All clips stay until ${day}, then the extra ones are deleted, oldest first. Keep or download the ones you need.`,
    botFull: (limit, clip) => `📦 The space for your clips is full (${limit}). From now on each new clip replaces the oldest one${clip ? `, first: ${clip}` : ""}.\n\nMark a clip you need with “Keep” and it stays.`,
    botKept: (limit) => `📦 The space for your clips is full (${limit}) and all of them are kept. Delete one or unmark it to make a new clip.`,
    botGrace: (limit, day) => `📦 Your plan has ${limit} for clips and you use more. All of them stay until ${day}, then the extra ones are deleted, oldest first.\n\nMark a clip you need with “Keep” or download it.`,
    openApp: "Open clips",
  },
};
