// Draws every brand picture of the bot and the website: npm run draw-brand.
// Needs ffmpeg for the JPEG and WebP files. Qoplon comes from npm run draw-qoplon. Run it after changing the art or these texts.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { bareMark, doppiRim, nishonMark } from "./brandArt.js";
import { nishoncha } from "./mascots.js";

const path = (relative: string) => fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
const fontFiles = ["onest-500", "onest-700", "sofia-sans-extra-condensed-800"]
  .map((name) => path(`backend/assets/fonts/${name}.ttf`));

const svg = (box: string, content: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${content}</svg>`;

function save(file: string, content: string, width?: number): void {
  if (file.endsWith(".svg")) {
    writeFileSync(path(file), `${content}\n`);
    return;
  }
  const png = new Resvg(content, {
    font: { fontFiles, loadSystemFonts: false, defaultFontFamily: "Onest" },
    ...(width ? { fitTo: { mode: "width" as const, value: width } } : {}),
  }).render().asPng();
  if (file.endsWith(".png")) writeFileSync(path(file), png);
  else {
    execFileSync("ffmpeg", [
      "-v", "error", "-y", "-f", "png_pipe", "-i", "-", "-q:v", "2", "-pix_fmt", "yuvj444p", path(file),
    ], { input: png });
  }
}

const picture = (name: string) =>
  `data:image/png;base64,${readFileSync(path(`backend/assets/qoplon/${name}.png`), "base64")}`;
/** The 3D Qoplon, inside -215 -145 430 375, cut straight at the bottom. */
const qoplon = (mood: "hello" | "ready" | "limit" | "failed" | "plain") =>
  `<image x="-215" y="-145" width="430" height="375" href="${picture(mood)}"/>`;
const qoplonWebp = (file: string, name: string, width: number) => execFileSync("ffmpeg", [
  "-v", "error", "-y", "-i", path(`backend/assets/qoplon/${name}.png`),
  "-vf", `scale=${width}:-1:flags=lanczos`, "-c:v", "libwebp", "-quality", "86", path(file),
]);

const display = (x: number, y: number, size: number, text: string, fill = "#fff") =>
  `<text x="${x}" y="${y}" font-family="Sofia Sans Extra Condensed" font-weight="800" font-size="${size}" fill="${fill}">${text}</text>`;

const icon = svg("-94 -94 188 188", bareMark(0, 0, 200));
save("public/favicon.svg", icon);
const appIcon = svg("-120 -120 240 240", `<rect x="-120" y="-120" width="240" height="240" fill="#0b0d13"/>${nishonMark(0, 0, 200)}`);
save("public/apple-touch-icon.png", appIcon, 180);
save("public/icon-512.png", appIcon, 512);
save("public/rim.svg", svg("0 0 44 44", doppiRim(44)));
save("public/nishoncha.svg", svg("-202 -152 360 340", nishoncha()));
qoplonWebp("public/qoplon.webp", "hello", 688);
qoplonWebp("public/qoplon-calm.webp", "face-calm", 288);
qoplonWebp("public/qoplon-worried.webp", "face-failed", 288);

const slogans = {
  uz: ["Siz o‘ynang.", "Klipni biz topamiz."],
  ru: ["Вы играете.", "Клип найдём мы."],
  en: ["You play.", "We find the clip."],
};

const scene = (width: number, height: number, from: string, to: string, content: string) =>
  svg(`0 0 ${width} ${height}`, `<radialGradient id="back" cx=".7" cy=".35" r=".9"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></radialGradient><rect width="${width}" height="${height}" fill="url(#back)"/>${content}`);

mkdirSync(path("backend/assets/bot"), { recursive: true });
const botScene = (mood: Parameters<typeof qoplon>[0], left: string) => scene(1280, 640, "#3b5f8f", "#14233b",
  `<g opacity=".22" transform="translate(0 552)">${doppiRim(1280, 2)}</g><g transform="translate(920 292) scale(1.5)">${qoplon(mood)}</g>${left}`);
for (const [language, [first, second]] of Object.entries(slogans)) {
  save(`backend/assets/bot/welcome-${language}.jpg`, botScene("hello",
    `${nishonMark(126, 166, 124)}${display(206, 200, 96, "NISHON")}${display(64, 348, 84, first)}${display(64, 432, 84, second)}`));
  save(`public/og-${language}.png`, scene(1200, 630, "#26337a", "#0b0d13",
    `${doppiRim(1200, 1)}${nishonMark(146, 200, 164)}${display(250, 246, 132, "NISHON")}${display(66, 416, 88, first)}${display(66, 506, 88, second)}<g transform="translate(940 316) scale(1.3)">${nishoncha()}</g>`));
}
save("backend/assets/bot/language.jpg", botScene("hello",
  `${display(64, 230, 96, "Tilni tanlang")}${display(64, 340, 96, "Выберите язык")}${display(64, 450, 96, "Choose language")}`));
save("backend/assets/bot/linked.jpg", botScene("ready", `${nishonMark(330, 300, 380)}`));
save("backend/assets/bot/limit.jpg", botScene("limit", `<g opacity=".5">${nishonMark(330, 300, 380)}</g>`));
save("backend/assets/bot/failed.jpg", scene(1280, 640, "#5a4a63", "#1d1826",
  `<g opacity=".22" transform="translate(0 552)">${doppiRim(1280, 2)}</g><g transform="translate(920 292) scale(1.5)">${qoplon("failed")}</g><g opacity=".5">${nishonMark(330, 300, 380)}</g>`));
save("backend/assets/bot/avatar.jpg", svg("-160 -160 320 320",
  `<radialGradient id="back"><stop stop-color="#4c78b4"/><stop offset="1" stop-color="#182a45"/></radialGradient><rect x="-160" y="-160" width="320" height="320" fill="url(#back)"/><g transform="translate(0 14)">${qoplon("plain")}</g>`), 640);
// The pictures of the Telegram channel and group, uploaded by hand.
mkdirSync(path("backend/assets/telegram"), { recursive: true });
save("backend/assets/telegram/channel.jpg", svg("-120 -120 240 240",
  `<radialGradient id="back"><stop stop-color="#4c78b4"/><stop offset="1" stop-color="#182a45"/></radialGradient><rect x="-120" y="-120" width="240" height="240" fill="url(#back)"/>${nishonMark(0, 0, 196)}`), 640);
save("backend/assets/telegram/group.jpg", svg("-320 -320 640 640",
  `<radialGradient id="back"><stop stop-color="#b4574c"/><stop offset="1" stop-color="#3d1a26"/></radialGradient><rect x="-320" y="-320" width="640" height="640" fill="url(#back)"/><g transform="translate(74 -6) scale(1.32)">${qoplon("plain")}</g><g transform="translate(-126 92) scale(1.02)">${nishoncha()}</g>`), 640);
// The match report shows them small: averaged down here, so the fur stays smooth.
for (const mood of ["ready", "calm", "failed"] as const) {
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-i", path(`backend/assets/qoplon/face-${mood}.png`),
    "-vf", "premultiply=inplace=1,scale=152:-1:flags=area,unpremultiply=inplace=1", path(`backend/assets/bot/face-${mood}.png`),
  ]);
}
