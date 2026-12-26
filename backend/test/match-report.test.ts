import assert from "node:assert/strict";
import test from "node:test";
import { matchReportText } from "../src/highlights/matchReport.js";
import {
  matchReportSvg,
  renderMatchReport,
  type MatchReport,
} from "../src/highlights/matchReportImage.js";
import { appLanguages } from "../src/highlights/momentText.js";

const match: MatchReport = {
  mapName: "de_ancient", rounds: 20, roundsWon: 7, kills: 14, deaths: 18,
  headshots: 7, damage: 1692, kast: 65, rating: 0.87, place: 5, players: 10,
  killsByRound: [0, 2, 1], best: { momentType: "wallbang", roundNumber: 2, killCount: 2 },
};

test("draws a match report in every language", async () => {
  for (const language of appLanguages) {
    const picture = await renderMatchReport(match, language);
    assert.equal(picture.readUInt32BE(16), 1280);
    assert.equal(picture.readUInt32BE(20), 720);
  }
  const svg = matchReportSvg(match, "uz", "");
  for (const text of ["ANCIENT", "7:13", "14 / 18", ">85<", "50%", "5 / 10", ">65%<", ">0.87<"]) {
    assert.ok(svg.includes(text), text);
  }
});

test("leaves out what the demo does not tell and escapes the map name", () => {
  const bare = matchReportSvg(
    { ...match, mapName: "a<b", roundsWon: null, damage: null, kast: null, rating: null, kills: 0, best: null },
    "en",
    "",
  );
  assert.ok(bare.includes("A&lt;B"));
  assert.ok(!/NaN|undefined|null|7:13/.test(bare));
});

test("says what happened to the clip", () => {
  assert.match(matchReportText(match, "recording", "uz"), /Ancient, 7:13[^]*Devor orqali kill, 2-raund[^]*yozilyapti/);
  assert.match(matchReportText(match, "limit", "ru"), /закончились/);
  assert.match(matchReportText({ ...match, best: null }, "none", "en", true), /ADR 85[^]*No moment/);
});
