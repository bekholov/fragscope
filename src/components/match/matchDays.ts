import { dayText } from "../../dayText";
import type { AppLanguage } from "../../miniapp/api";

const words = {
  uz: { today: "Bugun", yesterday: "Kecha", waiting: "Tayyorlanmoqda" },
  ru: { today: "Сегодня", yesterday: "Вчера", waiting: "Готовятся" },
  en: { today: "Today", yesterday: "Yesterday", waiting: "Getting ready" },
};

const dayStart = (time: Date) => new Date(time.getFullYear(), time.getMonth(), time.getDate());

/** Newest day first; matches without a date yet come before all days. */
export function matchDays<T>(
  matches: T[],
  dateOf: (match: T) => string | null,
  language: AppLanguage,
  now = new Date(),
): { name: string; matches: T[] }[] {
  const today = dayStart(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const days = new Map<number, T[]>();
  const time = (match: T) => Date.parse(dateOf(match) ?? "") || Infinity;
  for (const match of [...matches].sort((left, right) => {
    const [a, b] = [time(left), time(right)];
    return a === b ? 0 : b > a ? 1 : -1;
  })) {
    const date = dateOf(match);
    const day = date ? dayStart(new Date(date)).getTime() : Infinity;
    days.set(day, [...days.get(day) ?? [], match]);
  }
  return [...days].map(([day, items]) => ({
    name: day === Infinity
      ? words[language].waiting
      : day === today.getTime()
        ? words[language].today
        : day === yesterday.getTime()
          ? words[language].yesterday
          : dayText(new Date(day).toISOString(), language),
    matches: items,
  }));
}
