import type { AppLanguage } from "../../miniapp/api";

const uz = {
  outcome: { win: "G‘alaba", loss: "Mag‘lubiyat", draw: "Durang" },
  day: (games: number, wins: number) => `${games} ta o‘yin${wins ? `, ${wins} ta g‘alaba` : ""}`,
  rounds: (n: number) => `${n} raund`,
  killWord: (n: number): string => n === 1 ? "kill" : "kill",
  facts: { kills: "kill / o‘lim", damage: "ADR", kast: "KAST", rating: "reyting" },
  best: (n: number) => n === 1 ? "Eng zo‘r raundingiz" : `Eng zo‘r ${n} raundingiz`,
  all: "Hamma raundlar",
  half: ["1-yarim", "2-yarim", "Qo‘shimcha vaqt"],
  tap: "Raundni ko‘rish uchun katakni bosing.",
  round: (n: number) => `${n}-raund`,
  kills: (n: number) => `${n} ta kill`,
  headshot: "boshiga",
  headshots: (n: number) => `${n} ta boshiga`,
  died: "O‘ldingiz",
  survived: "Tirik qoldingiz",
  won: "Raund yutildi",
  lost: "Raund yutqazildi",
  key: { won: "yutildi", lost: "yutqazildi", kill: "kill", fire: "olov bilan kill", blast: "granata bilan kill" },
  create: "Klip yaratish",
  creating: "Yuborilmoqda...",
  retry: "Qayta urinish",
  watch: "Klipni ko‘rish",
  short: { create: "Klip qilish", creating: "Kuting...", retry: "Qayta", watch: "Ko‘rish" },
  failed: "Klip chiqmadi.",
  expired: "Bu matchning yozuvi eskirgan, yangi klip qilib bo‘lmaydi.",
  quiet: {
    wonAlive: "Kill qilmadingiz, lekin oxirigacha tirik qoldingiz va raundni yutdingiz.",
    wonDied: "Kill qilmadingiz, lekin jamoangiz raundni yutdi.",
    lostAlive: "Kill qilmadingiz va raund ketdi, lekin o‘zingiz tirik qoldingiz.",
    lostDied: "Bu raundda raqib ustun keldi: kill qilolmadingiz.",
    alive: "Kill qilmadingiz, lekin tirik qoldingiz.",
    died: "Bu raundda kill qilolmadingiz.",
  },
};

export type MatchText = typeof uz;

const ruPlural = (n: number, one: string, few: string, many: string) =>
  n % 10 === 1 && n % 100 !== 11
    ? one
    : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;

const ru: MatchText = {
  outcome: { win: "Победа", loss: "Поражение", draw: "Ничья" },
  day: (games, wins) =>
    `${games} ${ruPlural(games, "игра", "игры", "игр")}${wins ? `, ${wins} ${ruPlural(wins, "победа", "победы", "побед")}` : ""}`,
  rounds: (n) => `${n} ${ruPlural(n, "раунд", "раунда", "раундов")}`,
  killWord: (n) => ruPlural(n, "убийство", "убийства", "убийств"),
  facts: { kills: "убийства / смерти", damage: "ADR", kast: "KAST", rating: "рейтинг" },
  best: (n) => n === 1 ? "Ваш лучший раунд" : `Ваши лучшие раунды: ${n}`,
  all: "Все раунды",
  half: ["1-я половина", "2-я половина", "Дополнительное время"],
  tap: "Нажмите на клетку, чтобы посмотреть раунд.",
  round: (n) => `Раунд ${n}`,
  kills: (n) => `${n} ${ruPlural(n, "убийство", "убийства", "убийств")}`,
  headshot: "в голову",
  headshots: (n) => `${n} в голову`,
  died: "Вы погибли",
  survived: "Вы выжили",
  won: "Раунд выигран",
  lost: "Раунд проигран",
  key: { won: "выигран", lost: "проигран", kill: "убийство", fire: "убийство огнём", blast: "убийство гранатой" },
  create: "Создать клип",
  creating: "Отправляется...",
  retry: "Попробовать ещё раз",
  watch: "Смотреть клип",
  short: { create: "Сделать клип", creating: "Ждите...", retry: "Ещё раз", watch: "Смотреть" },
  failed: "Клип не получился.",
  expired: "Запись этого матча устарела, новый клип уже не сделать.",
  quiet: {
    wonAlive: "Без убийств, но вы дожили до конца, и раунд ваш.",
    wonDied: "Без убийств, но команда взяла раунд.",
    lostAlive: "Без убийств, и раунд проигран, но вы остались живы.",
    lostDied: "Соперники были сильнее: в этом раунде у вас нет убийств.",
    alive: "Без убийств, но вы остались живы.",
    died: "В этом раунде у вас нет убийств.",
  },
};

const en: MatchText = {
  outcome: { win: "Win", loss: "Loss", draw: "Draw" },
  day: (games, wins) =>
    `${games} ${games === 1 ? "game" : "games"}${wins ? `, ${wins} won` : ""}`,
  rounds: (n) => `${n} ${n === 1 ? "round" : "rounds"}`,
  killWord: (n) => n === 1 ? "kill" : "kills",
  facts: { kills: "kills / deaths", damage: "ADR", kast: "KAST", rating: "rating" },
  best: (n) => n === 1 ? "Your best round" : `Your ${n} best rounds`,
  all: "All rounds",
  half: ["1st half", "2nd half", "Overtime"],
  tap: "Tap a square to see the round.",
  round: (n) => `Round ${n}`,
  kills: (n) => `${n} ${n === 1 ? "kill" : "kills"}`,
  headshot: "headshot",
  headshots: (n) => `${n} ${n === 1 ? "headshot" : "headshots"}`,
  died: "You died",
  survived: "You survived",
  won: "Round won",
  lost: "Round lost",
  key: { won: "won", lost: "lost", kill: "kill", fire: "kill by fire", blast: "grenade kill" },
  create: "Create clip",
  creating: "Sending...",
  retry: "Try again",
  watch: "Watch the clip",
  short: { create: "Make a clip", creating: "Wait...", retry: "Try again", watch: "Watch" },
  failed: "The clip did not work out.",
  expired: "This match’s recording has expired, so no new clip can be made.",
  quiet: {
    wonAlive: "No kills, but you lived to the end and won the round.",
    wonDied: "No kills, but your team took the round.",
    lostAlive: "No kills and the round was lost, but you stayed alive.",
    lostDied: "The enemy was stronger this round: no kills for you.",
    alive: "No kills, but you stayed alive.",
    died: "No kills for you this round.",
  },
};

export const matchText: Record<AppLanguage, MatchText> = { uz, ru, en };
