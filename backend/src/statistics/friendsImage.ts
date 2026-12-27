import { fileURLToPath } from "node:url";
import { renderAsync } from "@resvg/resvg-js";
import { doppiRim, nishonMark, qalampir } from "../brand/brandArt.js";
import type { AppLanguage } from "../highlights/momentText.js";
import { badgeArt } from "../brand/badgeArt.js";
import { foodArt } from "../brand/foodArt.js";
import { achievementCards } from "./achievementCards.js";
import type { Achievements } from "./achievements.js";
import type { Friend, Player } from "./friends.js";
import { debtOf, savesText, type Saves } from "./savesText.js";
import { friendsText, levelText, metricLabels, metricText } from "./friendsText.js";

const font = (name: string) =>
  fileURLToPath(new URL(`../../assets/fonts/${name}`, import.meta.url));
const fontFiles = [
  font("onest-500.ttf"), font("onest-700.ttf"), font("sofia-sans-extra-condensed-800.ttf"),
];

const ink = "#0b0d13";
const yourColor = "#ffc53d";
const friendColor = "#2fcdb2";
const width = 1080;
const height = 1350;

const escapeXml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

const body = (x: number, y: number, size: number, fill: string, text: string, more = "") =>
  `<text x="${x}" y="${y}" font-family="Onest" font-size="${size}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
const display = (x: number, y: number, size: number, fill: string, text: string, more = "") =>
  `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${size}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
const middle = 'text-anchor="middle"';

/** Our fonts know Latin and Cyrillic; other signs would come out as boxes. */
export function printableName(name: string | null, otherwise: string): string {
  const known = (name ?? "").replace(/[^\u0020-\u007e\u00a0-\u017f\u0400-\u045f]/g, "")
    .replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(known)) return otherwise;
  return known.length > 16 ? `${known.slice(0, 15).trimEnd()}…` : known;
}

export function friendsImageSvg(friend: Friend, language: AppLanguage): string {
  const { comparison } = friend;
  const t = friendsText[language];
  const face = (x: number, name: string, color: string, { level, matches }: Player) =>
    `<circle cx="${x}" cy="222" r="88" fill="#181d2a" stroke="${color}" stroke-width="7"/>` +
    display(x, 255, 98, color, name[0].toUpperCase(), middle) +
    body(x, 366, name.length > 11 ? 29 : 36, "#eef1f7", name, `${middle} font-weight="700"`) +
    Array.from({ length: 5 }, (_, index) => qalampir(
      index < level ? color : "#343c50", ink, `translate(${x + (index - 2) * 40} 418) scale(.72)`,
    )).join("") +
    body(x, 474, 29, color, levelText(level, t), `${middle} font-weight="700"`) +
    body(x, 512, 26, "#aab3c5", t.friendsMatches.replace("{n}", String(matches)), middle);

  const top = 548;
  // Fewer rows stand further apart, so the picture stays full.
  const step = Math.floor(679 / Math.max(5, comparison.rows.length));
  const rows = comparison.rows.map(({ metric, you, friend: theirs, winner }, index) => {
    const line = top + index * step;
    const base = line + Math.round(step / 2) + 20;
    const pepper = (x: number, color: string) => qalampir(color, ink, `translate(${x} ${base - 13}) scale(.86)`);
    const value = (own: boolean) => {
      const wins = winner === (own ? "you" : "friend");
      const room = wins ? 46 : 0;
      return (wins ? pepper(own ? 78 : width - 82, own ? yourColor : friendColor) : "") + display(
        own ? 64 + room : width - 64 - room, base, 66, wins ? "#ffffff" : "#8a94a8",
        metricText(metric, own ? you : theirs), own ? "" : 'text-anchor="end"',
      );
    };
    return `<rect x="64" y="${line}" width="${width - 128}" height="2" fill="#262c3b"/>` +
      value(true) + body(width / 2, base - 6, 32, "#aab3c5", t[metricLabels[metric]], middle) + value(false);
  }).join("\n");
  const end = top + comparison.rows.length * step;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="${width}" height="${height}" fill="${ink}"/>
${doppiRim(width, 1.5)}
${face(220, printableName(comparison.you.name, t.friendsPlayer), yourColor, comparison.you)}
${face(width - 220, printableName(friend.name, t.friendsNoName), friendColor, comparison.friend)}
${display(width / 2 - 36, 320, 250, yourColor, String(comparison.you.score), 'text-anchor="end"')}
<circle cx="${width / 2}" cy="207" r="16" fill="#59627a"/><circle cx="${width / 2}" cy="298" r="16" fill="#59627a"/>
${display(width / 2 + 36, 320, 250, friendColor, String(comparison.friend.score))}
${rows}
<rect x="64" y="${end}" width="${width - 128}" height="2" fill="#262c3b"/>
${body(width - 64, end + 77, 34, "#eef1f7", "nishoncs.uz", 'text-anchor="end" font-weight="700"')}
${nishonMark(width - 320, end + 65, 62)}
</svg>`;
}

export function achievementsImageSvg(achievements: Achievements, language: AppLanguage): string {
  const t = friendsText[language];
  const cells = achievementCards(achievements, language).map(({ kind, count, times, label }, index) => {
    const x = 64 + 317 * (index % 3) + 158;
    const y = 372 + 322 * Math.floor(index / 3);
    return `<g transform="translate(${x} ${y}) scale(1)">${
      badgeArt(kind, count > 0, Math.max(1, achievements.bestClutch))
    }</g>` +
      display(x, y + 158, 58, count > 0 ? "#ffffff" : "#8a94a8", times, middle) +
      body(x, y + 192, 24, "#aab3c5", label, middle);
  }).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="${width}" height="${height}" fill="${ink}"/>
${doppiRim(width, 1.5)}
${display(64, 180, 100, "#eef1f7", printableName(achievements.name, t.achievementsTitle))}
${body(64, 228, 30, "#aab3c5", t.achievementsText.replace("{n}", String(achievements.matches)))}
${cells}
${body(width - 64, 1306, 34, "#eef1f7", "nishoncs.uz", 'text-anchor="end" font-weight="700"')}
${nishonMark(width - 320, 1294, 62)}
</svg>`;
}

const paper = "#efe6cf";
const paperInk = "#2a2418";
const paperDim = "#6a5d43";
const debtColors = { owesYou: "#b3261e", youOwe: "#2f4bd8", even: "#26704a" };

/** The debt book: who saved whom, one line for each teammate. */
export function savesImageSvg(saves: Saves, language: AppLanguage): string {
  const t = savesText[language];
  const lines = saves.people.map((person, index) => {
    const y = 440 + index * 152;
    const debt = debtOf(person, language, true);
    const name = printableName(person.name, t.mate);
    return `<rect y="${y}" width="${width}" height="2" fill="#c9d3d6"/>` +
      (debt.food ? `<g transform="translate(122 ${y + 34}) scale(.62)">${foodArt[debt.food]}</g>` : "") +
      body(262, y + 68, name.length > 11 ? 28 : 40, paperInk, name, 'font-weight="700"') +
      body(262, y + 116, 30, debtColors[debt.kind], debt.text, 'font-weight="700"') +
      display(775, y + 108, 88, paperInk, String(person.saved), middle) +
      display(960, y + 108, 88, paperDim, String(person.savedMe), middle);
  }).join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="${width}" height="${height}" fill="${paper}"/>
<rect width="${width}" height="58" fill="${ink}"/>
${doppiRim(width, 1.5)}
${display(150, 205, 118, paperInk, t.bookTitle)}
${body(150, 262, 30, paperDim, t.bookText)}
${saves.name ? body(150, 400, 26, paperDim, t.owner.replace("{name}", printableName(saves.name, "Nishon"))) : ""}
${body(775, 400, 23, paperDim, t.mySaved, middle)}
${body(960, 400, 23, paperDim, t.mySavedMe, middle)}
${lines}
<rect x="108" y="58" width="3" height="${height}" fill="#d9756b"/>
<rect y="1230" width="${width}" height="120" fill="${ink}"/>
${body(width - 64, 1306, 34, "#eef1f7", "nishoncs.uz", 'text-anchor="end" font-weight="700"')}
${nishonMark(width - 320, 1294, 62)}
</svg>`;
}

async function draw(svg: string): Promise<Buffer> {
  const image = await renderAsync(svg, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" },
  });
  return image.asPng();
}

export const renderFriendsImage = (friend: Friend, language: AppLanguage) =>
  draw(friendsImageSvg(friend, language));

export const renderAchievementsImage = (achievements: Achievements, language: AppLanguage) =>
  draw(achievementsImageSvg(achievements, language));

export const renderSavesImage = (saves: Saves, language: AppLanguage) =>
  draw(savesImageSvg(saves, language));
