import { mapTitle, momentTitle, weaponTitle, type AppLanguage } from "../highlights/momentText.js";

export type PaperMoment = { type: string; kills: number; map: string | null; round: number };

/** Everything the newspaper may write about; all of it comes from the week's matches. */
export type Paper = {
  name: string;
  /** Monday and Sunday, as UTC midnights. */
  from: Date;
  to: Date;
  matches: number;
  /** Among the matches whose result the demo tells. */
  won: number;
  lost: number;
  kills: number;
  deaths: number;
  rating: number | null;
  /** The most played first. */
  maps: Array<{ map: string | null; won: number; lost: number }>;
  best: PaperMoment | null;
  /** Teammates saved this week, and the least health one of them had. */
  saved: number;
  closest: number | null;
  /** Weapons of the week, the most kills first. */
  weapons: Array<{ weapon: string; kills: number }>;
};

export type PaperStory = {
  title: string;
  issue: string;
  dates: string;
  price: string;
  headline: string;
  /** No title when the week had no moment. */
  picture: { title: string | null; text: string };
  columns: Array<{ title: string; text: string }>;
  riddle: { title: string; question: string; options: string; answer: string } | null;
  footer: string;
};

const uz = {
  title: "Nishon gazetasi", issue: "{name}ning soni", price: "Bepul",
  footer: "Keyingi son yakshanba kuni",
  ace: "ACE! {name} butun jamoani bir o‘zi yiqitdi",
  clutch: "{name} {n} raqibga qarshi yolg‘iz qoldi va yutdi",
  quad: "{name} bitta raundda to‘rt raqibni yiqitdi",
  triple: "{name} bitta raundda uch raqibni yiqitdi",
  saves: "{name} bu hafta sherigini {n} marta qutqardi",
  wins: "{name} uchun omadli hafta: {n} g‘alaba",
  losses: "{name} uchun qiyin hafta: {n} mag‘lubiyat",
  played: "{name} bu hafta {n} ta match o‘ynadi",
  moment: "{moment}. Haftaning eng zo‘r momenti.",
  noMoment: "Bu hafta klipga arzigulik moment chiqmadi. Keyingi sonni kutamiz.",
  round: "{n}-raund",
  sport: "Sport", matches: "{n} ta match", won: "{n} tasi yutildi", rating: "Reyting {n}",
  weather: "Ob-havo", sun: "{map}: quyosh", rain: "{map}: yomg‘ir", cloud: "{map}: bulut", fog: "{map}: tuman",
  rescue: "Tez yordam", rescueText: "Sherikda {n} jon qolgan edi, {name} ulgurdi",
  numbers: "Raqamlar", numbersText: "{kills} ta kill, {deaths} ta o‘lim",
  riddle: "Hafta jumbog‘i",
  question: "{name} bu hafta qaysi qurol bilan ko‘proq kill qildi?",
  answer: "Javob: {weapon}, {n} ta kill",
};
export type PaperWords = typeof uz;

// Russian and English avoid words that would need the player's gender.
const ru: PaperWords = {
  title: "Газета Nishon", issue: "Номер игрока {name}", price: "Бесплатно",
  footer: "Следующий номер в воскресенье",
  ace: "Эйс! {name} против всей команды",
  clutch: "{name} один на {n}, и раунд взят",
  quad: "{name}: четыре врага за один раунд",
  triple: "{name}: три врага за один раунд",
  saves: "{name}: спасений за неделю {n}",
  wins: "Удачная неделя, {name}! Побед: {n}",
  losses: "Трудная неделя, {name}. Поражений: {n}",
  played: "{name}: матчей за неделю {n}",
  moment: "{moment}. Лучший момент недели.",
  noMoment: "На этой неделе момента для клипа не нашлось. Ждём следующий номер.",
  round: "раунд {n}",
  sport: "Спорт", matches: "Матчей: {n}", won: "побед: {n}", rating: "Рейтинг {n}",
  weather: "Погода", sun: "{map}: солнце", rain: "{map}: дождь", cloud: "{map}: облачно", fog: "{map}: туман",
  rescue: "Скорая помощь", rescueText: "У тиммейта оставалось {n} HP, но {name} рядом",
  numbers: "Цифры", numbersText: "Убийств: {kills}, смертей: {deaths}",
  riddle: "Загадка недели",
  question: "{name}: с каким оружием было больше убийств на этой неделе?",
  answer: "Ответ: {weapon}, убийств: {n}",
};

const en: PaperWords = {
  title: "The Nishon Paper", issue: "{name}’s issue", price: "Free",
  footer: "Next issue on Sunday",
  ace: "ACE! {name} takes down the whole team",
  clutch: "{name} stands alone against {n} and wins",
  quad: "{name} takes four enemies in one round",
  triple: "{name} takes three enemies in one round",
  saves: "{name} saves teammates this week: ×{n}",
  wins: "A lucky week for {name}. Wins: {n}",
  losses: "A hard week for {name}. Losses: {n}",
  played: "{name} is back on the server. Matches: {n}",
  moment: "{moment}. The best moment of the week.",
  noMoment: "No moment was worth a clip this week. See you in the next issue.",
  round: "round {n}",
  sport: "Sport", matches: "Matches: {n}", won: "won: {n}", rating: "Rating {n}",
  weather: "Weather", sun: "{map}: sunny", rain: "{map}: rain", cloud: "{map}: cloudy", fog: "{map}: fog",
  rescue: "First aid", rescueText: "A teammate had {n} HP left, {name} made it in time",
  numbers: "Numbers", numbersText: "Kills: {kills}, deaths: {deaths}",
  riddle: "Riddle of the week",
  question: "Which weapon got {name} the most kills this week?",
  answer: "Answer: {weapon}, kills: {n}",
};

export const paperWords: Record<AppLanguage, PaperWords> = { uz, ru, en };

const months: Record<AppLanguage, string[]> = {
  uz: ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"],
  ru: ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

export function weekDates(from: Date, to: Date, language: AppLanguage): string {
  const day = (date: Date) => date.getUTCDate();
  const month = (date: Date) => months[language][date.getUTCMonth()];
  const same = from.getUTCMonth() === to.getUTCMonth();
  if (language === "en") {
    return `${month(from)} ${day(from)}–${same ? "" : `${month(to)} `}${day(to)}`;
  }
  const mark = language === "uz" ? "-" : " ";
  return `${day(from)}${same ? "" : `${mark}${month(from)} `}–${same ? "" : " "}${day(to)}${mark}${month(to)}`;
}

// A name is put in as it is: "$&" in one must not mean anything.
const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole));

function headline(paper: Paper, t: PaperWords): string {
  const { name, best } = paper;
  const against = Number(best?.type.match(/^clutch_1v(\d)$/)?.[1] ?? 0);
  if (best && best.kills >= 5 && against === 0) return fill(t.ace, { name });
  if (against >= 2) return fill(t.clutch, { name, n: against });
  if (best && best.kills === 4 && against === 0) return fill(t.quad, { name });
  if (paper.saved > 0) return fill(t.saves, { name, n: paper.saved });
  if (best && best.kills === 3 && against === 0) return fill(t.triple, { name });
  if (paper.won > paper.lost) return fill(t.wins, { name, n: paper.won });
  if (paper.lost > paper.won) return fill(t.losses, { name, n: paper.lost });
  return fill(t.played, { name, n: paper.matches });
}

// Filled in when a person used fewer than three weapons.
const usualWeapons = ["ak47", "m4a1_silencer", "awp", "deagle"];

/** Three weapons in the order of their names, so that the place gives nothing away. */
function riddleOf(paper: Paper, name: string, t: PaperWords): PaperStory["riddle"] {
  const [best, ...others] = paper.weapons;
  if (!best) return null;
  const answer = weaponTitle(best.weapon);
  // One with as many kills would be a right answer too.
  const equal = others.filter(({ kills }) => kills === best.kills).map(({ weapon }) => weaponTitle(weapon));
  const wrong = [...others.map(({ weapon }) => weapon), ...usualWeapons].map(weaponTitle)
    .filter((title) => title !== answer && !equal.includes(title));
  const options = [answer, ...[...new Set(wrong)].slice(0, 2)].sort();
  return {
    title: t.riddle,
    question: fill(t.question, { name }),
    options: options.map((title, index) => `${"ABC"[index]}) ${title}`).join("   "),
    answer: fill(t.answer, { weapon: answer, n: best.kills }),
  };
}

export function paperStory(
  paper: Paper,
  language: AppLanguage,
  /** Makes a name safe for the picture's letters. */
  printable: (name: string | null, otherwise: string) => string = (name, otherwise) => name ?? otherwise,
): PaperStory {
  const t = paperWords[language];
  const name = printable(paper.name, "Nishon");
  const rating = paper.rating?.toFixed(2);
  const third = () => {
    if (paper.closest !== null) {
      return { title: t.rescue, text: fill(t.rescueText, { name, n: paper.closest }) };
    }
    return { title: t.numbers, text: fill(t.numbersText, { kills: paper.kills, deaths: paper.deaths }) };
  };
  return {
    title: t.title,
    issue: fill(t.issue, { name }),
    dates: weekDates(paper.from, paper.to, language),
    price: t.price,
    headline: headline({ ...paper, name }, t),
    picture: paper.best
      ? {
          title: [mapTitle(paper.best.map), fill(t.round, { n: paper.best.round })].filter(Boolean).join(", "),
          text: fill(t.moment, { moment: momentTitle(paper.best.type, language) }),
        }
      : { title: null, text: t.noMoment },
    columns: [
      {
        title: t.sport,
        text: [
          [fill(t.matches, { n: paper.matches }),
            ...(paper.won + paper.lost > 0 ? [fill(t.won, { n: paper.won })] : [])].join(", "),
          ...(rating ? [fill(t.rating, { n: language === "en" ? rating : rating.replace(".", ",") }).replace(" ", "\u00a0")] : []),
        ].join(". "),
      },
      {
        title: t.weather,
        text: paper.maps.slice(0, 2).map(({ map, won, lost }) => fill(
          won + lost === 0 ? t.fog : won > lost ? t.sun : won < lost ? t.rain : t.cloud,
          { map: mapTitle(map)?.slice(0, 14) ?? "CS2" },
        ).replace(": ", ":\u00a0")).join(", "),
      },
      third(),
    ],
    riddle: riddleOf(paper, name, t),
    footer: t.footer,
  };
}
