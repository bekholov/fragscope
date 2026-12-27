import { type SharedClip, sharePath } from "./clipSharing.js";
import { type AppLanguage, mapTitle, momentFacts, momentTitle } from "./momentText.js";

const copy = {
  uz: {
    home: "/",
    by: (name: string) => `${name} klipi`,
    pitch: "O‘z matchingizdan ham shunday klip oling",
    text: "Nishon CS2 matchingizdan eng zo‘r momentni o‘zi topadi va tayyor klipni Telegramga yuboradi.",
    start: "Bepul boshlash",
    goneTitle: "Klip topilmadi",
    goneText: "Egasi havolani yopgan yoki klipni o‘chirgan bo‘lishi mumkin.",
  },
  ru: {
    home: "/ru",
    by: (name: string) => `Клип игрока ${name}`,
    pitch: "Получите такой же клип из своего матча",
    text: "Nishon сам находит лучший момент в вашем матче CS2 и присылает готовый клип в Telegram.",
    start: "Начать бесплатно",
    goneTitle: "Клип не найден",
    goneText: "Возможно, владелец закрыл ссылку или удалил клип.",
  },
  en: {
    home: "/en",
    by: (name: string) => `Clip by ${name}`,
    pitch: "Get a clip like this from your own match",
    text: "Nishon finds the best moment of your CS2 match and sends the finished clip to Telegram.",
    start: "Start for free",
    goneTitle: "Clip not found",
    goneText: "Its owner may have closed the link or deleted the clip.",
  },
} as const;

/** The first language of the browser that the page has, otherwise Uzbek. */
export function pageLanguage(header: string | undefined): AppLanguage {
  for (const part of (header ?? "").toLowerCase().split(",")) {
    const code = part.trim().slice(0, 2);
    if (code === "uz" || code === "ru" || code === "en") return code;
  }
  return "uz";
}

// Player names come from the demo and can hold anything.
const escape = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

const cyrillic = "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116";
const font = (family: string, file: string) => `
@font-face{font-family:"${family}";font-weight:100 900;font-display:swap;src:url(/fonts/${file}-latin-wght-normal.woff2) format("woff2")}
@font-face{font-family:"${family}";font-weight:100 900;font-display:swap;src:url(/fonts/${file}-cyrillic-wght-normal.woff2) format("woff2");unicode-range:${cyrillic}}`;

const style = `${font("Onest", "onest")}${font("Sofia", "sofia-sans-extra-condensed")}
*{box-sizing:border-box}
html{background:#0b0d13;color:#eef1f7;color-scheme:dark;font:16px/1.5 Onest,system-ui,sans-serif}
body{max-width:1040px;margin:0 auto;padding:18px 16px 48px}
a{color:inherit}
a:focus-visible{outline:2px solid #94a6ff;outline-offset:3px}
.logo{display:inline-flex;align-items:center;gap:10px;min-height:44px;font:800 26px/1 Sofia,"Arial Narrow",sans-serif;letter-spacing:.02em;text-decoration:none}
video{display:block;width:100%;max-height:74vh;margin:14px 0 20px;border-radius:12px;background:#000;aspect-ratio:16/9}
video.tall{width:auto;max-width:100%;height:74vh;margin-inline:auto;aspect-ratio:9/16}
h1,h2{margin:0;font-family:Sofia,"Arial Narrow",sans-serif;font-weight:800;line-height:1;text-wrap:balance}
h1{font-size:clamp(38px,7vw,60px)}
h2{font-size:32px}
p{max-width:60ch;margin:8px 0 0;color:#9aa4b8}
.who{color:#eef1f7;overflow-wrap:anywhere}
.pitch{margin-top:36px;padding:24px;border-radius:12px;background:#181d2a}
.start{display:inline-flex;align-items:center;min-height:48px;margin-top:18px;padding:0 22px;border-radius:8px;background:#3f5be8;color:#fff;font-weight:600;text-decoration:none}
.start:hover{background:#4b69ff}`;

function document(language: AppLanguage, title: string, head: string, body: string): string {
  const t = copy[language];
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | Nishon</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0b0d13">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${head}<style>${style}</style>
</head>
<body>
<header><a class="logo" href="${t.home}"><img src="/favicon.svg" alt="" width="32" height="32">NISHON</a></header>
<main>
${body}
<section class="pitch">
<h2>${t.pitch}</h2>
<p>${t.text}</p>
<a class="start" href="${t.home}">${t.start}</a>
</section>
</main>
</body>
</html>`;
}

export function sharedClipPage(clip: SharedClip, language: AppLanguage, origin: string): string {
  const t = copy[language];
  const path = sharePath(clip.shareId);
  const moment = momentTitle(clip.momentType, language);
  const map = mapTitle(clip.mapName);
  const title = map ? `${moment}, ${map}` : moment;
  const facts = momentFacts({
    map_name: clip.mapName,
    round_number: clip.roundNumber,
    kill_count: clip.killCount,
    headshot_count: clip.headshotCount,
  }, language);
  const picture = clip.video.thumbnailStorageId ? `${path}/picture` : null;
  const by = clip.playerName ? t.by(clip.playerName) : null;
  const meta = (name: string, value: string | number) =>
    `<meta property="${name}" content="${escape(String(value))}">\n`;
  // Telegram and other chats build the preview of the link from these.
  const head = meta("og:site_name", "Nishon") +
    meta("og:type", "video.other") +
    meta("og:url", `${origin}${path}`) +
    meta("og:title", title) +
    meta("og:description", by ? `${by}. ${facts}` : facts) +
    (picture ? meta("og:image", `${origin}${picture}`) : "") +
    meta("og:video", `${origin}${path}/video`) +
    meta("og:video:type", "video/mp4") +
    meta("og:video:width", clip.width) +
    meta("og:video:height", clip.height) +
    `<meta name="twitter:card" content="summary_large_image">\n`;
  return document(language, title, head, `<video${clip.height > clip.width ? ' class="tall"' : ""} controls playsinline preload="metadata"${
    picture ? ` poster="${picture}"` : ""
  } src="${path}/video" aria-label="${escape(title)}"></video>
<h1>${escape(moment)}</h1>
${by ? `<p class="who">${escape(by)}</p>\n` : ""}<p>${escape(facts)}</p>`);
}

export function missingClipPage(language: AppLanguage): string {
  const t = copy[language];
  return document(language, t.goneTitle, "", `<h1>${t.goneTitle}</h1>\n<p>${t.goneText}</p>`);
}
