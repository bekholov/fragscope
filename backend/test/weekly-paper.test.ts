import assert from "node:assert/strict";
import test from "node:test";
import { editionAt } from "../src/statistics/weeklyPaper.js";
import { weeklyPaperSvg, wrapText } from "../src/statistics/weeklyPaperImage.js";
import { paperStory, weekDates, type Paper } from "../src/statistics/weeklyPaperText.js";

const edition = editionAt(new Date("2026-12-27T14:00:00Z"));

test("an issue covers seven days up to Sunday 19:00 in Tashkent", () => {
  assert.deepEqual(edition, {
    start: new Date("2026-12-20T14:00:00Z"), end: new Date("2026-12-27T14:00:00Z"),
    from: new Date("2026-12-21T00:00:00Z"), to: new Date("2026-12-27T00:00:00Z"), fresh: true,
  });
  // A second earlier it is still last week's, and that one is too old to send.
  const before = editionAt(new Date("2026-12-27T13:59:59Z"));
  assert.deepEqual([before.end, before.fresh], [edition.start, false]);
  assert.deepEqual(["2026-12-28T06:59:00Z", "2026-12-28T07:00:00Z", "2027-01-02T20:00:00Z"]
    .map((now) => editionAt(new Date(now))).map(({ end, fresh }) => [end.getTime() === edition.end.getTime(), fresh]),
  [[true, true], [true, false], [true, false]]);
});

test("dates read naturally in each language, also across months", () => {
  assert.deepEqual((["uz", "ru", "en"] as const).map((language) => weekDates(edition.from, edition.to, language)),
    ["21–27-dekabr", "21–27 декабря", "December 21–27"]);
  const [from, to] = [new Date("2026-12-28"), new Date("2027-01-03")];
  assert.deepEqual((["uz", "ru", "en"] as const).map((language) => weekDates(from, to, language)),
    ["28-dekabr – 3-yanvar", "28 декабря – 3 января", "December 28–January 3"]);
});

const paper: Paper = {
  name: "Behzod", from: edition.from, to: edition.to, matches: 3, won: 2, lost: 1, kills: 50, deaths: 40,
  rating: 1.184, maps: [{ map: "de_inferno", won: 2, lost: 0 }, { map: "de_mirage", won: 0, lost: 1 }],
  best: null, saved: 0, closest: null,
  weapons: [
    { weapon: "deagle", kills: 20 }, { weapon: "ak47", kills: 11 }, { weapon: "awp", kills: 9 }, { weapon: "glock", kills: 1 },
  ],
};
const headline = (more: Partial<Paper>) => paperStory({ ...paper, ...more }, "uz").headline;

test("the headline tells the biggest news that really happened", () => {
  const best = (type: string, kills: number) => ({ type, kills, map: "de_inferno", round: 3 });
  assert.equal(headline({}), "Behzod uchun omadli hafta: 2 g‘alaba");
  assert.equal(headline({ won: 0, lost: 2 }), "Behzod uchun qiyin hafta: 2 mag‘lubiyat");
  assert.equal(headline({ won: 0, lost: 0 }), "Behzod bu hafta 3 ta match o‘ynadi");
  assert.equal(headline({ best: best("ace", 5), saved: 2 }), "ACE! Behzod butun jamoani bir o‘zi yiqitdi");
  assert.equal(headline({ best: best("clutch_1v3", 3) }), "Behzod 3 raqibga qarshi yolg‘iz qoldi va yutdi");
  assert.equal(headline({ best: best("quad_kill", 4) }), "Behzod bitta raundda to‘rt raqibni yiqitdi");
  assert.equal(headline({ best: best("triple_kill", 3), saved: 2 }), "Behzod bu hafta sherigini 2 marta qutqardi");
});

test("the columns use the week's facts", () => {
  const texts = (more: Partial<Paper>) =>
    paperStory({ ...paper, ...more }, "uz").columns.map(({ text }) => text.replaceAll("\u00a0", " "));
  assert.deepEqual(texts({}), [
    "3 ta match, 2 tasi yutildi. Reyting 1,18", "Inferno: quyosh, Mirage: yomg‘ir", "50 ta kill, 40 ta o‘lim",
  ]);
  assert.equal(texts({ name: "$&", closest: 9 })[2], "Sherikda 9 jon qolgan edi, $& ulgurdi");
});

test("the riddle has one right answer among three weapons", () => {
  const riddle = (weapons: Paper["weapons"]) => paperStory({ ...paper, weapons }, "uz").riddle;
  assert.deepEqual(riddle(paper.weapons), {
    title: "Hafta jumbog‘i",
    question: "Behzod bu hafta qaysi qurol bilan ko‘proq kill qildi?",
    options: "A) AK-47   B) AWP   C) Desert Eagle",
    answer: "Javob: Desert Eagle, 20 ta kill",
  });
  // A weapon with as many kills is not offered, and usual ones fill the empty places.
  assert.equal(riddle([{ weapon: "awp", kills: 5 }, { weapon: "ak47", kills: 5 }])?.options,
    "A) AWP   B) Desert Eagle   C) M4A1-S");
  assert.equal(riddle([]), null);
});

test("the picture keeps names harmless and long lines inside", () => {
  const svg = weeklyPaperSvg({ ...paper, name: "<b>&", rating: null }, "ru", { frame: null, face: "data:," });
  assert.doesNotMatch(svg, /<b>/);
  assert.match(svg, /&lt;b>&amp;/);
  assert.deepEqual(wrapText("aa bb", 10, 1000, "body"), ["aa bb"]);
  assert.ok(wrapText("word ".repeat(30).trim(), 28, 740, "body").length > 1);
});
