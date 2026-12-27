import { expect, test } from "vitest";
import type { RoundStep } from "../../statistics/api";
import { roundHalves } from "./roundHalves";

const step = (won: boolean | null, side: "ct" | "t" | null): RoundStep =>
  ({ kills: 0, died: false, won, side, shots: [] });

test("each half has its own score", () => {
  const path = [
    ...Array.from({ length: 12 }, (_, round) => step(round < 5, "ct")),
    ...Array.from({ length: 8 }, (_, round) => step(round < 2, "t")),
  ];
  expect(roundHalves(path)).toEqual([
    { from: 0, to: 12, score: "5:7" }, { from: 12, to: 20, score: "2:6" },
  ]);
});

test("a short match changes sides earlier", () => {
  const path = [
    ...Array.from({ length: 8 }, () => step(true, "ct")),
    ...Array.from({ length: 5 }, () => step(false, "t")),
  ];
  expect(roundHalves(path).map(({ from, to }) => [from, to])).toEqual([[0, 8], [8, 13]]);
});

test("overtime stands apart and an unknown winner hides the score", () => {
  const path = Array.from({ length: 28 }, (_, round) => step(round === 3 ? null : true, null));
  expect(roundHalves(path)).toEqual([
    { from: 0, to: 12, score: null },
    { from: 12, to: 24, score: "12:0" },
    { from: 24, to: 28, score: "4:0" },
  ]);
  expect(roundHalves([])).toEqual([]);
});
