// Achievement badges as SVG text, for the site, the mini app and the pictures.
// The site imports this file, so nothing here may need Node.
import { qalampir } from "./brandArt.js";

export const achievementKinds = [
  "ace", "clutch", "quad", "knife", "zeus", "grenade", "fire", "noscope", "wallbang",
] as const;
export type AchievementKind = (typeof achievementKinds)[number];

const ground = "#141927";
const colors: Record<AchievementKind, string> = {
  ace: "#ff6b62", clutch: "#ffc53d", quad: "#ee6bff",
  knife: "#2fcdb2", zeus: "#4cc9ff", grenade: "#9bd84f",
  fire: "#ff9a3d", noscope: "#a676ff", wallbang: "#6f88ff",
};

const flower = (count: number, distance: number, scale: number, color: string) =>
  Array.from({ length: count }, (_, index) => qalampir(
    color, ground,
    `rotate(${index * 360 / count}) translate(0 ${-distance}) rotate(180) scale(${scale})`,
  )).join("");

const bricks = [
  [-54, -40, 48], [-2, -40, 56], [-54, -13, 26], [-24, -13, 50], [30, -13, 24],
  [-54, 14, 48], [-2, 14, 56],
];

// One pepper for each player who fell; a clutch is one pepper against the others.
const art: Record<AchievementKind, (color: string, thread: string, opponents: number) => string> = {
  ace: (color) => flower(5, 33, 0.98, color),
  quad: (color) => flower(4, 34, 1.08, color),
  clutch: (color, thread, opponents) =>
    qalampir(color, ground, "translate(0 2) scale(1.55)") +
    Array.from({ length: opponents }, (_, index) =>
      `<path d="M0-9L7 0L0 9L-7 0Z" fill="${thread}" transform="rotate(${(index - (opponents - 1) / 2) * 32 + 180}) translate(0 -49) scale(1.25)"/>`
    ).join(""),
  // An Uzbek pichoq with its upturned tip.
  knife: (color, thread) =>
    `<g transform="rotate(-38) translate(-4 0)"><path d="M-6-13H46C62-13 70-20 76-30C78-8 62 9 40 9H-6Z" fill="${color}"/><path d="M-62-11Q-68-2-60 9H-10V-11Z" fill="${thread}"/><path d="M2 2H42M-50-11V9M-36-11V9M-22-11V9" fill="none" stroke="${ground}" stroke-width="3.5"/></g>`,
  zeus: (color, thread) =>
    `<path d="M14-56L-32 8H-5L-14 56L33-11H5Z" fill="${color}" stroke="${color}" stroke-width="5" stroke-linejoin="round"/><path d="M-46-26L-32-20M-52-2L-38-2M46 26L32 20M52 2L38 2" fill="none" stroke="${thread}" stroke-width="5" stroke-linecap="round"/>`,
  // A pomegranate, which gave the grenade its name, with a pin.
  grenade: (color, thread) =>
    `<circle cy="13" r="37" fill="${color}"/><path d="M-15-20L-19-41L-7-33L0-45L7-33L19-41L15-20Z" fill="${color}"/><path d="M-13-20Q0-13 13-20" fill="none" stroke="${ground}" stroke-width="4"/><path d="M0-2L7 6L0 14L-7 6ZM-15 13L-8 21L-15 29L-22 21ZM15 13L22 21L15 29L8 21ZM0 25L7 33L0 41L-7 33Z" fill="${ground}"/><circle cx="36" cy="-34" r="11" fill="none" stroke="${thread}" stroke-width="5"/><path d="M15-31H25" stroke="${thread}" stroke-width="5"/>`,
  // The bottle's flame is a pepper.
  fire: (color, thread) =>
    `<g transform="rotate(14) translate(0 4)">${qalampir(color, ground, "translate(0 -26) scale(.98)")}<path d="M-9-6H9V8C9 14 22 17 22 28V48Q22 54 16 54H-16Q-22 54-22 48V28C-22 17-9 14-9 8Z" fill="${thread}"/><path d="M-22 31H22V44H-22Z" fill="${color}"/></g>`,
  noscope: (color) =>
    `<g fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"><circle r="33"/><path d="M0-54V-20M0 54V20M-54 0H-20M54 0H20"/></g><circle r="5" fill="${color}"/>`,
  wallbang: (color, thread) =>
    bricks.map(([x, y, width]) =>
      `<rect x="${x}" y="${y}" width="${width}" height="23" rx="3" fill="${color}"/>`
    ).join("") +
    `<path d="M4-26L12-10L30-12L19 2L28 18L10 14L0 30L-6 13L-24 14L-13 0L-22-15L-5-11Z" fill="${ground}"/><circle cx="3" cy="1" r="7" fill="${thread}"/>`,
};

/** A patch sewn like the top of a do'ppi, 208 wide around its middle; gray until it is earned. */
export function badgeArt(kind: AchievementKind, earned: boolean, opponents = 1): string {
  const color = earned ? colors[kind] : "#8f98aa";
  const thread = earned ? "#f4efe2" : "#d9dce3";
  const arches = Array.from({ length: 20 }, (_, index) =>
    `<g transform="rotate(${index * 18}) translate(0 -78) scale(.55)"><path d="M-18 20V5A18 18 0 0 1 18 5V20" stroke-width="3.6"/><path d="M0-3L5 7L0 18L-5 7Z" fill="${thread}" stroke="none"/></g>`
  ).join("");
  return `<g opacity="${earned ? 1 : 0.32}"><circle r="100" fill="${color}"/><circle r="92" fill="${ground}"/><circle r="96" fill="none" stroke="${ground}" stroke-width="2" stroke-dasharray="3 6"/><g fill="none" stroke="${thread}" stroke-width="2.5">${arches}<circle r="66"/></g>${art[kind](color, thread, opponents)}</g>`;
}
