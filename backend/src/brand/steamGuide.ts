// Draws the film that shows how to connect Steam: npm run draw-guide.
// Needs ffmpeg. With "-- --stills" it only writes one picture per scene.
// The codes in it are invented; the words of Steam's page are the real ones.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import type { AppLanguage } from "../highlights/momentText.js";
import { guideMusic } from "./guideMusic.js";
import { doppiRim, nishonMark, qalampir } from "./brandArt.js";
import { nishoncha } from "./mascots.js";

const path = (relative: string) => fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
const fontFiles = ["onest-500", "onest-700", "sofia-sans-extra-condensed-800"]
  .map((name) => path(`backend/assets/fonts/${name}.ttf`));

const size = 1080;
const fps = 30;
const gold = "#ffc53d";
const teal = "#2fcdb2";
const text = "#eef1f7";
const dim = "#aab3c8";

type Words = {
  title: string[]; titleNote: string;
  steps: Array<{ head: string; note: string[] }>;
  signIn: string; steamPage: string; signInSteam: string; connected: string;
  profile: string; codes: string; codesNote: string; getCodes: string;
  authCode: string; matchCode: string; save: string; saved: string;
  copy: string; done: string; doneNote: string[];
};

const words: Record<AppLanguage, Words> = {
  uz: {
    title: ["Steam’ni", "qanday ulash?"], titleNote: "To‘rt oson qadam, bir marta",
    steps: [
      { head: "Steam orqali kiring", note: ["Parolni faqat Steam’ning o‘z sahifasida", "yozasiz, biz uni ko‘rmaymiz."] },
      { head: "Profil bo‘limini oching", note: ["Match kodlari qatorida", "“Kodlarni Steam’dan olish”ni bosing."] },
      { head: "Ikkita kodni nusxalang", note: ["Autentifikatsiya kodi yo‘q bo‘lsa,", "“Create Authentication Code”ni bosing."] },
      { head: "Kodlarni saytga joylang", note: ["Har birini o‘z katagiga qo‘ying", "va saqlang."] },
    ],
    signIn: "Steam orqali kirish", steamPage: "Steam’ning rasmiy sahifasi", signInSteam: "Sign In", connected: "Steam ulandi",
    profile: "Profil", codes: "Match kodlari", codesNote: "Kodlar hali kiritilmagan.", getCodes: "Kodlarni Steam’dan olish",
    authCode: "Autentifikatsiya kodi", matchCode: "Oxirgi match kodi (CSGO-...)", save: "Kodlarni saqlash", saved: "Kodlar shifrlanib saqlandi.",
    copy: "nusxalang", done: "Tayyor!", doneNote: ["Endi yangi matchlaringizni", "o‘zimiz topamiz."],
  },
  ru: {
    title: ["Как подключить", "Steam?"], titleNote: "Четыре простых шага, один раз",
    steps: [
      { head: "Войдите через Steam", note: ["Пароль вводите только на странице", "самого Steam, мы его не видим."] },
      { head: "Откройте профиль", note: ["В строке «Коды матчей» нажмите", "«Получить коды в Steam»."] },
      { head: "Скопируйте два кода", note: ["Если кода аутентификации ещё нет,", "нажмите «Create Authentication Code»."] },
      { head: "Вставьте коды на сайте", note: ["Каждый в своё поле,", "затем сохраните."] },
    ],
    signIn: "Войти через Steam", steamPage: "Официальная страница Steam", signInSteam: "Sign In", connected: "Steam подключён",
    profile: "Профиль", codes: "Коды матчей", codesNote: "Коды ещё не введены.", getCodes: "Получить коды в Steam",
    authCode: "Код аутентификации", matchCode: "Код последнего матча (CSGO-...)", save: "Сохранить коды", saved: "Коды зашифрованы и сохранены.",
    copy: "скопируйте", done: "Готово!", doneNote: ["Теперь новые матчи", "мы найдём сами."],
  },
  en: {
    title: ["How to connect", "Steam"], titleNote: "Four easy steps, only once",
    steps: [
      { head: "Sign in through Steam", note: ["You type the password only on Steam’s", "own page, we never see it."] },
      { head: "Open your profile", note: ["In the match codes row, press", "“Get the codes from Steam”."] },
      { head: "Copy the two codes", note: ["No authentication code yet?", "Press “Create Authentication Code”."] },
      { head: "Paste them on the site", note: ["Each into its own field,", "then save."] },
    ],
    signIn: "Sign in through Steam", steamPage: "Steam’s official page", signInSteam: "Sign In", connected: "Steam connected",
    profile: "Profile", codes: "Match codes", codesNote: "No codes saved yet.", getCodes: "Get the codes from Steam",
    authCode: "Authentication code", matchCode: "Latest match code (CSGO-...)", save: "Save codes", saved: "Codes were encrypted and saved.",
    copy: "copy", done: "Done!", doneNote: ["From now on we find", "your new matches."],
  },
};

const escapeXml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
const onest = (x: number, y: number, px: number, fill: string, value: string, more = "") =>
  `<text x="${x}" y="${y}" font-family="Onest" font-size="${px}" fill="${fill}" ${more}>${escapeXml(value)}</text>`;
const big = (x: number, y: number, px: number, fill: string, value: string, more = "") =>
  `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${px}" fill="${fill}" ${more}>${escapeXml(value)}</text>`;
const middle = 'text-anchor="middle"';
const bold = 'font-weight="700"';

/** 0 before `from`, 1 after `to`, soft at both ends; rounded so still frames are equal. */
function ease(time: number, from: number, to: number): number {
  const part = Math.min(1, Math.max(0, (time - from) / (to - from)));
  return Math.round(part * part * (3 - 2 * part) * 1000) / 1000;
}
const between = (from: number, to: number, part: number) => from + (to - from) * part;
const shown = (opacity: number, content: string, rise = 0) => opacity <= 0
  ? ""
  : `<g opacity="${opacity}" transform="translate(0 ${(1 - opacity) * rise})">${content}</g>`;

type Click = { at: number; x: number; y: number };
/** The arrow moves to each place in turn and presses there. */
function arrow(time: number, start: [number, number], clicks: Click[]): string {
  let [x, y] = start;
  let ring = "";
  for (const click of clicks) {
    const part = ease(time, click.at - 0.9, click.at - 0.1);
    x = between(x, click.x, part);
    y = between(y, click.y, part);
    const wave = ease(time, click.at, click.at + 0.45);
    if (wave > 0 && wave < 1) {
      ring = `<circle cx="${click.x}" cy="${click.y}" r="${20 + wave * 60}" fill="none" stroke="${gold}" stroke-width="8" opacity="${1 - wave}"/>`;
    }
  }
  return `${ring}<path transform="translate(${x} ${y}) scale(2.500)" d="M0 0V25L6.500 19.500L10.500 29L15 27L11 18H19Z" fill="#fff" stroke="#0b0d13" stroke-width="2" stroke-linejoin="round"/>`;
}
const pressed = (time: number, at: number) => time >= at && time < at + 0.18 ? 0.8 : 1;

const frame = { x: 64, y: 356, width: 952, height: 640 };
function page(address: string, fill: string, content: string): string {
  const { x, y, width, height } = frame;
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="30" fill="${fill}" stroke="#ffffff22" stroke-width="2"/><path d="M${x} ${y + 78}H${x + width}" stroke="#ffffff1f" stroke-width="2"/>${
    [0, 1, 2].map((dot) => `<circle cx="${x + 38 + dot * 30}" cy="${y + 39}" r="8" fill="#ffffff3d"/>`).join("")
  }<rect x="${x + 140}" y="${y + 14}" width="${width - 170}" height="50" rx="25" fill="#ffffff14"/>${
    onest(x + 170, y + 49, 29, text, address)
  }${content}`;
}
const site = "#10141f";
const steam = "#1b2838";

const button = (x: number, y: number, width: number, fill: string, ink: string, label: string, opacity: number) =>
  `<g opacity="${opacity}"><rect x="${x}" y="${y}" width="${width}" height="92" rx="18" fill="${fill}"/>${
    onest(x + width / 2, y + 60, 38, ink, label, `${middle} ${bold}`)
  }</g>`;
const tick = (x: number, y: number, scale: number) =>
  `<g transform="translate(${x} ${y}) scale(${scale})"><circle r="30" fill="#2f9e6b"/><path d="M-13 1L-4 10L14-9" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g>`;

const codes = { auth: "ABCD-12345-EFGH", match: "CSGO-aBcDe-FgHiJ-kLmNo-..." };

// `voice` says which part of the recording is heard when: [from, to, second of the scene].
// The presses in the scenes follow the Uzbek words.
type Scene = {
  seconds: number; still: number; voice: Array<[number, number, number]>;
 draw: (time: number, w: Words) => string;
};

const scenes: Scene[] = [
  { seconds: 3, still: 2, voice: [[1.51, 3.36, 0.5]], draw: (time, w) =>
    `${shown(ease(time, 0, 0.5), `<g transform="translate(560 640) scale(1.75)">${nishoncha()}</g>`, 60)}${
      big(size / 2, 200, 132, text, w.title[0], middle)}${big(size / 2, 320, 132, gold, w.title[1], middle)
    }${onest(size / 2, 1000, 40, dim, w.titleNote, middle)}` },
  { seconds: 9, still: 3, voice: [[4.71, 8.79, 0.3], [10.55, 13.16, 4.9]], draw: (time, w) => {
    const toSteam = ease(time, 4.2, 4.6);
    const back = ease(time, 7.4, 7.8);
    const nishon = page("nishoncs.uz", site, `${nishonMark(540, 560, 150)}${big(540, 716, 92, "#fff", "NISHON", middle)}${
      button(240, 790, 600, "#4b69ff", "#fff", w.signIn, pressed(time, 4))}`);
    const official = page("steamcommunity.com", steam,
      `<g transform="translate(540 570)" fill="none" stroke="${dim}" stroke-width="10"><rect x="-44" y="-14" width="88" height="68" rx="12"/><path d="M-26-14V-36A26 26 0 0 1 26-36V-14"/></g>${
        onest(540, 710, 40, text, w.steamPage, `${middle} ${bold}`)}${
        button(320, 790, 440, "#5c9e31", "#fff", w.signInSteam, pressed(time, 7.2))}`);
    const ready = page("nishoncs.uz", site, `${tick(540, 620, between(0.6, 2.7, ease(time, 7.6, 8.1)))}${
      onest(540, 800, 54, text, w.connected, `${middle} ${bold}`)}`);
    return `${nishon}${shown(toSteam, official)}${shown(back, ready)}${
      time < 7.8 ? arrow(time, [900, 960], [{ at: 4, x: 700, y: 846 }, { at: 7.2, x: 640, y: 846 }]) : ""}`;
  } },
  { seconds: 5, still: 3.4, voice: [[15.25, 19.02, 0.3]], draw: (time, w) => page("nishoncs.uz", site,
    `${big(112, 524, 84, "#fff", w.profile)}<rect x="104" y="560" width="872" height="104" rx="20" fill="#1a2030"/>${
      onest(144, 625, 40, text, "Steam", bold)}${tick(924, 612, 0.85)
    }<rect x="104" y="684" width="872" height="270" rx="20" fill="#1a2030" stroke="${gold}" stroke-width="${ease(time, 1.7, 2.1) * 5}"/>${
      onest(144, 752, 40, text, w.codes, bold)}${onest(144, 806, 33, dim, w.codesNote)
    }<g opacity="${pressed(time, 3.7)}">${onest(144, 892, 40, "#9db0ff", w.getCodes, `${bold} text-decoration="underline"`)}</g>${
      arrow(time, [900, 960], [{ at: 3.7, x: 420, y: 890 }])}`) },
  { seconds: 9.6, still: 8.4, voice: [[20.34, 25.73, 0.3], [26.68, 28.31, 6.3]], draw: (time, w) => {
    const made = ease(time, 5.2, 5.6);
    const first = ease(time, 6.6, 7);
    const second = ease(time, 7.6, 8);
    // The code, a frame around it in the colour of its field, and what to do.
    const mark = (y: number, color: string, part: number) => shown(part,
      `<rect x="100" y="${y}" width="880" height="86" rx="16" fill="${color}" fill-opacity=".14" stroke="${color}" stroke-width="5"/><rect x="${960 - w.copy.length * 19 - 44}" y="${y + 14}" width="${w.copy.length * 19 + 44}" height="58" rx="29" fill="${color}"/>${
        onest(960 - (w.copy.length * 19 + 44) / 2, y + 54, 30, "#0b0d13", w.copy, `${middle} ${bold}`)}`);
    return page("help.steampowered.com", steam,
      `${onest(112, 500, 42, "#fff", "Access to Your Match History", bold)}${
        onest(112, 580, 32, dim, "Your most recently completed match token:")}${mark(604, teal, second)}${
        onest(124, 659, 36, text, codes.match, bold)}${
        shown(1 - made, button(112, 780, 620, "#3d6c8d", "#fff", "Create Authentication Code", pressed(time, 5)))}${
        shown(made, `${onest(112, 784, 32, dim, "Authentication Code:")}${mark(808, gold, first)}${onest(124, 863, 40, text, codes.auth, bold)}`)}${
        arrow(time, [900, 980], [
          { at: 5, x: 560, y: 830 }, { at: 7, x: 520, y: 858 }, { at: 8, x: 690, y: 655 },
        ])}`);
  } },
  { seconds: 7, still: 3.6, voice: [[29.4, 33.98, 0.3]], draw: (time, w) => {
    const saved = ease(time, 4.9, 5.3);
    const field = (y: number, color: string, label: string, code: string, at: number) => {
      const flying = ease(time, at - 0.7, at);
      return `<circle cx="126" cy="${y - 13}" r="12" fill="${color}"/>${onest(152, y, 35, text, label, bold)
      }<rect x="112" y="${y + 24}" width="856" height="88" rx="16" fill="#0b0e16" stroke="${flying === 1 ? color : "#39425a"}" stroke-width="4"/>${
        flying === 1
          ? Array.from({ length: 15 }, (_, dot) => `<circle cx="${150 + dot * 30}" cy="${y + 68}" r="8" fill="${text}"/>`).join("")
          : flying > 0
            ? `<g transform="translate(${between(420, 0, flying)} ${between(-190, 0, flying)})"><rect x="128" y="${y + 36}" width="${code.length * 22 + 40}" height="64" rx="14" fill="${color}"/>${onest(148, y + 80, 34, "#0b0d13", code, bold)}</g>`
            : ""}`;
    };
    return page("nishoncs.uz", site, `${field(500, gold, w.authCode, codes.auth, 2.4)}${field(680, teal, w.matchCode, codes.match, 3.3)}${
      shown(1 - saved, button(112, 852, 856, "#4b69ff", "#fff", w.save, pressed(time, 4.6)))}${
      shown(saved, `${tick(150, 898, 1.1)}${onest(204, 912, 38, "#8be0b4", w.saved, bold)}`)}${
      time > 3.4 && time < 5.4 ? arrow(time, [930, 980], [{ at: 4.6, x: 640, y: 912 }]) : ""}`);
  } },
  { seconds: 4.6, still: 2, voice: [[34.88, 37.54, 0.3]], draw: (time, w) =>
    `${big(size / 2, 230, 170, gold, w.done, middle)}${w.doneNote.map((line, index) =>
      onest(size / 2, 320 + index * 62, 50, text, line, `${middle} ${bold}`)).join("")}${
      shown(ease(time, 0, 0.5), `<g transform="translate(560 660) scale(1.45)">${nishoncha()}</g>`, 60)}${
      nishonMark(398, 1006, 78)}${onest(454, 1021, 44, text, "nishoncs.uz", bold)}` },
];
const total = scenes.reduce((sum, { seconds }) => sum + seconds, 0);

// The recording was made livelier: it runs this much faster than the times above,
// and the film with a voice keeps up with it. The silent ones stay slower to read.
const pace = 1.07;

function drawFrame(time: number, language: AppLanguage): string {
  const w = words[language];
  let begin = 0;
  let index = 0;
  while (index < scenes.length - 1 && time >= begin + scenes[index].seconds) {
    begin += scenes[index].seconds;
    index += 1;
  }
  const scene = scenes[index];
  const own = time - begin;
  const step = w.steps[index - 1];
  const head = step
    ? `${[1, 2, 3, 4].map((number) =>
      qalampir(number <= index ? gold : "#46507a", "#1d2756", `translate(${82 + (number - 1) * 48} 118) scale(.9)`)).join("")}${
      big(64, 234, 88, "#fff", `${index}. ${step.head}`)}${
      step.note.map((line, row) => onest(64, 286 + row * 46, 37, "#c9d1ee", line)).join("")}`
    : "";
  // Each scene appears and leaves softly; the first picture is the poster.
  const opacity = Math.min(
    index === 0 ? 1 : ease(own, 0, 0.3),
    index === scenes.length - 1 ? 1 : 1 - ease(own, scene.seconds - 0.25, scene.seconds),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><linearGradient id="back" x2=".5" y2="1"><stop stop-color="#2b3a8a"/><stop offset="1" stop-color="#0f1428"/></linearGradient><rect width="${size}" height="${size}" fill="url(#back)"/>${
    doppiRim(size, 1.2)}<g opacity="${opacity}">${head}${scene.draw(own, w)}</g></svg>`;
}

const render = (svg: string) => new Resvg(svg, {
  font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" },
}).render();

/** The recording cut into the scenes; the music steps back while it speaks. */
function sound(voice: string): string[] {
  let begin = 0;
  const parts = scenes.flatMap(({ seconds, voice: heard }) => {
    const start = begin;
    begin += seconds;
    return heard.map(([from, to, at]) => ({
      from: from / pace - 0.14, to: to / pace + 0.16, at: (start + at) / pace - 0.14,
    }));
  });
  const cuts = parts.map(({ from, to, at }, index) =>
    `[2:a]atrim=${from}:${to},asetpts=PTS-STARTPTS,afade=t=in:d=0.04,afade=t=out:st=${to - from - 0.08}:d=0.08,adelay=${Math.round(at * 1000)}[v${index}]`);
  return ["-i", voice, "-filter_complex", [
    ...cuts,
    `${parts.map((_, index) => `[v${index}]`).join("")}amix=inputs=${parts.length}:normalize=0,apad=whole_dur=${total / pace},asplit[voice][key]`,
    "[1:a]aresample=48000[tune]",
    "[tune][key]sidechaincompress=threshold=0.02:ratio=5:attack=60:release=700[low]",
    "[voice][low]amix=inputs=2:normalize=0,alimiter=limit=0.84:level=false[out]",
  ].join(";"), "-map", "0:v", "-map", "[out]"];
}

async function film(language: AppLanguage): Promise<void> {
  const file = path(`public/media/steam-ulash-${language}`);
  const voice = path(`backend/assets/guide/voice-${language}.ogg`);
  const music = `${tmpdir()}/nishon-guide-${language}.wav`;
  const speed = existsSync(voice) ? pace : 1;
  const length = total / speed;
  writeFileSync(music, guideMusic(length));
  const ffmpeg = spawn("ffmpeg", [
    "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${size}x${size}`,
    "-r", String(fps), "-i", "-", "-i", music,
    ...(existsSync(voice) ? sound(voice) : ["-map", "0:v", "-map", "1:a"]),
    "-c:a", "aac", "-b:a", "96k", "-ac", "1", "-c:v", "libx264", "-preset", "slow", "-tune", "animation",
    "-crf", "21", "-pix_fmt", "yuv420p", "-t", String(length), "-movflags", "+faststart", `${file}.mp4`,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const closed = once(ffmpeg, "close");
  let last = "";
  let pixels: Buffer = Buffer.alloc(0);
  for (let number = 0; number < length * fps; number += 1) {
    const svg = drawFrame(number / fps * speed, language);
    if (svg !== last) pixels = Buffer.from(render(svg).pixels);
    last = svg;
    if (!ffmpeg.stdin.write(pixels)) await once(ffmpeg.stdin, "drain");
  }
  ffmpeg.stdin.end();
  const [code] = await closed;
  rmSync(music, { force: true });
  if (code !== 0) throw new Error(`ffmpeg stopped with ${code}`);
  const still = spawn("ffmpeg", [
    "-v", "error", "-y", "-ss", "1.5", "-i", `${file}.mp4`, "-frames:v", "1", "-q:v", "3", `${file}.jpg`,
  ], { stdio: "inherit" });
  if ((await once(still, "close"))[0] !== 0) throw new Error("no poster");
}

const languages = (["uz", "ru", "en"] as const).filter((language) =>
  !process.argv.some((word) => /^--(uz|ru|en)$/.test(word)) || process.argv.includes(`--${language}`));
const stills = process.argv.indexOf("--stills");
if (stills > 0) {
  const folder = process.argv[stills + 1];
  mkdirSync(folder, { recursive: true });
  for (const language of languages) {
    let begin = 0;
    for (const [index, { seconds, still }] of scenes.entries()) {
      writeFileSync(`${folder}/${language}-${index}.png`, render(drawFrame(begin + still, language)).asPng());
      begin += seconds;
    }
  }
} else for (const language of languages) await film(language);
