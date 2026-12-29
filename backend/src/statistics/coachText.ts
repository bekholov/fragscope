// Words of Qoplon's advice, for the site, the mini app and the bot. The site
// imports this file, so nothing here may need Node.
import type { AppLanguage } from "../highlights/momentText.js";

export const drillKinds = ["together", "opening", "headshot", "damage", "useful"] as const;
export type DrillKind = (typeof drillKinds)[number];

/** Matches that have to reach the goal: one pepper of the do'ppi each. */
export const peppersPerDrill = 4;

export type Praise =
  | { kind: "safe"; map: string | null; before: number }
  | { kind: "entry"; rounds: number[] }
  | { kind: "damage"; value: number }
  | { kind: "headshot"; kills: number; headshots: number }
  | { kind: "useful"; value: number }
  | { kind: "round"; round: number; kills: number }
  | { kind: "alive"; rounds: number };

export type Fault = {
  kind: DrillKind;
  value: number;
  /** What a drill started now would ask for. */
  goal: number;
  /** Only for "together": deaths a teammate answered, out of all. */
  answered: number;
  deaths: number;
  /** The same number in the match before this one. */
  previous: { map: string | null; value: number } | null;
};

/** A lost round in which the player's death cost most. */
export type Mistake =
  | { kind: "first"; round: number }
  | { kind: "ahead"; round: number; mates: number; enemies: number };

export type Advice = { praise: Praise[]; fault: Fault | null; mistakes: Mistake[] };

export type Drill = {
  kind: DrillKind;
  goal: number;
  before: number | null;
  finished: boolean;
  /** Matches since the start, the first one first. */
  results: Array<{ matchId: string; map: string | null; value: number; met: boolean }>;
};

export type Coach = {
  /** By the match's id at its provider. */
  matches: Record<string, Advice>;
  drill: Drill | null;
  /** The goals of a drill started now; empty before the first match. */
  goals: Partial<Record<DrillKind, number>>;
};

export const peppersOf = (drill: Drill) =>
  drill.finished ? peppersPerDrill : Math.min(peppersPerDrill, drill.results.filter((result) => result.met).length);

type Words = {
  title: string;
  good: string;
  fix: string;
  noFault: string;
  map: string;
  thisMatch: string;
  before: string;
  goalLine: (kind: DrillKind, goal: number) => string;
  value: (kind: DrillKind, value: number) => string;
  names: Record<DrillKind, string>;
  tips: Record<DrillKind, string>;
  /** What the numbers under the drill are. */
  measures: Record<DrillKind, string>;
  drill: string;
  matchCount: string;
  start: string;
  starting: string;
  running: string;
  left: (left: number) => string;
  rule: string;
  waiting: string;
  doneTitle: string;
  done: (drill: Drill, after: number) => string;
  other: string;
  replaces: string;
  stop: string;
  failed: string;
  started: (name: string) => string;
  progress: (name: string, peppers: number) => string;
  praiseTitle: (praise: Praise) => string;
  praise: (praise: Praise) => string;
  fault: (fault: Fault) => string;
  /** Over a match played on a drill. */
  verdict: (won: boolean | null, met: boolean) => string;
  /** The side that lost the match, when one clearly did. */
  weakSide: (side: "ct" | "t", won: number, played: number) => string;
  mistakes: string;
  mistake: (mistake: Mistake) => { title: string; text: string };
};

const list = (values: number[], and: string) =>
  values.length < 2
    ? values.join("")
    : `${values.slice(0, -1).join(", ")} ${and} ${values[values.length - 1]}`;
const percent: DrillKind[] = ["together", "headshot", "useful"];
const plain = (kind: DrillKind, value: number) => percent.includes(kind) ? `${value}%` : String(value);
const ruForm = (value: number, one: string, few: string, many: string) => {
  const [ten, hundred] = [value % 10, value % 100];
  if (ten === 1 && hundred !== 11) return one;
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? few : many;
};

export const coachText: Record<AppLanguage, Words> = {
  uz: {
    title: "Qoplon maslahati",
    good: "Yaxshi chiqdi",
    fix: "Shuni to‘g‘rilaylik",
    noFault: "Bu matchda katta kamchilik ko‘rmadim. Shunday davom eting.",
    map: "Oldingi match",
    thisMatch: "Bu match",
    before: "Boshida",
    goalLine: (kind, goal) => ({
      together: `Maqsad: o‘limlaringizning kamida ${goal}% iga sheriklar javob qaytarsin`,
      opening: `Maqsad: matchda ko‘pi bilan ${goal} marta birinchi bo‘lib o‘ling`,
      headshot: `Maqsad: killaringizning kamida ${goal}% i boshga bo‘lsin`,
      damage: `Maqsad: har raundda o‘rtacha kamida ${goal} zarar yetkazing`,
      useful: `Maqsad: raundlarning kamida ${goal}% ida foyda keltiring`,
    })[kind],
    value: (kind, value) => kind === "opening" ? `${value} marta` : plain(kind, value),
    names: {
      together: "Sherik yonida", opening: "Birinchi bo‘lib yiqilma", headshot: "Boshga ol",
      damage: "Ko‘proq zarar", useful: "Har raundda foyda",
    },
    tips: {
      together: "Sherigingizga yaqinroq turing: sizni otgan raqibni u darrov oladi.",
      opening: "Raund boshida avval granata tashlang yoki sherikni kuting, keyin chiqing.",
      headshot: "Nishonni bosh balandligida ushlab yuring va kamroq o‘q bilan oting.",
      damage: "Granatalarni saqlab o‘lmang: har birini raund ichida ishlatib ulguring.",
      useful: "Kill chiqmasa ham assist qiling, sherikning o‘chini oling yoki tirik qoling.",
    },
    measures: {
      together: "Sheriklar javob qaytargan o‘limlar",
      opening: "Raundda birinchi bo‘lib o‘lgansiz",
      headshot: "Boshga otilgan killar",
      damage: "Har raunddagi o‘rtacha zarar (ADR)",
      useful: "Foydali raundlar (KAST)",
    },
    drill: "Mashq",
    matchCount: "4 ta qalampir, har yaxshi matchga bittadan",
    start: "Mashqni boshlash",
    starting: "Boshlanyapti",
    running: "Bu mashq boshlangan",
    left: (left) => left === 1 ? "Yana bitta qalampir qoldi" : `Yana ${left} ta qalampir qoldi`,
    rule: "Matchda maqsad bajarilsa, Qoplon do‘ppingizga bitta qalampir tikadi. Bajarilmasa, tikilgani joyida qoladi.",
    waiting: "Keyingi matchingizni kutaman.",
    doneTitle: "Do‘ppi tayyor!",
    done: (drill, after) => drill.before === null
      ? "4 ta matchda maqsadga yetdingiz."
      : `Mashqdan oldin: ${coachText.uz.value(drill.kind, drill.before)}. Mashq paytida o‘rtacha: ${coachText.uz.value(drill.kind, after)}.`,
    other: "Boshqa mashq tanlash",
    replaces: "Yangi mashq boshlansa, hozirgisi yopiladi.",
    stop: "Mashqni to‘xtatish",
    failed: "Saqlanmadi. Birozdan keyin qayta urinib ko‘ring.",
    started: (name) => `“${name}” mashqi boshlandi. Keyingi matchingizdan sanayman.`,
    progress: (name, peppers) => peppers >= peppersPerDrill
      ? `“${name}” mashqi tugadi, do‘ppi tayyor!`
      : `Mashq “${name}”: ${peppers}/${peppersPerDrill} qalampir`,
    praiseTitle: (praise) => ({
      safe: "Endi birinchi bo‘lib yiqilmayapsiz", entry: "Raundni siz ochyapsiz",
      damage: "Zarbangiz kuchli", headshot: "Aniq otyapsiz", useful: "Jamoaga foydangiz katta",
      round: "Zo‘r raundingiz bor", alive: "Oxirigacha kurashdingiz",
    })[praise.kind],
    praise: (praise) => {
      switch (praise.kind) {
        case "safe": return `Oldingi matchda${praise.map ? ` (${praise.map})` : ""} ${praise.before} raundda birinchi bo‘lib o‘lgan edingiz, bu safar bir marta ham.`;
        case "entry": return praise.rounds.length > 5
          ? `${praise.rounds.length} ta raundda birinchi killni siz qildingiz.`
          : `${list(praise.rounds, "va")}-raundda birinchi killni siz qildingiz.`;
        case "damage": return `Har raundda o‘rtacha ${praise.value} zarar yetkazdingiz.`;
        case "headshot": return `${praise.kills} ta killdan ${praise.headshots} tasi boshga.`;
        case "useful": return `Raundlarning ${praise.value}% ida jamoaga foyda keltirdingiz.`;
        case "round": return `${praise.round}-raundda ${praise.kills} ta kill qildingiz.`;
        case "alive": return `${praise.rounds} ta raundda tirik qoldingiz.`;
      }
    },
    verdict: (won, met) => met
      ? won === false ? "Match ketdi, mashq bajarildi" : won ? "Yutdingiz, mashq ham bajarildi" : "Mashq bajarildi"
      : won ? "Yutdingiz, mashq keyingisiga qoldi" : "Mashq bu safar chiqmadi",
    weakSide: (side, won, played) => `Yutqazish asosan ${side === "t" ? "hujumda" : "himoyada"}: ${played} raunddan ${won} tasi olindi.`,
    mistakes: "Qimmatga tushgan xatolar",
    mistake: (mistake) => mistake.kind === "ahead"
      ? {
        title: `Jamoa ${mistake.mates} ga ${mistake.enemies} ustun edi, siz yiqildingiz`,
        text: "Sheriklar javob qaytara olmadi va raund ketdi.",
      }
      : { title: "Raundda birinchi bo‘lib yiqildingiz", text: "Hech kim javob qaytarmadi va raund ketdi." },
    fault: ({ kind, value, answered, deaths }) => ({
      together: answered === 0
        ? `${deaths} marta o‘ldingiz, sheriklar sizni otgandan bir marta ham o‘ch olmadi.`
        : `${deaths} marta o‘ldingiz, sheriklar sizni otgandan atigi ${answered} marta o‘ch oldi.`,
      opening: `${value} ta raundda hammadan birinchi bo‘lib o‘ldingiz.`,
      headshot: `Killaringizning atigi ${value}% i boshga.`,
      damage: `Har raundda o‘rtacha ${value} zarar yetkazdingiz, bu kam.`,
      useful: `Raundlarning ${value}% ida foyda keltirdingiz, bu kam.`,
    })[kind],
  },
  ru: {
    title: "Совет Коплона",
    good: "Получилось хорошо",
    fix: "Давайте поправим",
    noFault: "В этом матче крупных ошибок не вижу. Продолжайте так же.",
    map: "Прошлый матч",
    thisMatch: "Этот матч",
    before: "В начале",
    goalLine: (kind, goal) => ({
      together: `Цель: союзники отвечают хотя бы на ${goal}% ваших смертей`,
      opening: `Цель: погибать первым не больше ${goal} ${ruForm(goal, "раза", "раз", "раз")} за матч`,
      headshot: `Цель: хотя бы ${goal}% убийств в голову`,
      damage: `Цель: в среднем не меньше ${goal} урона за раунд`,
      useful: `Цель: польза хотя бы в ${goal}% раундов`,
    })[kind],
    value: (kind, value) => kind === "opening"
      ? `${value} ${ruForm(value, "раз", "раза", "раз")}` : plain(kind, value),
    names: {
      together: "Рядом с союзником", opening: "Не падать первым", headshot: "Целиться в голову",
      damage: "Больше урона", useful: "Польза в каждом раунде",
    },
    tips: {
      together: "Держитесь ближе к союзнику: он сразу заберёт того, кто вас убил.",
      opening: "В начале раунда сначала бросьте гранату или дождитесь союзника, потом выходите.",
      headshot: "Держите прицел на уровне головы и стреляйте короче.",
      damage: "Не умирайте с гранатами: успевайте бросить каждую.",
      useful: "Если убийства нет, помогите союзнику, отомстите за него или останьтесь в живых.",
    },
    measures: {
      together: "Смерти, на которые ответили союзники",
      opening: "Раунды, где вы погибли первым",
      headshot: "Убийства в голову",
      damage: "Средний урон за раунд (ADR)",
      useful: "Полезные раунды (KAST)",
    },
    drill: "Тренировка",
    matchCount: "4 перчика, по одному за каждый удачный матч",
    start: "Начать тренировку",
    starting: "Начинаем",
    running: "Эта тренировка уже идёт",
    left: (left) => left === 1 ? "Остался один перчик" : `Осталось ${left} ${ruForm(left, "перчик", "перчика", "перчиков")}`,
    rule: "Цель в матче выполнена, и Коплон пришивает к тюбетейке перчик. Не выполнена: пришитые остаются.",
    waiting: "Жду ваш следующий матч.",
    doneTitle: "Тюбетейка готова!",
    done: (drill, after) => drill.before === null
      ? "Вы достигли цели в 4 матчах."
      : `До тренировки: ${coachText.ru.value(drill.kind, drill.before)}. Во время неё в среднем: ${coachText.ru.value(drill.kind, after)}.`,
    other: "Выбрать другую тренировку",
    replaces: "Новая тренировка закроет текущую.",
    stop: "Остановить тренировку",
    failed: "Не сохранилось. Попробуйте чуть позже.",
    started: (name) => `Тренировка «${name}» началась. Считаю со следующего матча.`,
    progress: (name, peppers) => peppers >= peppersPerDrill
      ? `Тренировка «${name}» закончена, тюбетейка готова!`
      : `Тренировка «${name}»: ${peppers}/${peppersPerDrill}`,
    praiseTitle: (praise) => ({
      safe: "Вы больше не падаете первым", entry: "Раунды открываете вы",
      damage: "Сильный урон", headshot: "Точная стрельба", useful: "Команде от вас много пользы",
      round: "Есть отличный раунд", alive: "Боролись до конца",
    })[praise.kind],
    praise: (praise) => {
      switch (praise.kind) {
        case "safe": return `В прошлом матче${praise.map ? ` (${praise.map})` : ""} вы погибли первым в ${praise.before} ${ruForm(praise.before, "раунде", "раундах", "раундах")}, в этот раз ни разу.`;
        case "entry": return praise.rounds.length > 5
          ? `Первое убийство за вами в ${praise.rounds.length} ${ruForm(praise.rounds.length, "раунде", "раундах", "раундах")}.`
          : `Первое убийство за вами в ${praise.rounds.length === 1 ? "раунде" : "раундах"} ${list(praise.rounds, "и")}.`;
        case "damage": return `В среднем ${praise.value} урона за раунд.`;
        case "headshot": return `Убийств: ${praise.kills}, из них в голову: ${praise.headshots}.`;
        case "useful": return `Вы принесли пользу команде в ${praise.value}% раундов.`;
        case "round": return `Раунд ${praise.round}: ${praise.kills} ${ruForm(praise.kills, "убийство", "убийства", "убийств")}.`;
        case "alive": return `Раундов, где вы остались в живых: ${praise.rounds}.`;
      }
    },
    verdict: (won, met) => met
      ? won === false ? "Матч ушёл, упражнение выполнено" : won ? "Победа, и упражнение выполнено" : "Упражнение выполнено"
      : won ? "Победа, упражнение в следующий раз" : "Упражнение в этот раз не вышло",
    weakSide: (side, won, played) => `Проиграли в основном ${side === "t" ? "в атаке" : "в защите"}: взяли ${won} из ${played} раундов.`,
    mistakes: "Дорогие ошибки",
    mistake: (mistake) => mistake.kind === "ahead"
      ? {
        title: `Вас убили, когда команда вела ${mistake.mates} на ${mistake.enemies}`,
        text: "Напарники не успели ответить, и раунд ушёл.",
      }
      : { title: "Вы погибли первым в раунде", text: "Никто не ответил, и раунд ушёл." },
    fault: ({ kind, value, answered, deaths }) => ({
      together: answered === 0
        ? `Смертей: ${deaths}, и ни разу союзники не ответили тому, кто вас убил.`
        : `Смертей: ${deaths}, а союзники ответили тому, кто вас убил, всего ${answered} ${ruForm(answered, "раз", "раза", "раз")}.`,
      opening: `В ${value} ${ruForm(value, "раунде", "раундах", "раундах")} вы погибли раньше всех.`,
      headshot: `В голову всего ${value}% убийств.`,
      damage: `В среднем ${value} урона за раунд, это мало.`,
      useful: `Польза только в ${value}% раундов, это мало.`,
    })[kind],
  },
  en: {
    title: "Qoplon's advice",
    good: "What went well",
    fix: "Let's fix this",
    noFault: "I see no big mistake in this match. Keep playing like this.",
    map: "Last match",
    thisMatch: "This match",
    before: "At the start",
    goalLine: (kind, goal) => ({
      together: `Goal: teammates answer at least ${goal}% of your deaths`,
      opening: `Goal: die first in at most ${goal} ${goal === 1 ? "round" : "rounds"} of a match`,
      headshot: `Goal: at least ${goal}% of kills to the head`,
      damage: `Goal: at least ${goal} damage a round on average`,
      useful: `Goal: help your team in at least ${goal}% of rounds`,
    })[kind],
    value: (kind, value) => kind === "opening" ? `${value} ${value === 1 ? "time" : "times"}` : plain(kind, value),
    names: {
      together: "Next to a teammate", opening: "Don't fall first", headshot: "Aim for the head",
      damage: "More damage", useful: "Useful every round",
    },
    tips: {
      together: "Stay closer to a teammate: they can take down whoever shot you.",
      opening: "Early in the round throw a grenade or wait for a teammate before you peek.",
      headshot: "Keep your crosshair at head height and fire shorter bursts.",
      damage: "Don't die with grenades in your pocket: use each one during the round.",
      useful: "No kill? Assist, avenge a teammate or stay alive.",
    },
    measures: {
      together: "Deaths your teammates answered",
      opening: "Rounds where you died first",
      headshot: "Kills to the head",
      damage: "Average damage a round (ADR)",
      useful: "Useful rounds (KAST)",
    },
    drill: "Drill",
    matchCount: "4 peppers, one for each good match",
    start: "Start the drill",
    starting: "Starting",
    running: "You are on this drill",
    left: (left) => `${left} ${left === 1 ? "pepper" : "peppers"} to go`,
    rule: "Reach the goal in a match and Qoplon sews a pepper on your do‘ppi. Miss it, and the sewn ones stay.",
    waiting: "Waiting for your next match.",
    doneTitle: "Your do‘ppi is ready!",
    done: (drill, after) => drill.before === null
      ? "You reached the goal in 4 matches."
      : `Before the drill: ${coachText.en.value(drill.kind, drill.before)}. During it, on average: ${coachText.en.value(drill.kind, after)}.`,
    other: "Choose another drill",
    replaces: "A new drill closes the current one.",
    stop: "Stop the drill",
    failed: "Not saved. Try again in a moment.",
    started: (name) => `The “${name}” drill has started. I count from your next match.`,
    progress: (name, peppers) => peppers >= peppersPerDrill
      ? `The “${name}” drill is done, your do‘ppi is ready!`
      : `Drill “${name}”: ${peppers}/${peppersPerDrill} peppers`,
    praiseTitle: (praise) => ({
      safe: "You no longer fall first", entry: "You open the rounds",
      damage: "You hit hard", headshot: "Sharp aim", useful: "Your team can count on you",
      round: "You had a great round", alive: "You fought to the end",
    })[praise.kind],
    praise: (praise) => {
      switch (praise.kind) {
        case "safe": return `Last match${praise.map ? ` (${praise.map})` : ""} you died first in ${praise.before} rounds, this time in none.`;
        case "entry": return praise.rounds.length > 5
          ? `You got the first kill in ${praise.rounds.length} rounds.`
          : `You got the first kill in ${praise.rounds.length === 1 ? "round" : "rounds"} ${list(praise.rounds, "and")}.`;
        case "damage": return `You dealt ${praise.value} damage a round on average.`;
        case "headshot": return `${praise.headshots} of ${praise.kills} kills to the head.`;
        case "useful": return `You helped your team in ${praise.value}% of rounds.`;
        case "round": return `${praise.kills} ${praise.kills === 1 ? "kill" : "kills"} in round ${praise.round}.`;
        case "alive": return `You survived ${praise.rounds} ${praise.rounds === 1 ? "round" : "rounds"}.`;
      }
    },
    verdict: (won, met) => met
      ? won === false ? "Match lost, drill done" : won ? "You won, and the drill is done" : "Drill done"
      : won ? "You won, the drill waits for the next one" : "The drill did not work out this time",
    weakSide: (side, won, played) => `It was lost mostly ${side === "t" ? "on attack" : "on defence"}: ${won} of ${played} rounds won.`,
    mistakes: "Costly mistakes",
    mistake: (mistake) => mistake.kind === "ahead"
      ? {
        title: `You fell while your team was ${mistake.mates} against ${mistake.enemies}`,
        text: "Nobody answered and the round was lost.",
      }
      : { title: "You were the first to fall", text: "Nobody answered and the round was lost." },
    fault: ({ kind, value, answered, deaths }) => ({
      together: answered === 0
        ? `You died ${deaths} times and your teammates never answered the shooter.`
        : `You died ${deaths} times, and teammates answered the shooter only ${answered === 1 ? "once" : `${answered} times`}.`,
      opening: `You were the first to die in ${value} rounds.`,
      headshot: `Only ${value}% of your kills were to the head.`,
      damage: `${value} damage a round on average, which is low.`,
      useful: `You helped your team in ${value}% of rounds, which is low.`,
    })[kind],
  },
};
