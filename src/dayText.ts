type SiteLanguage = "uz" | "ru" | "en";

const uzMonths = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

// Phones often have no Uzbek dates, so those are written here.
export function dayText(value: string, language: SiteLanguage): string {
  const date = new Date(value);
  return language === "uz"
    ? `${date.getDate()}-${uzMonths[date.getMonth()]}`
    : date.toLocaleDateString(language, { day: "numeric", month: "long" });
}

export function clockText(value: string): string {
  const date = new Date(value);
  return [date.getHours(), date.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
}

const agoWords = {
  uz: { now: "hozirgina", minutes: "{n} daqiqa oldin", hours: "{n} soat oldin" },
  ru: { now: "только что", minutes: "{n} мин. назад", hours: "{n} ч. назад" },
  en: { now: "just now", minutes: "{n} min ago", hours: "{n} h ago" },
};

export function agoText(value: string, language: SiteLanguage, now = Date.now()): string {
  const minutes = Math.floor((now - Date.parse(value)) / 60_000);
  const words = agoWords[language];
  if (minutes < 1) return words.now;
  if (minutes < 60) return words.minutes.replace("{n}", String(minutes));
  if (minutes < 24 * 60) return words.hours.replace("{n}", String(Math.floor(minutes / 60)));
  return dayText(value, language);
}
