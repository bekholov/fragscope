import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { renderAsync } from "@resvg/resvg-js";
import { doppiRim, nishonMark } from "../brand/brandArt.js";
import { mapTitle, momentColor, momentTitle, type AppLanguage } from "./momentText.js";

export type MatchReport = {
  mapName: string | null;
  rounds: number;
  /** Null when the demo does not tell every round's winner or side. */
  roundsWon: number | null;
  kills: number;
  deaths: number;
  headshots: number;
  damage: number | null;
  /** Percent; both are null when the demo does not tell enough. */
  kast: number | null;
  rating: number | null;
  /** Position among the match's players by kills, then by damage. */
  place: number;
  players: number;
  /** Enemy kills in each round, the first round first. */
  killsByRound: number[];
  best: { momentType: string; roundNumber: number; killCount: number } | null;
};

const words = {
  uz: {
    result: { win: "G‘alaba", loss: "Mag‘lubiyat", draw: "Durang" },
    kd: "Kill / o‘lim", rating: "Reyting", adr: "ADR", headshots: "Headshot", place: "Killar bo‘yicha o‘rin",
    strip: "Har raunddagi killar", round: (n: number) => `${n}-raund`,
  },
  ru: {
    result: { win: "Победа", loss: "Поражение", draw: "Ничья" },
    kd: "Убийства / смерти", rating: "Рейтинг", adr: "ADR", headshots: "В голову", place: "Место по убийствам",
    strip: "Убийства по раундам", round: (n: number) => `раунд ${n}`,
  },
  en: {
    result: { win: "Win", loss: "Loss", draw: "Draw" },
    kd: "Kills / deaths", rating: "Rating", adr: "ADR", headshots: "Headshots", place: "Place by kills",
    strip: "Kills in each round", round: (n: number) => `round ${n}`,
  },
};

const asset = (path: string) =>
  fileURLToPath(new URL(`../../assets/${path}`, import.meta.url));
const fontFiles = [
  asset("fonts/onest-500.ttf"),
  asset("fonts/onest-700.ttf"),
  asset("fonts/sofia-sans-extra-condensed-800.ttf"),
];

const width = 1280;
const height = 720;
const margin = 64;

function escapeXml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

export function averageDamage(report: MatchReport): string {
  return report.damage === null || report.rounds === 0
    ? "—"
    : String(Math.round(report.damage / report.rounds));
}

export function matchScore(report: MatchReport): string | null {
  return report.roundsWon === null
    ? null
    : `${report.roundsWon}:${report.rounds - report.roundsWon}`;
}

export function matchReportSvg(
  report: MatchReport,
  language: AppLanguage,
  face: string,
): string {
  const t = words[language];
  const body = (
    x: number, y: number, size: number, fill: string, text: string,
    more = "",
  ) => `<text x="${x}" y="${y}" font-family="Onest" font-size="${size}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
  const display = (
    x: number, y: number, size: number, fill: string, text: string,
    more = "",
  ) => `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${size}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;

  // Workshop maps can have long names.
  const map = (mapTitle(report.mapName) ?? "CS2").toUpperCase().slice(0, 24);
  const score = matchScore(report);
  const lost = report.rounds - (report.roundsWon ?? 0);
  const result = report.roundsWon === null
    ? null
    : report.roundsWon > lost ? "win" : report.roundsWon < lost ? "loss" : "draw";
  const resultColor = result === "win" ? "#65d69a" : "#9aa4b8";
  const right = width - margin;

  const share = report.kills > 0
    ? `${Math.round(report.headshots / report.kills * 100)}%`
    : "—";
  const stats = [
    { left: 0, value: `${report.kills} / ${report.deaths}`, label: t.kd },
    { left: 238, value: report.rating?.toFixed(2) ?? "—", label: t.rating },
    { left: 410, value: report.kast === null ? "—" : `${report.kast}%`, label: "KAST" },
    { left: 590, value: averageDamage(report), label: t.adr },
    { left: 730, value: share, label: t.headshots },
    { left: 920, value: `${report.place} / ${report.players}`, label: t.place },
  ];

  const count = Math.max(1, report.rounds);
  const step = (width - margin * 2) / count;
  const block = Math.min(step - 6, 40);
  const base = 662;
  const strip = Array.from({ length: count }, (_, index) => {
    const round = index + 1;
    const center = margin + step * index + step / 2;
    const isBest = report.best?.roundNumber === round;
    const fill = isBest && report.best
      ? momentColor(report.best.momentType, report.best.killCount)
      : "#5a6580";
    const kills = Math.min(5, report.killsByRound[index] ?? 0);
    return Array.from({ length: kills }, (_, kill) =>
      `<rect x="${center - block / 2}" y="${base - 16 - kill * 18}" width="${block}" height="13" rx="3" fill="${fill}"/>`
    ).join("") +
      `<rect x="${center - block / 2}" y="${base}" width="${block}" height="3" rx="1.5" fill="${isBest ? fill : "#262c3b"}"/>` +
      body(center, base + 27, 17, isBest ? "#eef1f7" : "#9aa4b8", String(round), 'text-anchor="middle"');
  }).join("");

  const best = report.best
    ? `${momentTitle(report.best.momentType, language)}, ${t.round(report.best.roundNumber)}`
    : null;

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<rect width="${width}" height="${height}" fill="#0b0d13"/>
<g opacity=".5">${doppiRim(width, 0.5)}</g>
${nishonMark(margin + 28, 72, 60)}
${body(margin + 68, 80, 26, "#eef1f7", "NISHON", 'font-weight="700"')}
${display(margin - 4, 262, Math.min(190, Math.floor(1900 / map.length)), "#eef1f7", map)}
${score ? display(right + 2, 262, 190, resultColor, score, 'text-anchor="end"') : ""}
<image x="${right - 76}" y="32" width="80" height="80" href="${face}"/>
${result ? body(right - 92, 80, 26, resultColor, t.result[result], 'text-anchor="end" font-weight="700"') : ""}
<rect x="${margin}" y="306" width="${width - margin * 2}" height="2" fill="#262c3b"/>
${stats.map(({ left, value, label }) =>
    display(margin + left, 400, 84, "#eef1f7", value) +
    body(margin + left, 436, 21, "#9aa4b8", label, 'font-weight="500"')
  ).join("\n")}
<rect x="${margin}" y="472" width="${width - margin * 2}" height="2" fill="#262c3b"/>
${body(margin, 522, 21, "#9aa4b8", t.strip, 'font-weight="500"')}
${best && report.best
    ? body(right, 522, 21, "#eef1f7", best, 'text-anchor="end" font-weight="700"')
    : ""}
${strip}
</svg>`;
}

// Qoplon shares the player's joy, or their loss.
function faceOf(report: MatchReport): "ready" | "failed" | "calm" {
  if (report.roundsWon === null || report.roundsWon * 2 === report.rounds) return "calm";
  return report.roundsWon * 2 > report.rounds ? "ready" : "failed";
}

export async function renderMatchReport(
  report: MatchReport,
  language: AppLanguage,
): Promise<Buffer> {
  const face = await readFile(asset(`bot/face-${faceOf(report)}.png`), "base64");
  const image = await renderAsync(matchReportSvg(report, language, `data:image/png;base64,${face}`), {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" },
  });
  return image.asPng();
}
