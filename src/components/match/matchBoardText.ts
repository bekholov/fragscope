import type { AppLanguage } from "../../miniapp/api";

const uz = {
  outcome: { win: "G‘alaba", loss: "Mag‘lubiyat", draw: "Durang" },
  yours: "Sizning jamoangiz",
  theirs: "Raqiblar",
  kills: "raqibni o‘ldirdingiz",
  deaths: "O‘zingiz {n} marta o‘ldingiz",
  damage: "zarar, har raundda o‘rtacha",
  damageHint: "ADR. Bitta raqibda 100 jon bor",
  useful: "raundda jamoaga foydangiz tegdi",
  usefulHint: "KAST {n}%: kill, yordam, tirik qolish yoki qasos",
  rating: "umumiy bahoyingiz",
  ratingHint: "Reyting. 1.00 o‘rtacha o‘yinchi",
  path: "Raundlar yo‘li",
  halves: "Birinchi yarmi {a}, ikkinchisi {b}",
  kill: "kill",
  died: "o‘ldingiz",
  won: "yutilgan raund",
  lost: "yutqazilgan raund",
  round: "{n}-raund",
  roundKills: "{n} kill",
};

export type MatchBoardText = typeof uz;

const ru: MatchBoardText = {
  outcome: { win: "Победа", loss: "Поражение", draw: "Ничья" },
  yours: "Ваша команда",
  theirs: "Соперники",
  kills: "врагов убито вами",
  deaths: "Ваши смерти: {n}",
  damage: "урона в среднем за раунд",
  damageHint: "ADR. У врага 100 HP",
  useful: "раундов с пользой для команды",
  usefulHint: "KAST {n}%: убийство, помощь, выживание или размен",
  rating: "ваша общая оценка",
  ratingHint: "Рейтинг. 1.00 у среднего игрока",
  path: "Ход раундов",
  halves: "Первая половина {a}, вторая {b}",
  kill: "убийство",
  died: "вы погибли",
  won: "раунд выигран",
  lost: "раунд проигран",
  round: "Раунд {n}",
  roundKills: "убийств: {n}",
};

const en: MatchBoardText = {
  outcome: { win: "Win", loss: "Loss", draw: "Draw" },
  yours: "Your team",
  theirs: "Opponents",
  kills: "enemies killed by you",
  deaths: "Your deaths: {n}",
  damage: "average damage per round",
  damageHint: "ADR. An enemy has 100 HP",
  useful: "rounds where you helped the team",
  usefulHint: "KAST {n}%: a kill, an assist, survival or a trade",
  rating: "your overall mark",
  ratingHint: "Rating. 1.00 is an average player",
  path: "Round by round",
  halves: "First half {a}, second half {b}",
  kill: "kill",
  died: "you died",
  won: "round won",
  lost: "round lost",
  round: "Round {n}",
  roundKills: "kills: {n}",
};

export const matchBoardText: Record<AppLanguage, MatchBoardText> = { uz, ru, en };
