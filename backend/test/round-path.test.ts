import assert from "node:assert/strict";
import test from "node:test";
import { roundPath, type RoundRow } from "../src/highlights/roundPath.js";

const round = (number: number, winner: RoundRow["winner"], side: RoundRow["side"] = null): RoundRow =>
  ({ round: number, winner, side, kills: side ? 1 : 0, died: false });
/** Twenty rounds, all won by the CT side; the player starts as CT. */
const match = (known: number[]) => Array.from({ length: 20 }, (_, index) =>
  round(index + 1, "CT", known.includes(index + 1) ? index < 12 ? "CT" : "TERRORIST" : null));

test("quiet rounds take the side of the rounds around them", () => {
  const path = roundPath(match([2, 12, 13, 20]), 12);
  assert.deepEqual(path.map((step) => step.won), Array.from({ length: 20 }, (_, index) => index < 12));
  assert.equal(path[0].side, "ct");
  assert.equal(path[19].side, "t");
});

test("a swap inside a quiet stretch falls on round 13", () => {
  assert.equal(roundPath(match([5, 18]), 12).filter((step) => step.won).length, 12);
});

test("another swap place needs the score to prove it", () => {
  const rows = Array.from({ length: 16 }, (_, index) =>
    round(index + 1, "CT", index === 6 ? "CT" : index === 9 ? "TERRORIST" : null));
  assert.equal(roundPath(rows, 8).filter((step) => step.won).length, 8);
  assert.equal(roundPath(rows, null)[8].won, null);
});

test("guesses that disagree with the score are dropped, fights stay", () => {
  const path = roundPath(match([2, 12, 13, 20]), 9);
  assert.equal(path[0].won, null);
  assert.equal(path[1].won, true);
  assert.equal(path[19].won, false);
  assert.deepEqual(roundPath([], 5), []);
});

test("quiet rounds at the end change sides after round 12, and stay open without a score", () => {
  const rows = match([1, 9]).slice(0, 13);
  assert.equal(roundPath(rows, 12)[12].won, false);
  assert.equal(roundPath(rows, null)[12].won, null);
  assert.equal(roundPath(rows, null)[5].won, true);
});
