import { readFile } from "node:fs/promises";
import type { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { renderAsync } from "@resvg/resvg-js";
import type { KillTag } from "./demoEventModel.js";
import {
  mapTitle, momentColor, momentTitle, roundTitle, weaponTitle, type AppLanguage,
} from "./momentText.js";

/** What the clip says about its moment. Times are seconds from the recording's start. */
export type ClipStory = {
  playerName: string | null;
  momentType: string;
  killCount: number;
  weapon: string | null;
  mapName: string | null;
  roundNumber: number;
  kills: Array<{ at: number; weapon: string | null; headshot: boolean; tag: KillTag | null }>;
  /** When the player dies, if the recording shows it. */
  deathAt: number | null;
  language: AppLanguage;
};

export type ClipPlan = {
  /** Parts of the recording to keep, in order. */
  segments: Array<[from: number, to: number]>;
  /** The part around the last kill that plays slowly, in recording time. */
  slow: [from: number, to: number] | null;
  /** When each kill happens in the finished clip, and which were headshots. */
  kills: number[];
  headshots: boolean[];
  /** Length of the recording's part, before the closing card. */
  play: number;
  total: number;
};

export const clipFps = 60;
const canvasWidth = 1920;
const canvasHeight = 1080;
const beforeFirstKill = 3.2;
const beforeKill = 2.6;
const afterKill = 2.2;
// A shorter cut would look like a glitch.
const shortestCut = 1.5;
const closingCard = 1.7;
// The last kill plays at half speed, from just before the shot.
const slowSpeed = 0.5;
const slowBefore = 0.1;
const slowAfter = 0.5;

type Piece = { from: number; to: number; speed: number };

/** The segments, with the slow part on its own. */
function piecesOf({ segments, slow }: Pick<ClipPlan, "segments" | "slow">): Piece[] {
  return segments.flatMap(([from, to]) =>
    slow && slow[0] >= from && slow[1] <= to
      ? [
        { from, to: slow[0], speed: 1 },
        { from: slow[0], to: slow[1], speed: slowSpeed },
        { from: slow[1], to, speed: 1 },
        // A piece shorter than a frame would be empty.
      ].filter((piece) => piece.to - piece.from > 0.02)
      : [{ from, to, speed: 1 }]);
}

/**
 * Cuts out the waiting. In a clutch the waiting is the point, so only its start
 * and end are trimmed. The clip stops before the player's own death.
 */
export function planClip(
  story: Pick<ClipStory, "momentType" | "kills" | "deathAt">,
  duration: number,
): ClipPlan {
  const kills = story.kills
    .filter(({ at }) => at >= 0 && at < duration)
    .sort((left, right) => left.at - right.at);
  const times = kills.map((kill) => kill.at);
  let segments: ClipPlan["segments"] = [];
  if (times.length === 0 || story.momentType.startsWith("clutch_")) {
    segments = [[0, duration]];
  } else {
    times.forEach((at, index) => {
      const from = Math.max(0, at - (index === 0 ? beforeFirstKill : beforeKill));
      const to = Math.min(duration, at + afterKill);
      const previous = segments.at(-1);
      if (previous && from - previous[1] < shortestCut) previous[1] = to;
      else segments.push([from, to]);
    });
  }
  const last = segments[segments.length - 1];
  const lastKill = times.at(-1) ?? 0;
  if (story.deathAt !== null && story.deathAt > lastKill && story.deathAt < last[1]) {
    // A traded kill still has to be seen.
    last[1] = Math.min(last[1], Math.max(lastKill + 0.5, story.deathAt - 0.1));
  }
  const slow: ClipPlan["slow"] = times.length === 0 ? null : [
    Math.max(last[0], lastKill - slowBefore),
    Math.min(last[1], lastKill + slowAfter),
  ];
  const pieces = piecesOf({ segments, slow });
  const inClip = (at: number) => {
    let passed = 0;
    for (const { from, to, speed } of pieces) {
      if (at <= to) return passed + Math.max(0, at - from) / speed;
      passed += (to - from) / speed;
    }
    return passed;
  };
  const play = inClip(Infinity);
  return {
    segments,
    slow,
    kills: times.map(inClip),
    headshots: kills.map((kill) => kill.headshot),
    play,
    total: play + closingCard,
  };
}

const words = {
  uz: {
    headshot: "HEADSHOT", closing: "Klip CS2 matchidan o‘zi tayyorlandi",
    tags: {
      noscope: "NOSCOPE", blind_kill: "KO‘R HOLATDA",
      wallbang: "DEVOR ORQALI", smoke_kill: "TUTUN ORQALI",
    },
  },
  ru: {
    headshot: "В ГОЛОВУ", closing: "Клип сделан из матча CS2 автоматически",
    tags: {
      noscope: "НОУСКОУП", blind_kill: "ВСЛЕПУЮ",
      wallbang: "ПРОСТРЕЛ", smoke_kill: "ЧЕРЕЗ СМОК",
    },
  },
  en: {
    headshot: "HEADSHOT", closing: "Made automatically from a CS2 match",
    tags: {
      noscope: "NOSCOPE", blind_kill: "BLINDED",
      wallbang: "WALLBANG", smoke_kill: "THROUGH SMOKE",
    },
  },
} satisfies Record<AppLanguage, {
  headshot: string; closing: string; tags: Record<KillTag, string>;
}>;

const asset = (path: string) =>
  fileURLToPath(new URL(`../../assets/${path}`, import.meta.url));
const fontFiles = [
  asset("fonts/onest-500.ttf"),
  asset("fonts/onest-700.ttf"),
  asset("fonts/sofia-sans-extra-condensed-800.ttf"),
];

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 4;
const round = (value: number) => Math.round(value * 1000) / 1000;

function escapeXml(value: string): string {
  return value
    // Player names may hold characters that XML does not allow.
    .replace(/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

type Pictures = { logo: string; name: string | null };

/** Player names can be in any script; ours are only Latin and Cyrillic. */
const ownScript = /^[\u0020-\u017F\u0400-\u045F\u2010-\u2026]*$/;

function nameText(name: string, x: number, y: number, room: number): string {
  const text = [...name].slice(0, 32).join("");
  // Our headline letters are narrow; those of other scripts are square.
  const own = ownScript.test(text);
  const letters = [...text].reduce(
    (sum, letter) => sum + (own ? 0.42 : ownScript.test(letter) ? 0.65 : 1),
    0,
  );
  const size = Math.min(124, Math.floor(room / Math.max(1, letters)));
  return `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${size}" fill="#fff">${escapeXml(text)}</text>`;
}

function storyFacts(story: ClipStory): [moment: string, place: string] {
  const title = momentTitle(story.momentType, story.language);
  const weapon = weaponTitle(story.weapon);
  return [
    weapon && !title.includes(weapon) ? `${title}, ${weapon}` : title,
    [mapTitle(story.mapName), roundTitle(story.roundNumber, story.language)]
      .filter(Boolean).join(", "),
  ];
}

function killLabel(kill: ClipStory["kills"][number], language: AppLanguage): string {
  const t = words[language];
  if (kill.tag) return t.tags[kill.tag];
  return kill.headshot ? t.headshot : weaponTitle(kill.weapon);
}

/** The picture over the game at one moment of the clip, clear of the game's own panel. */
export function overlaySvg(
  story: ClipStory,
  plan: ClipPlan,
  time: number,
  size: { width: number; height: number },
  pictures: Pictures,
): string {
  const t = words[story.language];
  const color = momentColor(story.momentType, story.killCount);
  const outline = 'stroke="#0b0d13" stroke-opacity=".6" paint-order="stroke" stroke-linejoin="round"';
  const body = (x: number, y: number, px: number, fill: string, text: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Onest" font-size="${px}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
  const display = (x: number, y: number, px: number, text: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${px}" fill="#fff" ${more}>${escapeXml(text)}</text>`;
  const right = 1896;
  const closing = ease((time - plan.play - 0.2) / 0.45);
  const parts: string[] = [];

  if (closing < 1) {
    parts.push(`<g opacity="${round(0.9 * (1 - closing))}"><clipPath id="mark"><circle cx="1716" cy="37" r="15"/></clipPath><image x="1700" y="21" width="32" height="32" clip-path="url(#mark)" href="${pictures.logo}"/>${body(right, 44, 21, "#fff", "FRAGSCOPE", `text-anchor="end" font-weight="700" ${outline} stroke-width="4"`)}</g>`);
  }

  const cardIn = ease((time - 0.15) / 0.55);
  const cardOut = ease((time - 2.6) / 0.4);
  if (cardOut < 1 && closing === 0) {
    const facts = storyFacts(story).join(". ");
    const bar = round(150 * cardIn);
    const name = pictures.name
      ? `<image x="0" y="500" width="1920" height="200" href="${pictures.name}"/>`
      : nameText(story.playerName ?? "FRAGSCOPE", 88, 650, 1100);
    parts.push(`<g opacity="${round(1 - cardOut)}"><g opacity="${round(cardIn)}"><rect y="420" width="1100" height="440" fill="url(#shade)" mask="url(#soft)"/></g><rect x="56" y="${715 - bar}" width="8" height="${bar}" rx="4" fill="${color}"/><clipPath id="reveal"><rect x="80" y="500" width="${round(1200 * cardIn)}" height="240"/></clipPath><g clip-path="url(#reveal)" transform="translate(${round(-30 * (1 - cardIn) - 24 * cardOut)} 0)">${name}${body(90, 708, 30, "#d5dcff", facts, 'font-weight="700"')}</g></g>`);
  }

  const kills = [...story.kills].sort((left, other) => left.at - other.at);
  const count = plan.kills.length;
  const counter = count > 0 ? ease((time - plan.kills[0] + 0.6) / 0.4) * (1 - closing) : 0;
  if (counter > 0) {
    const gap = 10;
    const block = 92;
    plan.kills.forEach((at, index) => {
      const since = time - at;
      const hit = since >= 0;
      const pop = hit && since < 1 ? round(Math.exp(-since * 6) * (1 - since)) : 0;
      const shape = `x="${round(right - (count - index) * (block + gap) + gap - pop * 6)}" y="${round(352 - pop * 7)}" width="${round(block + pop * 12)}" height="${round(14 + pop * 14)}" rx="4"`;
      parts.push(`<g opacity="${round(counter)}"><rect ${shape} fill="${hit ? color : "#0b0d13"}" fill-opacity="${hit ? 1 : 0.6}" stroke="${hit ? color : "#fff"}" stroke-opacity="${hit ? 1 : 0.45}" stroke-width="2"/>${pop > 0 ? `<rect ${shape} fill="#fff" opacity="${pop}"/>` : ""}</g>`);
      const next = plan.kills[index + 1];
      if (!hit || since >= 1.9 || (next !== undefined && time >= next)) return;
      const label = killLabel(kills[index], story.language);
      const arrive = ease(since / 0.2);
      const leave = 1 - ease((since - 1.5) / 0.35);
      parts.push(`<g opacity="${round(arrive * leave * (1 - closing))}" transform="translate(${round(right + 40 * (1 - arrive))} 334)">${display(0, 0, 76, label, `text-anchor="end" ${outline} stroke-width="7"`)}</g>`);
    });
  }

  if (closing > 0) {
    parts.push(`<rect width="1920" height="1080" fill="#0b0d13" opacity="${round(0.88 * closing)}"/><g opacity="${round(closing)}" transform="translate(0 ${round(24 * (1 - closing))})"><clipPath id="end"><circle cx="960" cy="402" r="75"/></clipPath><image x="879" y="321" width="162" height="162" clip-path="url(#end)" href="${pictures.logo}"/>${display(960, 654, 180, "FRAGSCOPE", 'text-anchor="middle"')}${body(960, 722, 34, "#9aa4b8", t.closing, 'text-anchor="middle"')}</g>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${canvasWidth} ${canvasHeight}"><defs><linearGradient id="shade"><stop offset="0" stop-color="#0b0d13" stop-opacity=".8"/><stop offset="1" stop-color="#0b0d13" stop-opacity="0"/></linearGradient><linearGradient id="fall" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="soft"><rect y="420" width="1100" height="440" fill="url(#fall)"/></mask></defs>${parts.join("")}</svg>`;
}

// The game keeps its own pixels in the vertical clip: a square from the middle
// of the recording, which holds the crosshair and most of the game's panel.
const verticalWidth = 1080;
const verticalHeight = 1920;
const gameTop = 390;
const mapBox = { x: 40, y: 100, size: 260 };

/** The same story for a phone. The lowest quarter is left to the app's own buttons. */
export function verticalOverlaySvg(
  story: ClipStory,
  plan: ClipPlan,
  time: number,
  size: { width: number; height: number },
  pictures: Pictures,
): string {
  const color = momentColor(story.momentType, story.killCount);
  const body = (x: number, y: number, px: number, fill: string, text: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Onest" font-size="${px}" fill="${fill}" ${more}>${escapeXml(text)}</text>`;
  const display = (x: number, y: number, px: number, text: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${px}" fill="#fff" ${more}>${escapeXml(text)}</text>`;
  const closing = ease((time - plan.play - 0.2) / 0.45);
  const parts: string[] = [];

  if (closing < 1) {
    const shown = ease((time - 0.1) / 0.5);
    const [moment, place] = storyFacts(story);
    const name = pictures.name
      ? `<image x="0" y="62" width="1080" height="200" href="${pictures.name}"/>`
      : nameText(story.playerName ?? "FRAGSCOPE", 360, 212, 690);
    parts.push(`<rect x="${mapBox.x}" y="${mapBox.y}" width="${mapBox.size}" height="${mapBox.size}" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/><g opacity="${round(shown)}" transform="translate(${round(-30 * (1 - shown))} 0)"><rect x="330" y="104" width="8" height="${round(252 * shown)}" rx="4" fill="${color}"/>${name}${body(362, 264, 34, "#fff", moment, 'font-weight="700"')}${body(362, 306, 30, "#c3cbe0", place)}<clipPath id="mark"><circle cx="376" cy="342" r="13"/></clipPath><image x="362" y="328" width="28" height="28" clip-path="url(#mark)" href="${pictures.logo}"/>${body(400, 351, 24, "#c3cbe0", "FRAGSCOPE", 'font-weight="700"')}</g>`);

    const kills = [...story.kills].sort((left, other) => left.at - other.at);
    const count = plan.kills.length;
    const gap = 20;
    const block = (verticalWidth - mapBox.x * 2 - gap * (count - 1)) / Math.max(1, count);
    plan.kills.forEach((at, index) => {
      const since = time - at;
      const hit = since >= 0;
      const pop = hit && since < 1 ? round(Math.exp(-since * 6) * (1 - since)) : 0;
      const shape = `x="${round(mapBox.x + index * (block + gap) - pop * 6)}" y="${round(1492 - pop * 6)}" width="${round(block + pop * 12)}" height="${round(16 + pop * 12)}" rx="5"`;
      parts.push(`<rect ${shape} fill="${hit ? color : "#fff"}" fill-opacity="${hit ? 1 : 0.18}"/>${pop > 0 ? `<rect ${shape} fill="#fff" opacity="${pop}"/>` : ""}`);
      const next = plan.kills[index + 1];
      if (!hit || since >= 1.9 || (next !== undefined && time >= next)) return;
      const arrive = ease(since / 0.2);
      const leave = 1 - ease((since - 1.5) / 0.35);
      parts.push(`<g opacity="${round(arrive * leave)}" transform="translate(540 ${gameTop + 330}) scale(${round(1 + 0.25 * (1 - arrive))})">${display(0, 0, 130, killLabel(kills[index], story.language), 'text-anchor="middle" stroke="#0b0d13" stroke-opacity=".65" stroke-width="10" paint-order="stroke" stroke-linejoin="round"')}</g>`);
    });
  }

  if (closing > 0) {
    parts.push(`<rect width="1080" height="1920" fill="#0b0d13" opacity="${round(0.92 * closing)}"/><g opacity="${round(closing)}" transform="translate(0 ${round(24 * (1 - closing))})"><clipPath id="end"><circle cx="540" cy="760" r="84"/></clipPath><image x="450" y="670" width="180" height="180" clip-path="url(#end)" href="${pictures.logo}"/>${display(540, 1040, 210, "FRAGSCOPE", 'text-anchor="middle"')}${body(540, 1112, 36, "#9aa4b8", words[story.language].closing, 'text-anchor="middle"')}</g>`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size.width}" height="${size.height}" viewBox="0 0 ${verticalWidth} ${verticalHeight}">${parts.join("")}</svg>`;
}

/**
 * How much closer the game is at each moment, as an ffmpeg expression: it
 * settles at the start, jumps at each kill and leans in while the last one
 * plays slowly. The lean is small enough to keep the whole game panel in view.
 */
function zoomExpression(plan: ClipPlan): string {
  const now = `(on/${clipFps})`;
  const parts = [`0.22*pow(max(0,1-${now}/0.45),3)`];
  plan.kills.forEach((at, index) => {
    const since = `(${now}-${round(at)})`;
    const strength = plan.headshots[index] ? 0.11 : 0.085;
    parts.push(`${strength}*gte(${since},0)*min(1,${since}/0.05)*exp(-6*max(0,${since}-0.05))`);
  });
  const lastKill = plan.kills.at(-1);
  if (plan.slow && lastKill !== undefined) {
    const from = round(lastKill - slowBefore / slowSpeed);
    const to = round(from + (plan.slow[1] - plan.slow[0]) / slowSpeed + 0.35);
    parts.push(`0.022*between(${now},${from},${to})*min(1,(${now}-${from})/0.9)*min(1,(${to}-${now})/0.35)`);
  }
  // Kills in a burst add up; past this the picture would be hard to follow.
  return `(1+min(0.24,${parts.join("+")}))`;
}

/** Unlike scaling and cropping, this moves by parts of a pixel, so nothing shakes. */
function zoomFilter(plan: ClipPlan): string {
  const margin = `(1-1/${zoomExpression(plan)})/2`;
  const [left, right] = [`W*${margin}`, `W*(1-${margin})`];
  const [top, bottom] = [`H*${margin}`, `H*(1-${margin})`];
  return `perspective=x0='${left}':y0='${top}':x1='${right}':y1='${top}'` +
    `:x2='${left}':y2='${bottom}':x3='${right}':y3='${bottom}'` +
    ":interpolation=cubic:sense=source:eval=frame";
}

/** The ffmpeg filter that cuts the recording and puts the pictures from stdin over it. */
export function clipFilter(
  plan: ClipPlan,
  size: { width: number; height: number },
  hasAudio: boolean,
  vertical = false,
): string {
  const { play } = plan;
  const pieces = piecesOf(plan);
  const tail = round(plan.total - play);
  const zoom = zoomFilter(plan);
  const cuts = pieces.map(({ from, to, speed }, index) => {
    const range = `${round(from)}:${round(to)}`;
    const length = (to - from) / speed;
    // Sound that goes on in the next piece only needs its click hidden.
    const fadeIn = pieces[index - 1]?.to === from ? 0.01 : 0.04;
    const fadeOut = pieces[index + 1]?.from === to ? 0.01 : 0.04;
    // Slowed like a tape: the shot becomes deeper too.
    const tape = speed === 1 ? "" : `,asetrate=${48000 * speed},aresample=48000`;
    const audio = `[0:a]atrim=${range},asetpts=PTS-STARTPTS,aresample=48000${tape},afade=in:d=${fadeIn},afade=out:st=${round(Math.max(0, length - fadeOut))}:d=${fadeOut}[a${index}];`;
    return `[0:v]trim=${range},setpts=(PTS-STARTPTS)/${speed},fps=${clipFps}[v${index}];${hasAudio ? audio : ""}`;
  }).join("");
  const inputs = pieces.map((_, index) => `[v${index}]${hasAudio ? `[a${index}]` : ""}`).join("");
  return `${cuts}${inputs}concat=n=${pieces.length}:v=1:a=${hasAudio ? 1 : 0}[cut]${hasAudio ? "[sound]" : ""};` +
    (hasAudio
      ? `[sound]afade=out:st=${round(Math.max(0, play - 0.4))}:d=0.4,apad=pad_dur=${tail}[audio];`
      : "") +
    (vertical
      ? `[cut]fps=${clipFps},scale=${canvasWidth}:${canvasHeight},split=3[back][middle][radar];` +
        "[back]crop=608:1080,scale=108:192,gblur=sigma=5," +
        `scale=${verticalWidth}:${verticalHeight}:flags=bilinear,eq=brightness=-0.22:saturation=0.8[behind];` +
        `[middle]crop=1080:1080,${zoom}[square];` +
        `[radar]crop=290:290:5:5,scale=${mapBox.size}:${mapBox.size}:flags=lanczos[map];` +
        `[behind][square]overlay=0:${gameTop}[both];[both][map]overlay=${mapBox.x}:${mapBox.y},` +
        `scale=${size.width}:${size.height},setsar=1,`
      : `[cut]fps=${clipFps},scale=${size.width}:${size.height}:force_original_aspect_ratio=decrease,` +
        `pad=${size.width}:${size.height}:-1:-1,setsar=1,${zoom},`) +
    // The last picture stays under the closing card, and a little longer in
    // case the recording is short of a frame.
    `tpad=stop_mode=clone:stop_duration=${tail + 1},fade=in:d=0.08[game];` +
    // resvg multiplies colours by their opacity; without this the game darkens.
    "[1:v]setparams=alpha_mode=premultiplied,format=gbrap,unpremultiply=inplace=1[over];" +
    "[game][over]overlay=format=yuv420:shortest=1,format=yuv420p[video]";
}

let logo: Promise<string> | undefined;

async function loadPictures(story: ClipStory, vertical: boolean): Promise<Pictures> {
  logo ??= readFile(asset("bot/avatar.jpg"), "base64")
    .then((data) => `data:image/jpeg;base64,${data}`);
  let name: string | null = null;
  if (story.playerName && !ownScript.test(story.playerName)) {
    // Reading every system font is slow, so such a name is drawn once.
    const image = await renderAsync(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${vertical ? verticalWidth : canvasWidth}" height="200">${
        vertical
          ? nameText(story.playerName, 360, 150, 690)
          : nameText(story.playerName, 88, 150, 1100)
      }</svg>`,
      { font: { fontFiles, loadSystemFonts: true, defaultFontFamily: "Onest" } },
    );
    name = `data:image/png;base64,${image.asPng().toString("base64")}`;
  }
  return { logo: await logo, name };
}

/** Sends the picture for every frame of the clip as raw RGBA. */
export async function writeOverlay(
  output: Writable,
  story: ClipStory,
  plan: ClipPlan,
  size: { width: number; height: number },
  vertical = false,
): Promise<void> {
  const pictures = await loadPictures(story, vertical);
  const draw = vertical ? verticalOverlaySvg : overlaySvg;
  const frames = Math.round(plan.total * clipFps);
  const batch = 6;
  let drawn = "";
  let picture: Promise<Buffer> = Promise.resolve(Buffer.alloc(0));
  for (let first = 0; first < frames; first += batch) {
    const images: Array<Promise<Buffer>> = [];
    for (let frame = first; frame < Math.min(frames, first + batch); frame += 1) {
      const svg = draw(story, plan, frame / clipFps, size, pictures);
      // Most of the clip shows a still picture; draw it once.
      if (drawn !== svg) {
        drawn = svg;
        picture = renderAsync(svg, {
          font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" },
        }).then((image) => image.pixels);
      }
      images.push(picture);
    }
    for (const pixels of await Promise.all(images)) {
      if (output.destroyed) return;
      if (!output.write(pixels)) {
        await new Promise<void>((done) => {
          const go = () => {
            output.off("drain", go);
            output.off("close", go);
            done();
          };
          output.on("drain", go);
          output.on("close", go);
        });
      }
    }
  }
  output.end();
}
