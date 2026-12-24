import assert from "node:assert/strict";
import test from "node:test";
import type { DetectedMoment } from "../src/highlights/demoEventModel.js";
import { scoreMoment, parseScoringWeights } from "../src/highlights/scoring.js";

function moment(values: Partial<DetectedMoment> = {}): DetectedMoment {
  return {
    momentKey: "double:1:player:200",
    momentType: "double_kill",
    roundNumber: 1,
    playerSteamId: "76561198000000001",
    weapon: null,
    killCount: 2,
    headshotCount: 1,
    startTick: 100,
    endTick: 200,
    tick: 200,
    timestampMs: 3125,
    evidence: {
      eventIndices: [1, 2],
      completeAliveSnapshot: false,
      opponentsRemaining: null,
      roundWinner: null,
      knownHeadshots: 2,
      unknownHeadshots: 0,
    },
    ...values,
  };
}

test("scores deterministic moments and ranks a verified 1v4 above an ordinary 2K", () => {
  const ordinary = moment();
  const clutch = moment({
    momentKey: "clutch:1:player",
    momentType: "clutch_1v4",
    killCount: 0,
    headshotCount: 0,
    evidence: {
      eventIndices: [],
      completeAliveSnapshot: true,
      opponentsRemaining: 4,
      roundWinner: "CT",
      knownHeadshots: 0,
      unknownHeadshots: 0,
    },
  });

  const ordinaryScore = scoreMoment(ordinary);
  const repeatedScore = scoreMoment(ordinary);
  const clutchScore = scoreMoment(clutch);

  assert.deepEqual(ordinaryScore, repeatedScore);
  assert.ok(clutchScore.score > ordinaryScore.score);
  assert.equal(ordinaryScore.weights.killCount, 20);
  assert.ok(ordinaryScore.factors.killCount);
});

test("score reflects known evidence and preserves the exact configured weights", () => {
  const complete = scoreMoment(moment());
  const incomplete = scoreMoment(moment({
    evidence: {
      ...moment().evidence,
      unknownHeadshots: 2,
      knownHeadshots: 0,
    },
  }));
  const weights = parseScoringWeights(
    JSON.stringify({
      killCount: 100,
      clutchDifficulty: 0,
      headshotRatio: 0,
      weapon: 0,
      ace: 0,
      consecutive: 0,
      evidenceCompleteness: 0.001,
    }),
  );
  const configured = scoreMoment(moment(), weights);

  assert.ok(complete.score > incomplete.score);
  assert.equal(configured.score, 40);
  assert.equal(configured.weights.killCount, 100);
});

test("rejects malformed, unknown, and all-zero scoring weights", () => {
  assert.throws(() => parseScoringWeights("{"), /invalid_highlight_scoring_weights/);
  assert.throws(
    () => parseScoringWeights(JSON.stringify({ ...moment().evidence, unexpected: 1 })),
    /invalid_highlight_scoring_weights/,
  );
  assert.throws(
    () => parseScoringWeights(JSON.stringify({
      killCount: 0,
      clutchDifficulty: 0,
      headshotRatio: 0,
      weapon: 0,
      ace: 0,
      consecutive: 0,
      evidenceCompleteness: 0,
    })),
    /invalid_highlight_scoring_weights/,
  );
});

test("a slow pair of kills scores below a real double kill", () => {
  const slow = moment();
  slow.evidence.slow = true;
  assert.ok(scoreMoment(slow).score < scoreMoment(moment()).score);
});

test("an unusual kill raises the score of the same moment", () => {
  const special = moment();
  special.evidence.tags = ["wallbang"];
  assert.ok(scoreMoment(special).score > scoreMoment(moment()).score);
  // Weights saved before this factor existed still work.
  const { special: _special, ...older } = parseScoringWeights("");
  assert.equal(parseScoringWeights(JSON.stringify(older)).special, _special);
});
