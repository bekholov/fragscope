import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { doppiRim } from "../brand/brandArt.js";
import type { AppLanguage } from "../highlights/momentText.js";
import { body, display, draw, middle, printableName } from "./friendsImage.js";
import { paperStory, type Paper } from "./weeklyPaperText.js";

const width = 1080;
const height = 1350;
const paperColor = "#efe6cf";
const ink = "#2a2418";
const rule = "#bfb497";
const night = "#0b0d13";

/** Measured widths of the two fonts, rounded up so that a line never runs over. */
function textWidth(text: string, size: number, font: "body" | "display"): number {
  const [narrow, usual, capital, wide] = font === "body" ? [0.3, 0.57, 0.7, 0.92] : [0.2, 0.36, 0.41, 0.54];
  let total = 0;
  for (const letter of text) {
    total += /[\s.,:;!|ijlI1’‘'-]/.test(letter) ? narrow
      : /[mwMWжшщюыфмЖШЩЮЫФМ@%]/.test(letter) ? wide
      : /\p{Lu}/u.test(letter) ? capital
      : /[а-яё_]/.test(letter) ? usual * 1.14 : usual;
  }
  return total * size;
}

export function wrapText(text: string, size: number, room: number, font: "body" | "display"): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (line && textWidth(longer, size, font) > room) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return [...lines, line];
}

/** The front page. The frame of the week's clip is a data link; without one Qoplon stands there. */
export function weeklyPaperSvg(
  paper: Paper,
  language: AppLanguage,
  picture: { frame: string | null; face: string },
): string {
  const story = paperStory(paper, language, printableName);
  const room = width - 86;
  const size = [104, 92, 80].find((item) =>
    wrapText(story.headline, item, room, "display").length <= 2) ?? 76;
  const headline = wrapText(story.headline, size, room, "display");
  const top = 292 + headline.length * size * 0.96 + 34;
  const bottom = 1040;
  const caption = wrapText(story.picture.text, 32, 567, "body");
  const captionTop = story.picture.title ? 74 : 0;
  // A clip's frame is shown whole, its own words stand near the edges.
  const frame = {
    x: 43, y: top, width: 567,
    height: picture.frame ? 319 : bottom - top - captionTop - caption.length * 44 - 14,
  };
  let y = top;
  const columns = story.columns.map(({ title, text }, index) => {
    const lines = wrapText(text, 26, 362, "body");
    const drawn = (index > 0 ? `<rect x="672" y="${y}" width="365" height="2" fill="${rule}"/>` : "") +
      display(672, y + (index > 0 ? 58 : 36), 50, ink, title) +
      lines.map((line, row) => body(672, y + (index > 0 ? 98 : 76) + row * 35, 26, ink, line)).join("");
    y += (index > 0 ? 98 : 76) + lines.length * 35 - 8;
    return drawn;
  }).join("\n");
  const { riddle } = story;
  const question = riddle ? wrapText(riddle.question, 28, 800, "body") : [];
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><clipPath id="frame"><rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" rx="6"/></clipPath></defs>
<rect width="${width}" height="${height}" fill="${paperColor}"/>
<rect width="${width}" height="58" fill="${night}"/>
${doppiRim(width, 1.5)}
${display(width / 2, 192, 146, ink, story.title, middle)}
<rect x="43" y="226" width="${room}" height="5" fill="${ink}"/>
${body(47, 265, 25, ink, story.issue)}
${body(width / 2 + 40, 265, 25, ink, story.dates, middle)}
${body(width - 47, 265, 25, ink, story.price, 'text-anchor="end"')}
<rect x="43" y="282" width="${room}" height="2" fill="${ink}"/>
${headline.map((line, row) => display(43, 292 + (row + 0.86) * size * 0.96 + 8, size, ink, line)).join("\n")}
<rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" rx="6" fill="${night}"/>
<g clip-path="url(#frame)">${picture.frame
    ? `<image x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" preserveAspectRatio="xMidYMid slice" href="${picture.frame}"/>`
    : `<image x="${frame.x}" y="${frame.y + 20}" width="${frame.width}" height="${frame.height - 20}" preserveAspectRatio="xMidYMax meet" href="${picture.face}"/>`}</g>
${story.picture.title ? display(43, frame.y + frame.height + 66, 60, ink, story.picture.title) : ""}
${caption.map((line, row) =>
    body(43, frame.y + frame.height + captionTop + 42 + row * 44, 32, ink, line)).join("\n")}
<rect x="640" y="${top}" width="2" height="${bottom - top}" fill="${rule}"/>
${columns}
<rect x="44" y="1056" width="${room - 2}" height="190" rx="10" fill="none" stroke="${ink}" stroke-width="3" stroke-dasharray="12 8"/>
${riddle ? [
    display(132, 1212, 190, "#b3261e", "?", middle),
    display(222, 1106, 48, ink, riddle.title),
    ...question.map((line, row) => body(222, 1142 + row * 34, 28, ink, line)),
    body(222, 1142 + question.length * 34 + 8, 28, ink, riddle.options, 'font-weight="700" xml:space="preserve"'),
    // Upside down, as in the papers of old: turn the phone to read it.
    `<g transform="rotate(180 ${width - 68} 1084)">${body(width - 68, 1090, 21, "#6a5d43", riddle.answer)}</g>`,
  ].join("\n") : ""}
<rect y="1262" width="${width}" height="88" fill="${night}"/>
${body(43, 1317, 28, "#eef1f7", story.footer, 'font-weight="700"')}
${body(width - 43, 1317, 28, "#eef1f7", "nishoncs.uz", 'text-anchor="end" font-weight="700"')}
</svg>`;
}

const faceFile = fileURLToPath(new URL("../../assets/qoplon/face-calm.png", import.meta.url));

export async function renderWeeklyPaper(
  paper: Paper,
  language: AppLanguage,
  frame: Uint8Array | null,
): Promise<Buffer> {
  return draw(weeklyPaperSvg(paper, language, {
    frame: frame ? `data:image/jpeg;base64,${Buffer.from(frame).toString("base64")}` : null,
    face: `data:image/png;base64,${await readFile(faceFile, "base64")}`,
  }));
}
