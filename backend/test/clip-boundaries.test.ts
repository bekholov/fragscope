import assert from "node:assert/strict";
import test from "node:test";
import { calculateClipBoundaries } from "../src/highlights/clipBoundaries.js";
import type { DetectedMoment, ParsedDemo } from "../src/highlights/demoEventModel.js";

const demo: ParsedDemo = {
  mapName: "de_mirage",
  tickRate: 64,
  matchStartTick: 0,
  totalTicks: 10_000,
  players: [],
  rounds: [{
    roundNumber: 1,
    startTick: 100,
    endTick: 1000,
    winnerTeam: "CT",
  }],
  kills: [],
  aliveSnapshots: [],
};

const detectedMoment: DetectedMoment = {
  momentKey: "double:1:player:500",
  momentType: "double_kill",
  roundNumber: 1,
  playerSteamId: "76561198000000001",
  weapon: "AK-47",
  killCount: 2,
  headshotCount: 1,
  startTick: 500,
  endTick: 500,
  tick: 500,
  timestampMs: 7813,
  evidence: {
    eventIndices: [1, 2],
    completeAliveSnapshot: false,
    opponentsRemaining: null,
    roundWinner: null,
    knownHeadshots: 2,
    unknownHeadshots: 0,
  },
};

test("clip boundaries use the event tick and clamp to the next round", () => {
  const middle = calculateClipBoundaries(demo, detectedMoment, {
    preRollSeconds: 2,
    postRollSeconds: 3,
  });
  assert.deepEqual(middle, {
    startTick: 372,
    endTick: 692,
    startTimestampMs: 5813,
    endTimestampMs: 10813,
  });

  const nearStart = calculateClipBoundaries(
    demo,
    { ...detectedMoment, startTick: 120, endTick: 120, tick: 120 },
    { preRollSeconds: 8, postRollSeconds: 3 },
  );
  assert.equal(nearStart?.startTick, 100);

  const nearEnd = calculateClipBoundaries(
    {
      ...demo,
      rounds: [
        ...demo.rounds,
        { roundNumber: 2, startTick: 1200, endTick: 3000, winnerTeam: "CT" },
      ],
    },
    { ...detectedMoment, startTick: 990, endTick: 990, tick: 990 },
    { preRollSeconds: 2, postRollSeconds: 5 },
  );
  assert.equal(nearEnd?.endTick, 1200);
});

test("a clip covers every kill and keeps its post-roll when the last kill ends the round", () => {
  const ace = calculateClipBoundaries(
    demo,
    {
      ...detectedMoment,
      momentType: "ace",
      startTick: 400,
      endTick: 1000,
      tick: 1000,
    },
    { preRollSeconds: 2, postRollSeconds: 5 },
  );
  assert.equal(ace?.startTick, 272);
  assert.equal(ace?.endTick, 1320);
});

test("does not invent clip times when tick rate or round evidence is missing", () => {
  assert.equal(
    calculateClipBoundaries(
      { ...demo, tickRate: null },
      detectedMoment,
      { preRollSeconds: 8, postRollSeconds: 5 },
    ),
    null,
  );
  assert.equal(
    calculateClipBoundaries(
      demo,
      { ...detectedMoment, roundNumber: 99 },
      { preRollSeconds: 8, postRollSeconds: 5 },
    ),
    null,
  );
  assert.equal(
    calculateClipBoundaries(
      {
        ...demo,
        totalTicks: null,
        rounds: [{
          roundNumber: 1,
          startTick: 100,
          endTick: null,
          winnerTeam: null,
        }],
      },
      detectedMoment,
      { preRollSeconds: 8, postRollSeconds: 5 },
    ),
    null,
  );
});
