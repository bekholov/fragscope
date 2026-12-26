import assert from "node:assert/strict";
import test from "node:test";
import type { ParsedAliveSnapshot, ParsedKillEvent } from "../src/highlights/demoEventModel.js";
import {
  countAssists,
  countKastRounds,
  kastPercent,
  nishonRating,
} from "../src/highlights/playerRating.js";

const rounds = [1, 2, 3, 4, 5, 6, 7].map((roundNumber) => ({
  roundNumber, startTick: roundNumber * 10_000, endTick: roundNumber * 10_000 + 6_000,
  winnerTeam: "CT" as const,
}));
const kill = (
  round: number | null, after: number, killer: string, victim: string, assister: string | null = null,
): ParsedKillEvent => {
  const side = (id: string) => id.startsWith("e") ? "TERRORIST" as const : "CT" as const;
  return {
    eventIndex: 0, roundNumber: round, tick: (round ?? 1) * 10_000 + after, timestampMs: 0,
    killerSteamId: killer, killerName: null, victimSteamId: victim, victimName: null,
    assisterSteamId: assister, killerTeam: side(killer), victimTeam: side(victim),
    weapon: "ak47", isHeadshot: false,
  };
};
const seen = (roundNumber: number, me = true): ParsedAliveSnapshot => ({
  roundNumber, tick: roundNumber * 10_000 + 100, complete: true,
  players: [{ steamId: "me", name: null, team: me ? "CT" : null, isAlive: me }],
});
const fight = {
  rounds,
  tickRate: 64,
  snapshots: [seen(1), seen(2), seen(3), seen(4), seen(5), seen(6, false)],
  kills: [
    kill(1, 100, "me", "e1"), kill(1, 200, "e2", "me"),
    kill(2, 100, "mate", "e1", "me"), kill(2, 200, "e2", "me"),
    // Answered after exactly five seconds, then a tick too late.
    kill(3, 100, "e1", "me"), kill(3, 420, "mate", "e1"),
    kill(4, 100, "e1", "me"), kill(4, 421, "mate", "e1"),
    // Hurting a teammate whom the enemy then kills is no assist.
    kill(5, 100, "e1", "mate", "me"), kill(5, 200, "e2", "me"),
    kill(6, 100, "e1", "mate"),
  ],
};

test("counts rounds with a kill, an assist, survival or a traded death", () => {
  // 1 kill, 2 assist, 3 trade, 7 nobody died. Not 4, 5, nor 6 after leaving.
  assert.equal(countKastRounds("me", fight), 4);
  assert.equal(countAssists("me", fight), 1);
  assert.equal(countKastRounds("me", { ...fight, tickRate: null }), null);
});

test("rates a real match like the public HLTV 2.0 approximation", () => {
  // Totals and expected values: CS Demo Manager, a 23 round match.
  const totals = { rounds: 23, kills: 24, deaths: 20, assists: 16, damage: 3156, kastRounds: 19 };
  assert.equal(nishonRating(totals), 1.61);
  assert.equal(kastPercent(totals), 83);
  assert.equal(nishonRating({ ...totals, damage: null }), null);
  assert.equal(nishonRating({ ...totals, kastRounds: null }), null);
  assert.equal(
    nishonRating({ rounds: 20, kills: 0, deaths: 20, assists: 0, damage: 0, kastRounds: 0 }), 0,
  );
});
