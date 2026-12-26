// Words of the saves, for the site, the mini app and the picture. The site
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
  savedMe: "sizni ham qutqarishgan",
  bookTitle: "Qarz daftari",
  bookText: "Bitta qutqarish, bitta choy. Hisobli do‘st ayrilmas.",
  mate: "Sherigingiz",
  bookSaved: "Siz qutqardingiz",
  bookSavedMe: "Sizni qutqardi",
  bookDebt: "Hisob",
  owesYou: "Sizdan {n} ta choy qarz",
  youOwe: "Siz {n} ta choy qarzsiz",
  even: "Hisob teng",
  // On the picture, which goes to friends, the player speaks.
  mySaved: "Men qutqardim",
  mySavedMe: "Meni qutqardi",
  owesMe: "Mendan {n} ta choy qarz",
  iOwe: "Men {n} ta choy qarzman",
  owner: "Daftar egasi: {name}",
  ruleTitle: "Daftar qoidasi",
  ruleSteps: [
    "Raqib sherigingizga o‘q tekkizdi.",
    "Siz o‘sha raqibni 3 soniya ichida o‘ldirdingiz.",
    "Sherigingiz omon qoldi. Endi u sizdan bitta choy qarz.",
  ],
  ruleStamp: "+1 choy",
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
  count: "{n}",
  savedMe: "раз спасали и вас",
  bookTitle: "Долговая книжка",
  bookText: "Одно спасение, один чай. Счёт дружбе не помеха.",
  mate: "Тиммейт",
  bookSaved: "Спасли вы",
  bookSavedMe: "Спасли вас",
  bookDebt: "Итог",
  owesYou: "Долг вам: чай ×{n}",
  youOwe: "Ваш долг: чай ×{n}",
  even: "В расчёте",
  mySaved: "Мои спасения",
  mySavedMe: "Меня спасли",
  owesMe: "Долг мне: чай ×{n}",
  iOwe: "Мой долг: чай ×{n}",
  owner: "Книжка игрока {name}",
  ruleTitle: "Правило книжки",
  ruleSteps: [
    "Враг попал в вашего тиммейта.",
    "Вы убили этого врага за 3 секунды.",
    "Тиммейт выжил. Теперь за ним один чай.",
  ],
  ruleStamp: "+1 чай",
  ruleNote: "Матчей посчитано: {n}. Гранаты и огонь не считаются.",
};

const en: SavesText = {
  times: { one: "time you saved a teammate", few: "times you saved a teammate" },
  none: "You have not saved anyone yet. The count starts with your first save.",
  last: "Latest: {map}round {round}. {name} had {health} HP left, you stopped the enemy in {time} s.",
  most: "saved by you most, ×{n}",
  health: "{n} HP",
  closest: "closest call",
  count: "{n}",
  savedMe: "times you were saved too",
  bookTitle: "The debt book",
  bookText: "One save, one tea. Good accounts make good friends.",
  mate: "Teammate",
  bookSaved: "You saved",
  bookSavedMe: "Saved you",
  bookDebt: "Balance",
  owesYou: "Owes you tea ×{n}",
  youOwe: "You owe tea ×{n}",
  even: "Even",
  mySaved: "I saved",
  mySavedMe: "Saved me",
  owesMe: "Owes me tea ×{n}",
  iOwe: "I owe tea ×{n}",
  owner: "Kept by {name}",
  ruleTitle: "The book’s rule",
  ruleSteps: [
    "An enemy hit your teammate.",
    "You killed that enemy within 3 seconds.",
    "The teammate lived. Now they owe you one tea.",
  ],
  ruleStamp: "+1 tea",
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

/** Tea is owed for each save that was not returned. */
export function debtOf({ saved, savedMe }: SavedMate, language: AppLanguage, asPlayer = false) {
  const t = savesText[language];
  const debt = saved - savedMe;
  const kind = debt > 0 ? "owesYou" as const : debt < 0 ? "youOwe" as const : "even" as const;
  const words = asPlayer ? { owesYou: t.owesMe, youOwe: t.iOwe, even: t.even } : t;
  return { kind, text: words[kind].replace("{n}", String(Math.abs(debt))) };
}
