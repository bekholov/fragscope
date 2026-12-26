// The two characters: Qoplon speaks in Telegram, Nishoncha lives on the website.
import { qalampir } from "./brandArt.js";

const ink = "#14161f";
const thread = "#f6f0e2";

/** A do'ppi from the front; (x, y) is the middle of its rim's lower ends. */
function doppi(x: number, y: number, scale: number, angle: number): string {
  const arches = Array.from({ length: 9 }, (_, index) => {
    const turn = (index - 4) * 18 * Math.PI / 180;
    const left = 97 * Math.sin(turn);
    const down = 22 * (1 - (left / 100) ** 2) - 4;
    const slope = Math.atan(-44 * left / 10000) * 180 / Math.PI;
    return `<g transform="translate(${left.toFixed(1)} ${down.toFixed(1)}) rotate(${slope.toFixed(1)}) scale(${(Math.cos(turn) * 0.93).toFixed(2)} 1)" fill="none" stroke="${thread}"><path d="M-14 0V-14A14 14 0 0 1 14-14V0" stroke-width="2.6"/><path d="M-7 0V-12A7 7 0 0 1 7-12V0" stroke-width="1.8"/><path d="M0-14L2.8-7L0 0L-2.8-7Z" fill="${thread}" stroke="none"/></g>`;
  }).join("");
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale} ${scale * 0.85})"><path d="M-98-30C-100-78-72-112-30-121Q0-127 30-121C72-112 100-78 98-30Q0 12-98-30Z" fill="${ink}"/><path d="M0-124C-34-100-54-60-56-16Q0 6 56-16C54-60 34-100 0-124Z" fill="#fff" opacity=".06"/><path d="M0-124C-34-100-54-60-56-16M0-124C34-100 54-60 56-16" fill="none" stroke="${thread}" stroke-width="2" stroke-dasharray="5 4" opacity=".75"/>${
    qalampir(thread, ink, "translate(-1 -50) scale(1.45)")
  }${qalampir(thread, ink, "translate(-76 -48) rotate(-22) scale(.8)")}${
    qalampir(thread, ink, "translate(76 -48) rotate(22) scale(-.8 .8)")
  }<path d="M-101-36Q0 8 101-36L101 0Q0 44-101 0Z" fill="${ink}"/><path d="M-101-36Q0 8 101-36M-101 0Q0 44 101 0" fill="none" stroke="${thread}" stroke-width="3" stroke-linecap="round"/>${arches}</g>`;
}

const eye = (x: number, y: number, scale: number, color: string) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><ellipse rx="15" ry="18" fill="#fff"/><circle cy="1.5" r="11.5" fill="${color}"/><circle cy="1.5" r="6" fill="#0b0d13"/><circle cx="4.5" cy="-4" r="4.2" fill="#fff"/><circle cx="-4" cy="6" r="1.8" fill="#fff"/></g>`;

const smile = (y: number, width: number) =>
  `<path d="M${-width} ${y}Q0 ${y + 7} ${width} ${y}Q${width - 3} ${y + 22} 0 ${y + 23}Q${3 - width} ${y + 22} ${-width} ${y}Z" fill="#7c1f24"/><path d="M${3 - width} ${y + 1}Q0 ${y + 7} ${width - 3} ${y + 1}L${width - 6} ${y + 6}Q0 ${y + 12} ${6 - width} ${y + 6}Z" fill="#fff"/><path d="M-9 ${y + 20}Q0 ${y + 11} 9 ${y + 20}Q0 ${y + 25}-9 ${y + 20}Z" fill="#ff7d7d"/>`;

const playTile = (
  x: number, y: number, angle: number, scale = 1, color = "#4b69ff", sign = "#fff",
) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})"><rect x="-30" y="-24" width="60" height="48" rx="13" fill="${color}"/><path d="M-8-12L13 0L-8 12Z" fill="${sign}" stroke="${sign}" stroke-width="4" stroke-linejoin="round"/></g>`;

// Game gear over the national clothes. No weapons and no masks, on purpose.
const gearDark = "#232a3b";
const gearLight = "#3a445c";
const gearEdge = "#0f121b";

/** A headset; the band goes behind the head or hat, the rest in front of the face. */
function headset(x: number, y: number, top: number, mic: string, tip: [number, number]) {
  const band = `M${-x} ${y - 24}C${-x - 4} ${top} ${x + 4} ${top} ${x} ${y - 24}`;
  const cup = (side: number) =>
    `<g transform="translate(${side * x} ${y}) scale(${side} 1)"><rect x="-12" y="-33" width="16" height="66" rx="8" fill="${gearEdge}"/><rect y="-29" width="25" height="58" rx="12" fill="${gearDark}" stroke="${gearEdge}" stroke-width="3"/><rect x="9" y="-15" width="7" height="30" rx="3.5" fill="#4b69ff"/></g>`;
  return {
    band: `<path d="${band}" fill="none" stroke="${gearEdge}" stroke-width="18"/><path d="${band}" fill="none" stroke="${gearLight}" stroke-width="11"/>`,
    front: `<path d="${mic}" fill="none" stroke="${gearEdge}" stroke-width="8" stroke-linecap="round"/><path d="${mic}" fill="none" stroke="${gearLight}" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="${tip[0]}" cy="${tip[1]}" rx="12" ry="8" fill="${gearEdge}"/><circle cx="${tip[0] + 4}" cy="${tip[1]}" r="2.5" fill="#eb4b4b"/>${cup(-1)}${cup(1)}`,
  };
}

const pouch = (x: number, y: number, width: number, height: number) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="5" fill="${gearLight}" stroke="${gearEdge}" stroke-width="3"/><path d="M${x} ${y + height * 0.36}H${x + width}" stroke="${gearEdge}" stroke-width="3"/>`;

const vest = `<path d="M-92 124L-60 113L-46 172H46L60 113L92 124L100 182V240H-100V182Z" fill="${gearDark}" stroke="${gearEdge}" stroke-width="4" stroke-linejoin="round"/><path d="M-82 134L-66 129M82 134L66 129" stroke="${gearLight}" stroke-width="7" stroke-linecap="round"/><path d="M-90 184H90" stroke="${thread}" stroke-width="2.5" stroke-dasharray="5 6"/>${
  pouch(-88, 194, 44, 50)}${pouch(44, 194, 44, 50)}${qalampir(thread, gearDark, "translate(1 216) scale(.8)")}`;

// The bomb is never far in CS2: pliers for its wires, and a belt.
const pliers = `<g transform="translate(-152 -2) rotate(-34)"><path d="M-9 14C-20-6-16-20-5-30M9 14C20-6 16-20 5-30" fill="none" stroke="#eb4b4b" stroke-width="10" stroke-linecap="round"/><path d="M-8-30L-13-52L-1-62L1-34ZM8-30L13-52L1-62L-1-34Z" fill="#c9d1e0" stroke="${gearEdge}" stroke-width="2.5" stroke-linejoin="round"/><circle cy="-31" r="5.5" fill="${gearEdge}"/></g>`;
const belt = `<path d="M-84 103Q0 133 84 103L74 121Q0 148-74 121Z" fill="${gearDark}" stroke="${gearEdge}" stroke-width="3" stroke-linejoin="round"/>${
  pouch(-58, 110, 30, 27)}${pouch(28, 110, 30, 27)}<rect x="-13" y="115" width="26" height="22" rx="4" fill="#ffc53d" stroke="${gearEdge}" stroke-width="3"/>`;

const nishonchaHeadset = headset(108, 26, -186, "M-114 50C-108 88-72 100-42 94", [-36, 93]);
const qoplonHeadset = headset(112, 26, -174, "M-120 52C-120 88-94 106-62 104", [-56, 103]);

/** Drawn inside -202 -152 360 340. */
export function nishoncha(): string {
  return `<g stroke="${thread}" stroke-width="19" stroke-linecap="round" fill="none"><path d="M-36 128V166M36 128V166"/><path d="M-92 60Q-132 62-142 24"/><path d="M92 66Q120 86 112 106"/></g><path d="M-62 180Q-60 160-36 160Q-22 160-22 180ZM62 180Q60 160 36 160Q22 160 22 180Z" fill="#eb4b4b"/>${pliers}<circle cx="-143" cy="16" r="17" fill="${thread}"/><circle cy="42" r="104" fill="${thread}"/><circle cy="42" r="87" fill="#eb4b4b"/><circle cy="42" r="69" fill="#fffaf0"/><path d="M60-43A104 104 0 0 1-40 138A112 112 0 0 0 60-43Z" fill="#0b0d13" opacity=".1"/>${
    eye(-25, 40, 1.15, "#2a1a12")
  }${eye(25, 40, 1.15, "#2a1a12")}<ellipse cx="47" cy="64" rx="13" ry="8" fill="#ff6b6b" opacity=".32"/><ellipse cx="-47" cy="64" rx="13" ry="8" fill="#ff6b6b" opacity=".32"/>${
    smile(66, 16)
  }${belt}${playTile(116, 118, 10, 1, "#ffc53d", "#14161f")}<circle cx="92" cy="106" r="13" fill="${thread}"/>${doppi(0, -28, 0.98, -5)}${nishonchaHeadset.band}${nishonchaHeadset.front}`;
}

export type QoplonMood = "hello" | "ready" | "limit" | "failed" | "calm";

const fur = "#e3e7f0";
const furEdge = "#c9cfdd";
const spot = "#5d6477";

const spots = ([[-82, 40, 8], [82, 38, 8], [-74, 70, 7], [76, 70, 7]] as const).map(
  ([x, y, r]) => `<path d="M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r * 0.5} ${y + r * 0.85}" fill="none" stroke="${spot}" stroke-width="5" stroke-linecap="round"/>`,
).join("");

const line = (path: string, width = 6) =>
  `<path d="${path}" fill="none" stroke="${spot}" stroke-width="${width}" stroke-linecap="round"/>`;

const looks: Record<QoplonMood, { eyes: string; mouth: string }> = {
  hello: {
    eyes: eye(-38, 38, 1.25, "#3fae7a") + eye(38, 38, 1.25, "#3fae7a"),
    mouth: smile(86, 17),
  },
  ready: {
    // A wink.
    eyes: eye(-38, 38, 1.25, "#3fae7a") + line("M20 42Q38 24 56 42", 7),
    mouth: smile(86, 19),
  },
  limit: {
    eyes: `${eye(-38, 40, 1.2, "#3fae7a")}${eye(38, 40, 1.2, "#3fae7a")}<path d="M-59 40V16H-17V40ZM17 40V16H59V40Z" fill="${fur}"/>${line("M-57 40H-19M19 40H57", 5)}`,
    mouth: line("M-11 97H11", 5),
  },
  failed: {
    eyes: eye(-38, 42, 1.2, "#3fae7a") + eye(38, 42, 1.2, "#3fae7a") +
      line("M-62 18Q-44 14-26 4M62 18Q44 14 26 4", 7),
    mouth: `${line("M-13 102Q0 90 13 102", 5)}<path d="M78 2C88 16 92 22 92 29A13 13 0 0 1 66 29C66 22 70 16 78 2Z" fill="#6cc4ff"/><path d="M73 28A6 6 0 0 0 78 34" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  },
  calm: {
    eyes: eye(-38, 38, 1.25, "#3fae7a") + eye(38, 38, 1.25, "#3fae7a"),
    mouth: line("M-15 90Q-8 97 0 90Q8 97 15 90", 4),
  },
};

/** Drawn inside -145 -145 290 290. */
export function qoplonHead(mood: QoplonMood): string {
  const { eyes, mouth } = looks[mood];
  const ears = [-106, 106].map((x) =>
    `<circle cx="${x}" cy="-32" r="31" fill="${furEdge}"/><circle cx="${x}" cy="-32" r="17" fill="#f2b8b8"/>`
  ).join("");
  return `${qoplonHeadset.band}${ears}<path d="M-94-6L-84-44H84L94-6Z" fill="${fur}"/><path d="M-94-10C-116 40-104 72-116 78C-96 84-92 88-84 92C-62 118-36 126 0 126C36 126 62 118 84 92C92 88 96 84 116 78C104 72 116 40 94-10Z" fill="${fur}"/>${spots}${
    line("M-8 14V-6M8 14V-6M-22 10L-26-6M22 10L26-6", 5)
  }<path d="M0 62C-14 56-48 62-46 88C-44 110-20 118 0 118C20 118 44 110 46 88C48 62 14 56 0 62Z" fill="#fff"/>${eyes}${mouth}<path d="M-13 64Q0 57 13 64Q10 76 0 79Q-10 76-13 64Z" fill="#e8737f"/><path d="M0 78V88" stroke="${spot}" stroke-width="3"/><g fill="#8d95a8"><circle cx="-26" cy="84" r="2.5"/><circle cx="-32" cy="92" r="2.5"/><circle cx="26" cy="84" r="2.5"/><circle cx="32" cy="92" r="2.5"/></g><path d="M-48 84L-84 80M-46 94L-80 100M48 84L84 80M46 94L80 100" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>${doppi(0, -20, 0.94, 5)}${qoplonHeadset.front}`;
}

const stripes: Array<[number, number, string]> = [
  [10, 8, "#ffc53d"], [18, 4, "#eb4b4b"], [28, 10, "#17a589"], [38, 2, "#fff"],
];
const beqasam = (id: string) =>
  `<pattern id="${id}" width="44" height="400" patternUnits="userSpaceOnUse"><rect width="44" height="400" fill="#2c50d8"/>${
    stripes.map(([x, width, color]) => `<rect x="${x}" width="${width}" height="400" fill="${color}"/>`).join("")
  }</pattern>`;

const paw = (x: number, y: number, angle = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})"><circle r="25" fill="${fur}"/><g fill="#f2b8b8"><ellipse cy="6" rx="10" ry="8"/><circle cx="-12" cy="-7" r="4.500"/><circle cy="-12" r="4.500"/><circle cx="12" cy="-7" r="4.500"/></g></g>`;

const sleeve = (path: string) =>
  `<path d="${path}" fill="none" stroke="${ink}" stroke-width="52" stroke-linecap="round"/><path d="${path}" fill="none" stroke="#2c50d8" stroke-width="46" stroke-linecap="round"/><path d="${path}" fill="none" stroke="#ffc53d" stroke-width="16"/><path d="${path}" fill="none" stroke="#17a589" stroke-width="6"/>`;

const arms: Record<QoplonMood, string> = {
  hello: `${sleeve("M-128 196Q-176 160-170 96")}${paw(-170, 58, -12)}`,
  ready: `${playTile(158, 84, 8, 1.35)}${sleeve("M132 204Q172 188 164 150")}${paw(160, 122)}`,
  limit: `<g transform="translate(158 88)"><path d="M-26-46H26M-26 46H26" stroke="#ffc53d" stroke-width="10" stroke-linecap="round"/><path d="M-20-42C-20-14-6-10-5 0C-6 10-20 14-20 42H20C20 14 6 10 5 0C6-10 20-14 20-42Z" fill="#d7ecff" opacity=".9"/><path d="M-17 40C-14 24-6 18 0 12C6 18 14 24 17 40Z" fill="#ffc53d"/></g>${sleeve("M132 210Q172 200 164 172")}${paw(160, 146)}`,
  failed: "",
  calm: "",
};

// Moves by itself, also as a picture on a page.
const waving = `<style>.wave{transform-origin:-128px 196px;animation:wave 4s ease-in-out infinite}@keyframes wave{0%,40%,100%{transform:none}8%,24%{transform:rotate(-9deg)}16%,32%{transform:rotate(7deg)}}@media (prefers-reduced-motion:reduce){.wave{animation:none}}</style><g class="wave">${arms.hello}</g>`;

/** Drawn inside -215 -145 430 375, cut straight at the bottom. */
export function qoplon(mood: QoplonMood, withArm = true, wave = false): string {
  return `<defs>${beqasam("beqasam")}</defs><path d="M-40 100H40V160H-40Z" fill="#fff"/><path d="M-165 240C-165 150-105 122-42 106L0 168L0 240ZM165 240C165 150 105 122 42 106L0 168L0 240Z" fill="url(#beqasam)"/><path d="M-42 106L0 168L42 106M0 168V240" fill="none" stroke="${ink}" stroke-width="13" stroke-linejoin="round"/><path d="M-42 106L0 168L42 106M0 168V240" fill="none" stroke="${thread}" stroke-width="2.5" stroke-dasharray="5 6"/>${vest}${wave ? waving : withArm ? arms[mood] : ""}${qoplonHead(mood)}`;
}
