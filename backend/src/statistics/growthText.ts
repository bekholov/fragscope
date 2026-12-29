// Words of the growth page, for the site and the mini app. Both import this
// file, so nothing here may need Node.
import type { AppLanguage } from "../highlights/momentText.js";
import type { DrillKind } from "./coachText.js";

export const growthPeriods = [30, 90, 365] as const;
export type GrowthPeriod = (typeof growthPeriods)[number];

/** Fewer matches than these prove nothing. */
export const matchesForSkills = 3;
export const matchesForStyle = 10;
/** Both with a teammate and without them. */
export const matchesForMates = 5;

export type SkillId = "aim" | "attack" | "team" | "patience";
export type Skill = {
  id: SkillId;
  /** 0 to 100, where 50 is the average of the people played with. */
  score: number | null;
  value: number | null;
  usual: number | null;
};
export type StyleId = "opener" | "marksman" | "avenger" | "patient" | "wolf";
export type StyleShare = { id: StyleId; value: number; usual: number };
export type Style = {
  matches: number;
  /** Null until there are enough matches. */
  id: StyleId | "even" | null;
  items: StyleShare[];
};
export type PlanTask = {
  kind: DrillKind;
  value: number;
  goal: number;
  /** Where it goes worst, when one map stands out. */
  map: { name: string; value: number } | null;
  /** Matches of this week that show the number, and those that reached the goal. */
  played: number;
  met: number;
};
export type Plan = { from: string; to: string; tasks: PlanTask[] };
export type TrendPoint = {
  from: string;
  matches: number;
  rating: number | null;
  adr: number | null;
  kast: number | null;
};
export type Change = {
  id: "kd" | "wins" | "heads" | "duels" | "clutches" | "unanswered";
  value: number;
  before: number;
};
export type Mate = {
  steamId: string;
  name: string | null;
  /** Together; the two others are shares of won matches in percent. */
  matches: number;
  together: number;
  apart: number;
};
export type PeriodGrowth = {
  matches: number;
  rating: number | null;
  adr: number | null;
  kast: number | null;
  trend: TrendPoint[];
  changes: Change[];
  maps: Array<{ name: string; matches: number; wins: number; rating: number | null }>;
  weapons: Array<{ weapon: string; kills: number; heads: number }>;
  /** Deaths as the first of the team in a round, the second and so on. */
  falls: number[];
};
export type Growth = {
  total: number;
  /** Plus is on sale and this person is without it. */
  locked: boolean;
  skills: { matches: number; items: Skill[] } | null;
  style: Style;
  mates: Mate[];
  plan: Plan | null;
  periods: Record<GrowthPeriod, PeriodGrowth> | null;
};

/** The drill that fills each pepper. */
export const drillOfSkill: Record<SkillId, DrillKind> = {
  aim: "headshot", attack: "opening", team: "useful", patience: "together",
};

const ruForm = (value: number, one: string, few: string, many: string) => {
  const [ten, hundred] = [value % 10, value % 100];
  if (ten === 1 && hundred !== 11) return one;
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many;
};
const enMatches = (value: number) => `${value} ${value === 1 ? "match" : "matches"}`;
const ruMatches = (value: number) => `${value} ${ruForm(value, "матч", "матча", "матчей")}`;

type Words = {
  title: string;
  subtitle: string;
  loading: string;
  failed: string;
  retry: string;
  emptyTitle: string;
  empty: (left: number) => string;
  skillsTitle: string;
  skillsText: (matches: number) => string;
  skill: Record<SkillId, string>;
  skillValue: (id: SkillId, value: number) => string;
  skillUnknown: string;
  weakTitle: (name: string) => string;
  weakText: Record<SkillId, (value: number, usual: number) => string>;
  fullTitle: string;
  fullText: (name: string) => string;
  start: string;
  starting: string;
  running: string;
  replaces: string;
  startFailed: string;
  style: string;
  styleName: Record<StyleId | "even", string>;
  styleText: Record<StyleId | "even", string>;
  styleMeasure: Record<StyleId, string>;
  styleKey: (matches: number) => string;
  styleWait: (left: number) => string;
  plan: string;
  planDates: (from: string, to: string) => string;
  planAverage: string;
  planMap: (map: string, value: string) => string;
  planWait: string;
  planMet: (met: number, played: number) => string;
  planFine: string;
  planRule: string;
  trend: string;
  periods: Record<GrowthPeriod, string>;
  periodLabel: string;
  rating: string;
  adr: string;
  kast: string;
  since: (date: string, change: string) => string;
  trendWait: string;
  noMatches: string;
  matches: (matches: number) => string;
  changes: Record<GrowthPeriod, string>;
  change: Record<Change["id"], string>;
  was: (value: string) => string;
  same: string;
  better: string;
  worse: string;
  mates: string;
  matesText: string;
  withMate: string;
  withoutMate: string;
  mateMatches: (matches: number) => string;
  mate: (together: number, apart: number) => string;
  noName: string;
  maps: string;
  mapsText: string;
  map: (matches: number, wins: number) => string;
  mapBest: string;
  mapWorst: string;
  weapons: string;
  weaponsText: string;
  weapon: string;
  kills: string;
  heads: string;
  snipers: string;
  falls: string;
  fallsText: string;
  fallPlaces: string[];
  fallsTitle: (place: number) => string;
  fallsTotal: (part: number, total: number) => string;
  fallsTip: { early: string; late: string };
  lockedTitle: string;
  locked: string;
};

export const growthText: Record<AppLanguage, Words> = {
  uz: {
    title: "O‘sish",
    subtitle: "Nimada kuchlisiz, nima ustida ishlash kerak va natija qanday o‘zgaryapti.",
    loading: "Matchlaringiz sanalyapti",
    failed: "Ma’lumot kelmadi.",
    retry: "Qayta urinish",
    emptyTitle: "Avval bir necha match kerak",
    empty: (left) => `Yana ${left} ta match tahlil qilinsa, qalampirlaringiz shu yerda chiqadi. 10 raunddan qisqa match sanalmaydi.`,
    skillsTitle: "To‘rtta qalampiringiz",
    skillsText: (matches) => `Har qalampir bitta mahorat, oxirgi ${matches} matchdan. 50 degani siz bilan o‘ynaganlarning o‘rtachasi.`,
    skill: { aim: "Nishon", attack: "Hujum", team: "Jamoa", patience: "Chidam" },
    skillValue: (id, value) => ({
      aim: `Boshga otilgan killar: ${value}%`, attack: `Birinchi to‘qnashuvni yutish: ${value}%`,
      team: `Foydali raundlar (KAST): ${value}%`, patience: `Raund oxirigacha yashash: ${value}%`,
    })[id],
    skillUnknown: "Hali yetarli ma’lumot yo‘q",
    weakTitle: (name) => `${name} qalampirini to‘ldiramiz`,
    weakText: {
      aim: (value, usual) => `Killaringizning ${value}% i boshga, siz bilan o‘ynaganlarda ${usual}%. Snayper bilan qilingan killar sanalmagan.`,
      attack: (value, usual) => `Raundning birinchi to‘qnashuvini ${value}% hollarda yutasiz, siz bilan o‘ynaganlar ${usual}%.`,
      team: (value, usual) => `Raundlarning ${value}% ida jamoaga foydangiz tegadi, siz bilan o‘ynaganlarda ${usual}%.`,
      patience: (value, usual) => `Raundlarning ${value}% ida oxirigacha yashaysiz, siz bilan o‘ynaganlar ${usual}%.`,
    },
    fullTitle: "Hamma qalampiringiz yarmidan to‘la",
    fullText: (name) => `Siz bilan o‘ynaganlarning o‘rtachasidan hech qayerda past emassiz. Endi eng bo‘sh qalampir: ${name}.`,
    start: "Mashqni boshlash",
    starting: "Boshlanyapti",
    running: "Shu mashq hozir ketyapti. Natijasi Matchlar bo‘limida.",
    replaces: "Hozirgi mashqingiz yopilib, o‘rniga shu boshlanadi.",
    startFailed: "Saqlanmadi. Birozdan keyin qayta urinib ko‘ring.",
    style: "O‘yin uslubingiz",
    styleName: {
      opener: "Botir", marksman: "Mergan", avenger: "Qasoskor", patient: "Sabrli", wolf: "Yolg‘iz bo‘ri", even: "Serqirra",
    },
    styleText: {
      opener: "Raundni siz boshlaysiz: birinchi to‘qnashuvga boshqalardan ko‘p kirasiz.",
      marksman: "Snayper sizning qo‘lingizda gapiradi: killaringizda uning ulushi boshqalarnikidan katta.",
      avenger: "Sherigingizni otgan raqibni javobsiz qoldirmaysiz.",
      patient: "Shoshilmaysiz: raund oxirigacha boshqalardan ko‘p tirik qolasiz.",
      wolf: "Yolg‘iz qolganda ham taslim bo‘lmaysiz: clutchlarni boshqalardan ko‘p yutasiz.",
      even: "Bitta tomoningiz ajralib turmaydi: hamma ishni siz bilan o‘ynaganlar qatorida qilasiz.",
    },
    styleMeasure: {
      opener: "Birinchi to‘qnashuvga kirish", marksman: "Snayper bilan killar", avenger: "Sherik uchun javob killar",
      patient: "Raund oxirigacha yashash", wolf: "Yutilgan clutchli raundlar",
    },
    styleKey: (matches) => `Oxirgi ${matches} matchdan. Oq chiziq: siz bilan o‘ynaganlarning o‘rtachasi.`,
    styleWait: (left) => `Uslubingizni aytish uchun yana ${left} ta match kerak.`,
    plan: "Haftalik reja",
    planDates: (from, to) => `${from}dan ${to}gacha. Yangi reja dushanba kuni chiqadi.`,
    planAverage: "o‘rtacha",
    planMap: (map, value) => `Eng qiyini ${map}: ${value}.`,
    planWait: "Shu haftadagi birinchi matchni kutaman",
    planMet: (met, played) => `${played} matchdan ${met} tasida bajarildi`,
    planFine: "Oldingi matchlaringizda hamma maqsad bajarilgan. Bu hafta shunday davom eting.",
    planRule: "Reja o‘tgan matchlaringizdan tuziladi va har yangi matchda o‘zi sanaladi.",
    trend: "O‘sishingiz",
    periods: { 30: "30 kun", 90: "3 oy", 365: "Yil" },
    periodLabel: "Davr",
    rating: "Reyting",
    adr: "ADR",
    kast: "KAST",
    since: (date, change) => `${date}dan beri ${change}`,
    trendWait: "Grafik uchun kamida ikki xil haftada match kerak.",
    noMatches: "Bu davrda tahlil qilingan match yo‘q.",
    matches: (matches) => `${matches} match`,
    changes: { 30: "Oldingi 30 kunga nisbatan", 90: "Oldingi 3 oyga nisbatan", 365: "Oldingi yilga nisbatan" },
    change: {
      kd: "K/D", wins: "Yutilgan matchlar", heads: "Headshot", duels: "Birinchi to‘qnashuv",
      clutches: "Matchga clutch", unanswered: "Javobsiz o‘lim",
    },
    was: (value) => `${value} edi`,
    same: "o‘zgarmadi",
    better: "yaxshilandi",
    worse: "yomonlashdi",
    mates: "Kim bilan yutasiz",
    matesText: "Yutilgan matchlar ulushi. U bilan va usiz kamida 5 tadan match bo‘lsa chiqadi.",
    withMate: "u bilan",
    withoutMate: "usiz",
    mateMatches: (matches) => `${matches} match birga`,
    mate: (together, apart) => together === apart
      ? `Farqi yo‘q, ikkalasida ham ${together}%.` : `U bilan ${together}%, usiz ${apart}%.`,
    noName: "Ismsiz",
    maps: "Xaritalar",
    mapsText: "Chiziq yutilgan matchlar ulushi, o‘ngda reyting.",
    map: (matches, wins) => `${matches} match, ${wins} tasi yutilgan`,
    mapBest: "Eng kuchli xaritangiz",
    mapWorst: "Ko‘proq ishlash kerak",
    weapons: "Qurollar",
    weaponsText: "Eng ko‘p kill qilgan qurollaringiz.",
    weapon: "Qurol",
    kills: "Kill",
    heads: "Headshot",
    snipers: "Snayper uchun headshot sanalmaydi.",
    falls: "Nechanchi bo‘lib yiqilasiz",
    fallsText: "O‘lgan raundlaringizda jamoadan nechanchi bo‘lib ketgansiz.",
    fallPlaces: ["1-bo‘lib", "2-bo‘lib", "3-bo‘lib", "4-bo‘lib", "oxirgi"],
    fallsTitle: (place) => place === 5 ? "Ko‘pincha oxirgi bo‘lib yiqilasiz" : `Ko‘pincha ${place}-bo‘lib yiqilasiz`,
    fallsTotal: (part, total) => `${total} ta o‘limdan ${part} tasi.`,
    fallsTip: {
      early: "Jamoa erta kam qoladi. Raund boshida sherigingiz yonida turing va bir-biringizni qoplang.",
      late: "Jamoadan oldin ketmaysiz. Endi kechroq qolgan raundlarda sheriklar uchun javob olishga ulguring.",
    },
    lockedTitle: "Qolgani Nishon Plus’da",
    locked: "Haftalik reja, o‘sish grafigi, xaritalar va qurollar tahlili.",
  },
  ru: {
    title: "Рост",
    subtitle: "В чём вы сильны, над чем поработать и как меняется результат.",
    loading: "Считаем ваши матчи",
    failed: "Данные не пришли.",
    retry: "Повторить",
    emptyTitle: "Сначала нужно несколько матчей",
    empty: (left) => `Разберём ещё ${ruMatches(left)}, и здесь появятся ваши перчики. Матчи короче 10 раундов не считаются.`,
    skillsTitle: "Ваши четыре перчика",
    skillsText: (matches) => `Каждый перчик показывает один навык, данные за последние ${ruMatches(matches)}. 50 значит среднее среди тех, кто играл с вами.`,
    skill: { aim: "Прицел", attack: "Атака", team: "Команда", patience: "Выдержка" },
    skillValue: (id, value) => ({
      aim: `Убийства в голову: ${value}%`, attack: `Выигранные первые дуэли: ${value}%`,
      team: `Полезные раунды (KAST): ${value}%`, patience: `Дожили до конца раунда: ${value}%`,
    })[id],
    skillUnknown: "Пока мало данных",
    weakTitle: (name) => `Наполним перчик «${name}»`,
    weakText: {
      aim: (value, usual) => `В голову ${value}% ваших убийств, у игравших с вами ${usual}%. Снайперские убийства не считаются.`,
      attack: (value, usual) => `Первую дуэль раунда вы выигрываете в ${value}% случаев, игравшие с вами в ${usual}%.`,
      team: (value, usual) => `Вы полезны команде в ${value}% раундов, игравшие с вами в ${usual}%.`,
      patience: (value, usual) => `До конца раунда вы доживаете в ${value}% случаев, игравшие с вами в ${usual}%.`,
    },
    fullTitle: "Все перчики полны больше чем наполовину",
    fullText: (name) => `Вы нигде не ниже среднего среди тех, кто играл с вами. Самый пустой перчик сейчас: ${name}.`,
    start: "Начать упражнение",
    starting: "Начинаем",
    running: "Это упражнение уже идёт. Результат в разделе «Матчи».",
    replaces: "Текущее упражнение закроется, вместо него начнётся это.",
    startFailed: "Не сохранилось. Попробуйте чуть позже.",
    style: "Ваш стиль игры",
    styleName: {
      opener: "Батыр", marksman: "Мерген", avenger: "Мститель", patient: "Терпеливый", wolf: "Одинокий волк", even: "Универсал",
    },
    styleText: {
      opener: "Раунд начинаете вы: в первую дуэль вступаете чаще других.",
      marksman: "Мерген значит меткий стрелок: доля снайперских убийств у вас больше, чем у других.",
      avenger: "Вы не оставляете без ответа того, кто убил напарника.",
      patient: "Вы не спешите и доживаете до конца раунда чаще других.",
      wolf: "Даже в одиночку вы не сдаётесь: клатчей выигрываете больше других.",
      even: "Ни одна сторона не выделяется: вы делаете всё наравне с теми, кто играл с вами.",
    },
    styleMeasure: {
      opener: "Участие в первой дуэли", marksman: "Снайперские убийства", avenger: "Ответные убийства за напарника",
      patient: "Дожили до конца раунда", wolf: "Раунды с выигранным клатчем",
    },
    styleKey: (matches) => `За последние ${ruMatches(matches)}. Белая черта: среднее среди игравших с вами.`,
    styleWait: (left) => `Чтобы назвать ваш стиль, нужно ещё ${ruMatches(left)}.`,
    plan: "План на неделю",
    planDates: (from, to) => `С ${from} по ${to}. Новый план выходит в понедельник.`,
    planAverage: "в среднем",
    planMap: (map, value) => `Труднее всего на ${map}: ${value}.`,
    planWait: "Жду первый матч этой недели",
    planMet: (met, played) => `Выполнено в ${met} из ${played}`,
    planFine: "В прошлых матчах все цели выполнены. Продолжайте так же.",
    planRule: "План составлен по прошлым матчам и сам считается в каждом новом.",
    trend: "Ваш рост",
    periods: { 30: "30 дней", 90: "3 месяца", 365: "Год" },
    periodLabel: "Период",
    rating: "Рейтинг",
    adr: "ADR",
    kast: "KAST",
    since: (date, change) => `с ${date}: ${change}`,
    trendWait: "Для графика нужны матчи хотя бы в двух разных неделях.",
    noMatches: "За этот период нет разобранных матчей.",
    matches: (matches) => ruMatches(matches),
    changes: { 30: "По сравнению с прошлыми 30 днями", 90: "По сравнению с прошлыми 3 месяцами", 365: "По сравнению с прошлым годом" },
    change: {
      kd: "K/D", wins: "Выигранные матчи", heads: "Headshot", duels: "Первая дуэль",
      clutches: "Клатчей за матч", unanswered: "Смерти без ответа",
    },
    was: (value) => `было ${value}`,
    same: "без изменений",
    better: "лучше",
    worse: "хуже",
    mates: "С кем вы выигрываете",
    matesText: "Доля выигранных матчей. Нужно минимум по 5 матчей с напарником и без него.",
    withMate: "вместе",
    withoutMate: "без него",
    mateMatches: (matches) => `${ruMatches(matches)} вместе`,
    mate: (together, apart) => together === apart
      ? `Разницы нет, в обоих случаях ${together}%.` : `Вместе ${together}%, отдельно ${apart}%.`,
    noName: "Без имени",
    maps: "Карты",
    mapsText: "Полоса показывает долю побед, справа рейтинг.",
    map: (matches, wins) => `${ruMatches(matches)}, побед: ${wins}`,
    mapBest: "Ваша сильнейшая карта",
    mapWorst: "Стоит поработать",
    weapons: "Оружие",
    weaponsText: "Оружие, которым вы убили больше всего.",
    weapon: "Оружие",
    kills: "Убийства",
    heads: "Headshot",
    snipers: "Для снайперских винтовок headshot не считается.",
    falls: "Каким по счёту вы погибаете",
    fallsText: "Каким по счёту в команде вы выбываете в раундах, где погибли.",
    fallPlaces: ["1-м", "2-м", "3-м", "4-м", "последним"],
    fallsTitle: (place) => place === 5 ? "Чаще всего вы погибаете последним в команде" : `Чаще всего вы погибаете ${place}-м`,
    fallsTotal: (part, total) => `${part} из ${total} смертей.`,
    fallsTip: {
      early: "Команда рано остаётся в меньшинстве. В начале раунда держитесь рядом с напарником и прикрывайте друг друга.",
      late: "Вы не выбываете раньше команды. Теперь старайтесь успевать отвечать за напарников.",
    },
    lockedTitle: "Остальное в Nishon Plus",
    locked: "План на неделю, график роста, разбор карт и оружия.",
  },
  en: {
    title: "Growth",
    subtitle: "What you are good at, what to work on and how your results change.",
    loading: "Counting your matches",
    failed: "The numbers did not arrive.",
    retry: "Try again",
    emptyTitle: "A few matches first",
    empty: (left) => `After ${enMatches(left)} more your peppers will appear here. Matches shorter than 10 rounds do not count.`,
    skillsTitle: "Your four peppers",
    skillsText: (matches) => `Each pepper is one skill, from your last ${enMatches(matches)}. 50 is the average of the people you played with.`,
    skill: { aim: "Aim", attack: "Attack", team: "Team", patience: "Patience" },
    skillValue: (id, value) => ({
      aim: `Kills to the head: ${value}%`, attack: `First duels won: ${value}%`,
      team: `Useful rounds (KAST): ${value}%`, patience: `Rounds survived: ${value}%`,
    })[id],
    skillUnknown: "Not enough numbers yet",
    weakTitle: (name) => `Let’s fill the ${name} pepper`,
    weakText: {
      aim: (value, usual) => `${value}% of your kills are to the head, for the people you played with it is ${usual}%. Sniper kills are left out.`,
      attack: (value, usual) => `You win the first duel of a round ${value}% of the time, the people you played with ${usual}%.`,
      team: (value, usual) => `You help your team in ${value}% of rounds, the people you played with in ${usual}%.`,
      patience: (value, usual) => `You survive ${value}% of rounds, the people you played with ${usual}%.`,
    },
    fullTitle: "All your peppers are more than half full",
    fullText: (name) => `You are nowhere below the average of the people you played with. The emptiest pepper now: ${name}.`,
    start: "Start the drill",
    starting: "Starting",
    running: "This drill is running. See how it goes in Matches.",
    replaces: "Your current drill will close and this one will start.",
    startFailed: "Not saved. Try again a little later.",
    style: "Your play style",
    styleName: {
      opener: "Trailblazer", marksman: "Marksman", avenger: "Avenger", patient: "Survivor", wolf: "Lone wolf", even: "All-rounder",
    },
    styleText: {
      opener: "You start the round: you take the first duel more often than others.",
      marksman: "The sniper rifle is yours: it makes a bigger part of your kills than for others.",
      avenger: "Whoever kills your teammate does not get away with it.",
      patient: "You take your time and survive more rounds than others.",
      wolf: "You do not give up alone: you win more clutches than others.",
      even: "No single side stands out: you do everything on a par with the people you played with.",
    },
    styleMeasure: {
      opener: "Taking the first duel", marksman: "Kills with a sniper rifle", avenger: "Kills that avenge a teammate",
      patient: "Rounds survived", wolf: "Rounds with a clutch won",
    },
    styleKey: (matches) => `From your last ${enMatches(matches)}. White line: the average of the people you played with.`,
    styleWait: (left) => `${enMatches(left)} more are needed to name your style.`,
    plan: "Weekly plan",
    planDates: (from, to) => `${from} to ${to}. A new plan comes on Monday.`,
    planAverage: "on average",
    planMap: (map, value) => `Hardest on ${map}: ${value}.`,
    planWait: "Waiting for the first match this week",
    planMet: (met, played) => `Reached in ${met} of ${enMatches(played)}`,
    planFine: "You met every goal in your last matches. Keep it up this week.",
    planRule: "The plan is made from your past matches and counts itself in every new one.",
    trend: "Your growth",
    periods: { 30: "30 days", 90: "3 months", 365: "Year" },
    periodLabel: "Period",
    rating: "Rating",
    adr: "ADR",
    kast: "KAST",
    since: (date, change) => `${change} since ${date}`,
    trendWait: "The chart needs matches in at least two different weeks.",
    noMatches: "No analysed matches in this period.",
    matches: (matches) => enMatches(matches),
    changes: { 30: "Against the 30 days before", 90: "Against the 3 months before", 365: "Against the year before" },
    change: {
      kd: "K/D", wins: "Matches won", heads: "Headshots", duels: "First duel",
      clutches: "Clutches a match", unanswered: "Unanswered deaths",
    },
    was: (value) => `was ${value}`,
    same: "no change",
    better: "better",
    worse: "worse",
    mates: "Who you win with",
    matesText: "Share of matches won. Needs at least 5 matches with a teammate and 5 without.",
    withMate: "together",
    withoutMate: "without them",
    mateMatches: (matches) => `${enMatches(matches)} together`,
    mate: (together, apart) => together === apart
      ? `No difference, ${together}% both ways.` : `Together ${together}%, without them ${apart}%.`,
    noName: "No name",
    maps: "Maps",
    mapsText: "The bar is the share of wins, the rating is on the right.",
    map: (matches, wins) => `${enMatches(matches)}, ${wins} won`,
    mapBest: "Your strongest map",
    mapWorst: "Needs more work",
    weapons: "Weapons",
    weaponsText: "The weapons with most of your kills.",
    weapon: "Weapon",
    kills: "Kills",
    heads: "Headshots",
    snipers: "Headshots are not counted for sniper rifles.",
    falls: "When you go down",
    fallsText: "Which of your team you were to fall, in the rounds you died.",
    fallPlaces: ["1st", "2nd", "3rd", "4th", "last"],
    fallsTitle: (place) => place === 5 ? "You mostly fall last" : `You mostly fall ${["first", "second", "third", "fourth"][place - 1]}`,
    fallsTotal: (part, total) => `${part} of ${total} deaths.`,
    fallsTip: {
      early: "Your team is short of people early. Stay near a teammate at the start of the round and cover each other.",
      late: "You do not leave before your team. Now try to be in time to answer for your teammates.",
    },
    lockedTitle: "The rest is in Nishon Plus",
    locked: "Weekly plan, growth chart, map and weapon analysis.",
  },
};
