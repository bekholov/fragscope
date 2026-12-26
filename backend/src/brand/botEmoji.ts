// Nishon's own emoji for the bot's messages and buttons. Each stands in for an
// ordinary emoji, which stays in the texts and shows where this one cannot.
import { qalampir } from "./brandArt.js";
import { qoplonHead } from "./mascots.js";

const ink = "#141927";
const white = "#fff";

const play = (color: string, transform = "") =>
  `<path transform="${transform}" d="M-13-19L18 0L-13 19Z" fill="${color}" stroke="${color}" stroke-width="8" stroke-linejoin="round"/>`;

/** Peppers around the middle; the rarer the moment, the more of them. */
const flower = (count: number, distance: number, scale: number, color: string, hole: string) =>
  Array.from({ length: count }, (_, index) => qalampir(
    color, hole,
    `rotate(${index * 360 / count}) translate(0 ${-distance}) rotate(180) scale(${scale})`,
  )).join("");

const bell = (ground: string) =>
  `<path d="M-34 24C-24 14-26 2-24-10C-22-28-12-36 0-36S22-28 24-10C26 2 24 14 34 24Z" fill="${white}" stroke="${white}" stroke-width="6" stroke-linejoin="round"/><path d="M-10 34A10 10 0 0 0 10 34Z" fill="${white}"/><circle cy="-40" r="6" fill="${white}"/><path d="M-22 12H22" stroke="${ground}" stroke-width="5"/>`;

const person = (x: number, ground: string) =>
  `<g transform="translate(${x} 0) scale(1.1)"><path d="M-25 42V32C-25 16-14 10 0 10S25 16 25 32V42Z" fill="${white}" stroke="${ground}" stroke-width="5"/><circle cy="-8" r="17" fill="${white}" stroke="${ground}" stroke-width="5"/><path d="M-17-13C-17-34-9-40 0-40S17-34 17-13Q0-6-17-13Z" fill="${ink}"/><path d="M0-34L5-25L0-16L-5-25Z" fill="${white}"/></g>`;

type Drawing = [emoji: string, ground: string, draw: (ground: string) => string];

const tiles: Drawing[] = [
  ["⚡", "#ffc53d", (ground) => qalampir(ink, ground, "translate(0 13) scale(1.75)")],
  ["🎬", "#5b7bff", (ground) =>
    `<path d="M-42-14H42V30Q42 40 32 40H-32Q-42 40-42 30Z" fill="${white}"/><g transform="rotate(-9 -42 -18)"><rect x="-42" y="-38" width="84" height="19" rx="5" fill="${ink}"/><path d="M-26-38H-12L-20-19H-34ZM4-38H18L10-19H-4Z" fill="${ground}"/></g>${play(ground, "translate(2 13) scale(.8)")}`],
  ["🏅", "#d957ee", (ground) =>
    `<path d="M-27-44H-6L6-12H-14ZM27-44H6L-6-12H14Z" fill="${ink}"/><circle cy="14" r="31" fill="${white}"/><circle cy="14" r="22" fill="${ground}"/><path transform="translate(0 14)" d="M0-15L4-4L15 0L4 4L0 15L-4 4L-15 0L-4-4Z" fill="${white}"/>`],
  ["👥", "#1fb39a", (ground) => person(-20, ground) + person(20, ground)],
  ["🎁", "#ff6b62", (ground) =>
    `<path d="M-36-2H36V34Q36 42 28 42H-28Q-36 42-36 34Z" fill="${white}"/><rect x="-43" y="-20" width="86" height="21" rx="6" fill="${white}"/><path d="M-7-20H7V42H-7Z" fill="${ink}"/><path d="M-43 1H43" stroke="${ground}" stroke-width="4"/>${
      qalampir(ink, ground, "translate(-15 -31) rotate(118) scale(.62)")
    }${qalampir(ink, ground, "translate(15 -31) rotate(-118) scale(-.62 .62)")}`],
  ["⚙️", "#56617e", (ground) =>
    `${Array.from({ length: 8 }, (_, index) =>
      `<rect x="-9" y="-46" width="18" height="24" rx="5" fill="${white}" transform="rotate(${index * 45})"/>`
    ).join("")}<circle r="33" fill="${white}"/><circle r="17" fill="${ground}"/><path d="M0-10L8 0L0 10L-8 0Z" fill="${white}"/>`],
  ["❓", "#3bb8ee", () =>
    `<path d="M-20-17C-20-34-10-42 2-42S25-34 25-19C25-2 3-3 3 14" fill="none" stroke="${ink}" stroke-width="15" stroke-linecap="round"/><path d="M3 24L14 35L3 46L-8 35Z" fill="${ink}"/>`],
  ["📱", "#a676ff", (ground) =>
    `<rect x="-27" y="-45" width="54" height="90" rx="12" fill="${white}"/><rect x="-19" y="-33" width="38" height="60" rx="4" fill="${ground}"/>${
      qalampir(white, ground, "translate(0 3) scale(.85)")
    }<path d="M-7 36H7" stroke="${ground}" stroke-width="5" stroke-linecap="round"/>`],
  ["🌐", "#8ccb42", (ground) =>
    `<circle r="42" fill="${ink}"/><g fill="none" stroke="${ground}" stroke-width="5"><ellipse rx="18" ry="42"/><path d="M-42 0H42M-36-21H36M-36 21H36"/></g>`],
  ["✅", "#2fbf70", () =>
    `<path d="M-34 2L-11 26L35-24" fill="none" stroke="${white}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`],
  ["⚠️", "#ff5a4f", () =>
    `<path d="M0-38V6" stroke="${white}" stroke-width="18" stroke-linecap="round"/><path d="M0 19L13 32L0 45L-13 32Z" fill="${white}"/>`],
  ["🔔", "#ff9a3d", bell],
  ["🔕", "#56617e", (ground) =>
    `${bell(ground)}<path d="M-38-38L38 38" stroke="${ground}" stroke-width="20"/><path d="M-38-38L38 38" stroke="${white}" stroke-width="8" stroke-linecap="round"/>`],
  ["📰", "#4a8de8", (ground) =>
    `<rect x="-40" y="-38" width="80" height="76" rx="9" fill="${white}"/><rect x="-28" y="-25" width="26" height="25" rx="4" fill="${ground}"/><path d="M8-20H28M8-5H28M-28 12H28M-28 26H14" stroke="${ground}" stroke-width="7"/>`],
  ["🗑", "#e0483f", (ground) =>
    `<path d="M-28-18H28L23 36Q22 43 15 43H-15Q-22 43-23 36Z" fill="${white}"/><path d="M-37-28H37M-12-38H12" stroke="${white}" stroke-width="10" stroke-linecap="round"/><path d="M-9-4L-7 29M9-4L7 29" stroke="${ground}" stroke-width="6" stroke-linecap="round"/>`],
  ["▶️", "#4b69ff", () => play(white, "scale(1.55)")],
  ["🖥", "#7a5cf0", (ground) =>
    `<rect x="-44" y="-36" width="88" height="58" rx="9" fill="${white}"/><path d="M0 22V38M-20 40H20" stroke="${white}" stroke-width="9" stroke-linecap="round"/>${play(ground, "translate(0 -7) scale(.8)")}`],
  ["🎥", "#ff6b62", (ground) =>
    `<rect x="-44" y="-26" width="60" height="54" rx="11" fill="${white}"/><path d="M22-6L44-22V24L22 8Z" fill="${white}" stroke="${white}" stroke-width="5" stroke-linejoin="round"/><circle cx="-14" cy="1" r="12" fill="${ground}"/>`],
  ["🎨", "#1fb39a", (ground) =>
    `<path d="M0-42C-26-42-44-24-44 0S-26 42-2 42C10 42 8 30 6 25C3 16 10 12 18 12H28C38 12 44 5 44-6C44-28 24-42 0-42Z" fill="${white}"/><g fill="${ground}"><circle cx="-24" cy="4" r="8"/><circle cx="-14" cy="-20" r="8"/><circle cx="12" cy="-24" r="8"/></g>`],
  ["📤", "#4b69ff", (ground) =>
    `<path d="M-42-2L42-38L22 40L-4 18Z" fill="${white}" stroke="${white}" stroke-width="5" stroke-linejoin="round"/><path d="M36-32L-6 16V38L8 26" fill="${white}" stroke="${ground}" stroke-width="6" stroke-linejoin="round"/>`],
  // Moment grades, the colours of GradeMark on the site.
  ["🔵", "#4b69ff", (ground) => qalampir(white, ground, "translate(0 13) scale(1.75)")],
  ["🟣", "#8847ff", (ground) => flower(2, 26, 1.05, white, ground)],
  ["🩷", "#d32ce6", (ground) => flower(4, 30, 0.98, white, ground)],
  ["🔴", "#eb4b4b", (ground) => flower(6, 34, 0.8, white, ground)],
  ["🟡", "#ffc53d", (ground) =>
    `<circle r="50" fill="none" stroke="${ink}" stroke-width="6"/>${flower(6, 26, 0.6, ink, ground)}`],
];

/** Drawn inside -50 -50 100 100; the key is the emoji each one replaces. */
export const botEmoji: ReadonlyMap<string, string> = new Map([
  ["🐆", `<g transform="scale(.33) translate(0 6)">${qoplonHead("calm")}</g>`] as const,
  ...tiles.map(([emoji, ground, draw]) => [
    emoji,
    `<rect x="-49" y="-49" width="98" height="98" rx="25" fill="${ground}"/><g transform="scale(.72)">${draw(ground)}</g>`,
  ] as const),
]);
