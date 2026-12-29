import assert from "node:assert/strict";
import test from "node:test";
import { matchReportText } from "../src/highlights/matchReport.js";
import { adviceFor, drillOf, measure, type CoachMatch } from "../src/statistics/coach.js";
import { coachText, drillKinds, peppersOf, type Praise } from "../src/statistics/coachText.js";

const day = (value: number) => new Date(Date.UTC(2026, 11, value));
const match = (change: Partial<CoachMatch> = {}): CoachMatch => ({
  matchId: "one", map: "Mirage", playedAt: day(10), rounds: 23, kills: 14, deaths: 17,
  damage: 1840, kastRounds: 16, headshots: 6, sniperKills: 0, shotDeaths: 16, answered: 5,
  firstKills: [3], firstDeaths: 1, bestRound: { round: 20, kills: 3 }, costly: [], ...change,
});

test("praise and blame come from the numbers of the match", () => {
  const now = match({ answered: 1, firstDeaths: 0, firstKills: [3, 17, 21] });
  const before = match({ matchId: "zero", map: "Ancient", firstDeaths: 3 });
  assert.deepEqual(adviceFor([now, before], 0), {
    praise: [
      { kind: "safe", map: "Ancient", before: 3 },
      { kind: "entry", rounds: [3, 17, 21] },
    ],
    fault: {
      kind: "together", value: 6, goal: 25, answered: 1, deaths: 16,
      previous: { map: "Ancient", value: 31 },
    },
    mistakes: [],
  });
  // Nothing before it, nothing wrong with it: the best round is what is left.
  assert.deepEqual(adviceFor([match()], 0), {
    praise: [{ kind: "round", round: 20, kills: 3 }], fault: null, mistakes: [],
  });
  // The biggest gap is named, and a short match proves nothing.
  const bad = { firstDeaths: 8, damage: 1500 };
  assert.equal(adviceFor([match(bad)], 0).fault?.kind, "opening");
  assert.equal(adviceFor([match({ ...bad, rounds: 9 })], 0).fault, null);
});

test("a number the match cannot tell is left out", () => {
  assert.equal(measure("together", match({ answered: null })), null);
  assert.equal(measure("together", match({ shotDeaths: 2 })), null);
  assert.equal(measure("headshot", match({ sniperKills: 7 })), null);
  assert.equal(measure("headshot", match({ kills: 7 })), null);
  assert.equal(measure("damage", match({ damage: null })), null);
  assert.equal(measure("useful", match({ kastRounds: null })), null);
  assert.equal(measure("damage", match()), 80);
});

test("only matches after the start fill the do'ppi, and four finish it", () => {
  const row = {
    id: "1", kind: "opening" as const, goal: 1, before_value: 3,
    started_at: day(10), finished_at: null,
  };
  const played = (date: number, firstDeaths: number, rounds = 23) =>
    match({ matchId: String(date), playedAt: day(date), firstDeaths, rounds });
  const latestFirst = [
    played(18, 0), played(17, 0), played(16, 1), played(15, 0), played(14, 5),
    played(13, 1), played(12, 0, 5), played(10, 0),
  ];
  const done = drillOf(row, latestFirst);
  assert.deepEqual(done.results.map(({ matchId, met }) => [matchId, met]), [
    ["13", true], ["14", false], ["15", true], ["16", true], ["17", true],
  ]);
  assert.equal(done.finished, true);
  const running = drillOf(row, latestFirst.slice(3));
  assert.equal(running.finished, false);
  assert.equal(peppersOf(running), 2);
  // Its old matches may be out of reach; it stays finished.
  assert.equal(peppersOf(drillOf({ ...row, finished_at: day(17) }, [])), 4);
});

test("every sentence is complete in each language", () => {
  const praise: Praise[] = [
    { kind: "safe", map: "Ancient", before: 3 }, { kind: "entry", rounds: [3, 17, 21] },
    { kind: "damage", value: 96 }, { kind: "headshot", kills: 12, headshots: 7 },
    { kind: "useful", value: 78 }, { kind: "round", round: 20, kills: 3 },
    { kind: "alive", rounds: 6 },
  ];
  for (const language of ["uz", "ru", "en"] as const) {
    const t = coachText[language];
    const lines = [
      ...praise.flatMap((item) => [t.praiseTitle(item), t.praise(item)]),
      ...drillKinds.flatMap((kind) => [
        t.names[kind], t.tips[kind], t.measures[kind], t.goalLine(kind, 1), t.value(kind, 3),
        t.fault({ kind, value: 3, goal: 1, answered: 0, deaths: 16, previous: null }),
        t.fault({ kind, value: 3, goal: 1, answered: 2, deaths: 16, previous: null }),
        t.done({ kind, goal: 1, before: 3, finished: true, results: [] }, 1),
      ]),
    ];
    for (const line of lines) assert.ok(line && !/undefined|null|NaN/.test(line), line);
    // Telegram shows at most 200 characters after a pressed button.
    for (const kind of drillKinds) {
      assert.ok(`${t.started(t.names[kind])}\n\n${t.goalLine(kind, 95)}.`.length <= 200);
    }
  }
});

test("the bot's report carries the advice and still fits a caption", () => {
  const report = {
    mapName: "de_mirage", rounds: 23, roundsWon: 10, kills: 14, deaths: 17, headshots: 5,
    damage: 1633, kast: 65, rating: 0.9, place: 5, players: 10, killsByRound: [],
    best: { momentType: "clutch_1v1", roundNumber: 20, killCount: 1 },
  };
  const advice = {
    ...adviceFor([
      match({ answered: 1, firstDeaths: 0, firstKills: [3, 17, 21] }), match({ firstDeaths: 3 }),
    ], 0),
    drill: { kind: "together" as const, goal: 25, before: 6, finished: false, results: [] },
  };
  for (const language of ["uz", "ru", "en"] as const) {
    const text = matchReportText(report, "recording", language, true, advice);
    assert.ok(text.length < 1024);
    assert.match(text, /3, 17/);
    assert.match(text, /0\/4/);
  }
  assert.doesNotMatch(matchReportText(report, "pick", "uz"), /Qoplon/);
});

test("a lost round is a mistake only when the death cost it", () => {
  const costly = [
    { round: 2, first: true, mates: 5, enemies: 5 },
    { round: 6, first: false, mates: 3, enemies: 3 },
    { round: 9, first: false, mates: 4, enemies: 2 },
    { round: 12, first: true, mates: null, enemies: null },
    { round: 15, first: false, mates: 2, enemies: 1 },
  ];
  assert.deepEqual(adviceFor([match({ costly })], 0).mistakes, [
    { kind: "first", round: 2 },
    { kind: "ahead", round: 9, mates: 4, enemies: 2 },
    { kind: "ahead", round: 15, mates: 2, enemies: 1 },
  ]);
  for (const words of Object.values(coachText)) {
    assert.match(words.mistake({ kind: "ahead", round: 9, mates: 4, enemies: 2 }).title, /4.+2/);
  }
});
