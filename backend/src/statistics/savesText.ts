// Words of the saves, for the site and the mini app. The site
// imports this file, so nothing here may need Node.
import type { AppLanguage } from "../highlights/momentText.js";

export type SavedMate = {
  name: string | null;
  /** Times the player saved them, and times they saved the player. */
  saved: number;
  savedMe: number;
};

export type Saves = {
  /** The player's name in the latest match. */
  name: string | null;
  /** Matches that were looked through; none hides the section. */
  matches: number;
  saved: number;
  savedMe: number;
  last: {
    name: string | null; map: string | null; round: number; health: number; reactionMs: number;
  } | null;
  /** The least health a saved teammate had. */
  closest: number | null;
  people: SavedMate[];
  /** Who saved the player, the most often first, with the latest time. */
  savers: { name: string | null; count: number; map: string | null; round: number }[];
};

const uz = {
  // After the big number.
  times: { one: "marta sherigingizni qutqardingiz", few: "marta sherigingizni qutqardingiz" },
  none: "Hali hech kimni qutqarmagansiz. Hisob birinchi qutqarishdan boshlanadi.",
  last: "Oxirgisi: {map}{round}-raund. {name}: {health} jon qolgan edi, raqibni {time} soniyada to‘xtatdingiz.",
  most: "eng ko‘p qutqarganingiz, {n} marta",
  health: "{n} jon",
  closest: "eng qaltis qutqarish",
  count: "{n} marta",
  savedMe: "Sizni ham qutqarishgan: {n} marta",
  lastTime: "oxirgisi: {place}",
  round: "{n}-raund",
  mate: "Sherigingiz",
  ruleTitle: "Qutqarish qanday sanaladi",
  ruleSteps: [
    "Raqib sherigingizga o‘q tekkizdi.",
    "Siz o‘sha raqibni 3 soniya ichida o‘ldirdingiz.",
    "Sherigingiz yana kamida 3 soniya yashadi.",
  ],
  ruleNote: "Sanalgan matchlar: {n}. Granata va olov hisobga kirmaydi.",
};

export type SavesText = typeof uz;

const ru: SavesText = {
  times: { one: "раз вы спасли тиммейта", few: "раза вы спасли тиммейта" },
  none: "Вы пока никого не спасли. Счёт начнётся с первого спасения.",
  last: "Последний раз: {map}раунд {round}. {name}: оставалось {health} HP, вы остановили врага за {time} с.",
  most: "чаще всего спасали вы, раз: {n}",
  health: "{n} HP",
  closest: "самое рискованное спасение",
  count: "×{n}",
  savedMe: "Вас тоже спасали, раз: {n}",
  lastTime: "последний раз: {place}",
  round: "раунд {n}",
  mate: "Тиммейт",
  ruleTitle: "Как считается спасение",
  ruleSteps: [
    "Враг попал в вашего тиммейта.",
    "Вы убили этого врага за 3 секунды.",
    "Тиммейт прожил ещё хотя бы 3 секунды.",
  ],
  ruleNote: "Матчей посчитано: {n}. Гранаты и огонь не считаются.",
};

const en: SavesText = {
  times: { one: "time you saved a teammate", few: "times you saved a teammate" },
  none: "You have not saved anyone yet. The count starts with your first save.",
  last: "Latest: {map}round {round}. {name} had {health} HP left, you stopped the enemy in {time} s.",
  most: "saved by you most, ×{n}",
  health: "{n} HP",
  closest: "closest call",
  count: "×{n}",
  savedMe: "Teammates saved you too: ×{n}",
  lastTime: "latest: {place}",
  round: "round {n}",
  mate: "Teammate",
  ruleTitle: "How a save is counted",
  ruleSteps: [
    "An enemy hit your teammate.",
    "You killed that enemy within 3 seconds.",
    "The teammate lived for at least 3 more seconds.",
  ],
  ruleNote: "Matches counted: {n}. Grenades and fire do not count.",
};

export const savesText: Record<AppLanguage, SavesText> = { uz, ru, en };

const rules = { uz: "uz", ru: "ru", en: "en" } as const;

/** The words after the number: "3 раза", "1 time". */
export function timesText(count: number, language: AppLanguage): string {
  const { times } = savesText[language];
  const form = new Intl.PluralRules(rules[language]).select(count);
  if (language === "ru") return form === "few" ? times.few : times.one;
  return form === "one" ? times.one : times.few;
}

export function lastSaveText(last: NonNullable<Saves["last"]>, language: AppLanguage): string {
  const t = savesText[language];
  const seconds = (Math.max(100, last.reactionMs) / 1000).toFixed(1);
  const values: Record<string, string> = {
    map: last.map ? `${last.map}, ` : "",
    round: String(last.round),
    name: last.name ?? t.mate,
    health: String(last.health),
    time: language === "en" ? seconds : seconds.replace(".", ","),
  };
  return t.last.replace(/\{(\w+)\}/g, (_, key: string) => values[key]);
}
