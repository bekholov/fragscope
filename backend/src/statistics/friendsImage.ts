import { fileURLToPath } from "node:url";
import { renderAsync } from "@resvg/resvg-js";
import { doppiRim, nishonMark, qalampir } from "../brand/brandArt.js";
import type { AppLanguage } from "../highlights/momentText.js";
import type { ComparedMetric, Friend } from "./friends.js";

const words: Record<AppLanguage, Record<ComparedMetric, string> & {
  player: string; friend: string; together: (count: number) => string;
}> = {
  uz: {
    rating: "Reyting", adr: "ADR", kd: "K/D", kast: "KAST", headshots: "Headshot",
    openings: "Birinchi kill", clutches: "Yutilgan clutch",
    player: "O‘yinchi", friend: "Do‘sti", together: (count) => `Birga ${count} match`,
  },
  ru: {
    rating: "Рейтинг", adr: "ADR", kd: "K/D", kast: "KAST", headshots: "Хедшоты",
    openings: "Первое убийство", clutches: "Выиграно клатчей",
    player: "Игрок", friend: "Друг", together: (count) => `Матчей вместе: ${count}`,
  },
  en: {
    rating: "Rating", adr: "ADR", kd: "K/D", kast: "KAST", headshots: "Headshots",
    openings: "First kill", clutches: "Clutches won",
    player: "Player", friend: "Friend", together: (count) => `Matches together: ${count}`,
  },
};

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

/** Our fonts know Latin and Cyrillic; other signs would come out as boxes. */
export function printableName(name: string | null, otherwise: string): string {
  const known = (name ?? "").replace(/[^\u0020-\u007e\u00a0-\u017f\u0400-\u045f]/g, "")
    .replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(known)) return otherwise;
  return known.length > 16 ? `${known.slice(0, 15).trimEnd()}…` : known;
}

export function metricText(metric: ComparedMetric, value: number | null): string {
  if (value === null) return "—";
  if (metric === "rating" || metric === "kd") return value.toFixed(2);
  if (metric === "adr") return value.toFixed(1);
  return metric === "clutches" ? String(value) : `${value}%`;
}

export function friendsImageSvg(friend: Friend, language: AppLanguage): string {
  const { comparison } = friend;
  if (!comparison) throw new Error("not_enough_matches");
  const t = words[language];
  const body = (x: number, y: number, size: number, fill: string, text: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Onest" font-size="${size}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
  const display = (x: number, y: number, size: number, fill: string, text: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${size}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
  const middle = 'text-anchor="middle"';
  const face = (x: number, name: string, color: string) =>
    `<circle cx="${x}" cy="260" r="100" fill="#181d2a" stroke="${color}" stroke-width="7"/>` +
    display(x, 297, 110, color, name[0].toUpperCase(), middle) +
    body(x, 420, name.length > 11 ? 29 : 36, "#eef1f7", name, `${middle} font-weight="700"`);

  const top = 480;
  const step = 104;
  const rows = comparison.rows.map(({ metric, you, friend: theirs, winner }, index) => {
    const line = top + index * step;
    const base = line + 71;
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
      value(true) + body(width / 2, base - 6, 32, "#aab3c5", t[metric], middle) + value(false);
  }).join("\n");
  const end = top + comparison.rows.length * step;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="${width}" height="${height}" fill="${ink}"/>
${doppiRim(width, 1.5)}
${face(220, printableName(comparison.yourName, t.player), yourColor)}
${face(width - 220, printableName(friend.name, t.friend), friendColor)}
${display(width / 2 - 36, 345, 270, yourColor, String(comparison.you), 'text-anchor="end"')}
<circle cx="${width / 2}" cy="223" r="17" fill="#59627a"/><circle cx="${width / 2}" cy="321" r="17" fill="#59627a"/>
${display(width / 2 + 36, 345, 270, friendColor, String(comparison.friend))}
${rows}
<rect x="64" y="${end}" width="${width - 128}" height="2" fill="#262c3b"/>
${body(64, end + 77, 32, "#aab3c5", t.together(friend.matches))}
${body(width - 64, end + 77, 34, "#eef1f7", "nishoncs.uz", 'text-anchor="end" font-weight="700"')}
${nishonMark(width - 320, end + 65, 62)}
</svg>`;
}

export async function renderFriendsImage(friend: Friend, language: AppLanguage): Promise<Buffer> {
  const image = await renderAsync(friendsImageSvg(friend, language), {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" },
  });
  return image.asPng();
}
