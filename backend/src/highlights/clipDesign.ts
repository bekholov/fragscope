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
  /** When each kill happens in the finished clip. */
  kills: number[];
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

/**
 * Cuts out the waiting. In a clutch the waiting is the point, so only its start
 * and end are trimmed. The clip stops before the player's own death.
 */
export function planClip(
  story: Pick<ClipStory, "momentType" | "kills" | "deathAt">,
  duration: number,
): ClipPlan {
  const times = story.kills
    .map((kill) => kill.at)
    .filter((at) => at >= 0 && at < duration)
    .sort((left, right) => left - right);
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
  const inClip = (at: number) => {
    let passed = 0;
    for (const [from, to] of segments) {
      if (at <= to) return passed + Math.max(0, at - from);
      passed += to - from;
    }
    return passed;
  };
  const play = segments.reduce((sum, [from, to]) => sum + to - from, 0);
  return { segments, kills: times.map(inClip), play, total: play + closingCard };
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

function nameText(name: string, y: number): string {
  const text = [...name].slice(0, 32).join("");
  const size = Math.min(124, Math.floor(2100 / Math.max(1, [...text].length)));
  return `<text x="88" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${size}" fill="#fff">${escapeXml(text)}</text>`;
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
    const title = momentTitle(story.momentType, story.language);
    const weapon = weaponTitle(story.weapon);
    const facts = [
      weapon && !title.includes(weapon) ? `${title}, ${weapon}` : title,
      [mapTitle(story.mapName), roundTitle(story.roundNumber, story.language)]
        .filter(Boolean).join(", "),
    ].join(". ");
    const bar = round(150 * cardIn);
    const name = pictures.name
      ? `<image x="0" y="500" width="1920" height="200" href="${pictures.name}"/>`
      : nameText(story.playerName ?? "FRAGSCOPE", 650);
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
      const kill = kills[index];
      const label = kill.tag
        ? t.tags[kill.tag]
        : kill.headshot ? t.headshot : weaponTitle(kill.weapon);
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

/** The ffmpeg filter that cuts the recording and puts the pictures from stdin over it. */
export function clipFilter(
  plan: ClipPlan,
  size: { width: number; height: number },
  hasAudio: boolean,
): string {
  const { segments, play } = plan;
  const tail = round(plan.total - play);
  const cuts = segments.map(([from, to], index) => {
    const range = `${round(from)}:${round(to)}`;
    const audio = `[0:a]atrim=${range},asetpts=PTS-STARTPTS,afade=in:d=0.04,afade=out:st=${round(Math.max(0, to - from - 0.04))}:d=0.04[a${index}];`;
    return `[0:v]trim=${range},setpts=PTS-STARTPTS[v${index}];${hasAudio ? audio : ""}`;
  }).join("");
  const inputs = segments.map((_, index) => `[v${index}]${hasAudio ? `[a${index}]` : ""}`).join("");
  return `${cuts}${inputs}concat=n=${segments.length}:v=1:a=${hasAudio ? 1 : 0}[cut]${hasAudio ? "[sound]" : ""};` +
    (hasAudio
      ? `[sound]afade=out:st=${round(Math.max(0, play - 0.4))}:d=0.4,apad=pad_dur=${tail}[audio];`
      : "") +
    `[cut]fps=${clipFps},scale=${size.width}:${size.height}:force_original_aspect_ratio=decrease,` +
    `pad=${size.width}:${size.height}:-1:-1,setsar=1,` +
    // The last picture stays under the closing card, and a little longer in
    // case the recording is short of a frame.
    `tpad=stop_mode=clone:stop_duration=${tail + 1},fade=in:d=0.25[game];` +
    // resvg multiplies colours by their opacity; without this the game darkens.
    "[1:v]setparams=alpha_mode=premultiplied,format=gbrap,unpremultiply=inplace=1[over];" +
    "[game][over]overlay=format=yuv420:shortest=1,format=yuv420p[video]";
}

let logo: Promise<string> | undefined;

async function loadPictures(story: ClipStory): Promise<Pictures> {
  logo ??= readFile(asset("bot/avatar.jpg"), "base64")
    .then((data) => `data:image/jpeg;base64,${data}`);
  let name: string | null = null;
  if (story.playerName && !ownScript.test(story.playerName)) {
    // Reading every system font is slow, so such a name is drawn once.
    const image = await renderAsync(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="200">${nameText(story.playerName, 150)}</svg>`,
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
): Promise<void> {
  const pictures = await loadPictures(story);
  const frames = Math.round(plan.total * clipFps);
  const batch = 6;
  let drawn = "";
  let picture: Promise<Buffer> = Promise.resolve(Buffer.alloc(0));
  for (let first = 0; first < frames; first += batch) {
    const images: Array<Promise<Buffer>> = [];
    for (let frame = first; frame < Math.min(frames, first + batch); frame += 1) {
      const svg = overlaySvg(story, plan, frame / clipFps, size, pictures);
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
