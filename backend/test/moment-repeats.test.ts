import assert from "node:assert/strict";
import test from "node:test";
import { withoutRepeats, type RepeatFacts } from "../src/highlights/momentRepeats.js";

const moment = (type: string, eventIndices: number[], change: Partial<RepeatFacts> = {}): RepeatFacts =>
  ({ place: "3:me", type, eventIndices, hasClip: false, ...change });
const types = (items: RepeatFacts[]) => withoutRepeats(items, (item) => item).map((item) => item.type);

test("the same two kills are listed once, under the more telling name", () => {
  assert.deepEqual(
    types([moment("ak47_multi_kill", [1, 2]), moment("double_kill", [1, 2])]), ["ak47_multi_kill"]);
  assert.deepEqual(
    types([moment("double_kill", [1, 2]), moment("double_kill", [1, 2])]), ["double_kill"]);
});

test("steps on the way to an ace give way to the ace", () => {
  assert.deepEqual(types([
    moment("double_kill", [1, 2]), moment("triple_kill", [1, 2, 3]),
    moment("quad_kill", [1, 2, 3, 4]), moment("ace", [1, 2, 3, 4, 5]),
  ]), ["ace"]);
});

test("other kills, other rounds, clutches and moments with a clip stay", () => {
  const all = [
    moment("double_kill", [1, 2]), moment("double_kill", [4, 5]),
    moment("double_kill", [1, 2], { place: "4:me" }),
    moment("clutch_1v2", [4, 5, 6]), moment("clutch_1v1", []),
  ];
  assert.deepEqual(types(all), ["double_kill", "double_kill", "clutch_1v2", "clutch_1v1"]);
  assert.deepEqual(types([
    moment("double_kill", [1, 2], { hasClip: true }), moment("ak47_multi_kill", [1, 2]),
  ]), ["double_kill"]);
  assert.deepEqual(types([
    moment("double_kill", [1, 2], { hasClip: true }), moment("triple_kill", [1, 2, 3]),
  ]), ["double_kill", "triple_kill"]);
});
