// Words of the saves, for the site, the mini app and the picture. The site
// imports this file, so nothing here may need Node.
import type { Food } from "../brand/foodArt.js";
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
  bookText: "Bitta qutqarish, bitta choy. Qarz ko‘paysa, oshgacha boradi.",
  mate: "Sherigingiz",
  bookSaved: "Siz qutqardingiz",
  bookSavedMe: "Sizni qutqardi",
  bookDebt: "Hisob",
  owesYou: "Sizdan {debt} qarz",
  youOwe: "Siz {debt} qarzsiz",
  even: "Hisob teng",
  debts: {
    tea: "{n} ta choy", somsa: "somsa", osh: "bir lagan osh", feast: "to‘y oshi",
  } as Record<Food, string>,
  foods: { tea: "Choy", somsa: "Somsa", osh: "Osh", feast: "To‘y oshi" } as Record<Food, string>,
  nextFood: "Yana {n} marta qutqarsangiz: {food}",
  foodsTitle: "Qarz qanday o‘sadi",
  foodsText: "Hisob har bir sherik bilan alohida. U ham sizni qutqarsa, qarz kamayadi.",
  // On the picture, which goes to friends, the player speaks.
  mySaved: "Men qutqardim",
  mySavedMe: "Meni qutqardi",
  owesMe: "Mendan {debt} qarz",
  iOwe: "Men {debt} qarzman",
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
  bookText: "Одно спасение, один чай. Большой долг доходит до плова.",
  mate: "Тиммейт",
  bookSaved: "Спасли вы",
  bookSavedMe: "Спасли вас",
  bookDebt: "Итог",
  owesYou: "Долг вам: {debt}",
  youOwe: "Ваш долг: {debt}",
  even: "В расчёте",
  debts: { tea: "чай ×{n}", somsa: "самса", osh: "ляган плова", feast: "свадебный плов" },
  foods: { tea: "Чай", somsa: "Самса", osh: "Плов", feast: "Свадебный плов" },
  nextFood: "Дальше: {food}. Осталось спасений: {n}",
  foodsTitle: "Как растёт долг",
  foodsText: "Счёт с каждым тиммейтом отдельный. Если он спасёт вас, долг уменьшится.",
  mySaved: "Мои спасения",
  mySavedMe: "Меня спасли",
  owesMe: "Долг мне: {debt}",
  iOwe: "Мой долг: {debt}",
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
  bookText: "One save, one tea. A big debt grows into plov.",
  mate: "Teammate",
  bookSaved: "You saved",
  bookSavedMe: "Saved you",
  bookDebt: "Balance",
  owesYou: "Owes you {debt}",
  youOwe: "You owe {debt}",
  even: "Even",
  debts: { tea: "tea ×{n}", somsa: "a samsa", osh: "a plate of plov", feast: "a wedding plov" },
  foods: { tea: "Tea", somsa: "Samsa", osh: "Plov", feast: "Wedding plov" },
  nextFood: "Next: {food}. Saves to go: {n}",
  foodsTitle: "How the debt grows",
  foodsText: "Each teammate has their own balance. When they save you, the debt shrinks.",
  mySaved: "I saved",
  mySavedMe: "Saved me",
  owesMe: "Owes me {debt}",
  iOwe: "I owe {debt}",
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

/** The bigger the debt, the bigger the table. */
export const foodSteps: ReadonlyArray<{ food: Food; from: number }> = [
  { food: "tea", from: 1 }, { food: "somsa", from: 3 }, { food: "osh", from: 5 }, { food: "feast", from: 10 },
];

/** "1–2", "10+": the saves that make each food. */
export const foodRange = (index: number): string => {
  const next = foodSteps[index + 1];
  return next ? `${foodSteps[index].from}–${next.from - 1}` : `${foodSteps[index].from}+`;
};

/** Food is owed for the saves that were not returned. */
export function debtOf({ saved, savedMe }: SavedMate, language: AppLanguage, asPlayer = false) {
  const t = savesText[language];
  const debt = Math.abs(saved - savedMe);
  if (debt === 0) return { kind: "even" as const, text: t.even, food: null, next: null };
  const kind = saved > savedMe ? "owesYou" as const : "youOwe" as const;
  const step = foodSteps.filter(({ from }) => debt >= from).length - 1;
  const { food } = foodSteps[step];
  const words = asPlayer ? { owesYou: t.owesMe, youOwe: t.iOwe } : t;
  const upcoming = kind === "owesYou" ? foodSteps[step + 1] : undefined;
  return {
    kind,
    text: words[kind].replace("{debt}", t.debts[food].replace("{n}", String(debt))),
    food,
    next: upcoming ? {
      text: t.nextFood.replace("{n}", String(upcoming.from - debt))
        .replace("{food}", t.foods[upcoming.food].toLowerCase()),
      part: debt / upcoming.from,
    } : null,
  };
}
