import { describe, expect, it } from "vitest";
import type { RoundStep } from "../../statistics/api";
import { halfScores } from "./halfScores";

const step = (won: boolean | null, side: RoundStep["side"]): RoundStep => ({ kills: 0, died: false, won, side });
const half = (won: number, lost: number, side: RoundStep["side"]) =>
  [...Array(won).fill(step(true, side)), ...Array(lost).fill(step(false, side))];

describe("halfScores", () => {
  it("splits the score where the teams swap sides", () => {
    expect(halfScores([...half(3, 9, "ct"), ...half(4, 4, "t")])).toEqual(["3:9", "4:4"]);
  });

  it("stays quiet with an unknown round, one half or overtime", () => {
    expect(halfScores([...half(3, 9, "ct"), step(null, "t")])).toBeNull();
    expect(halfScores(half(3, 9, "ct"))).toBeNull();
    expect(halfScores([...half(6, 6, "ct"), ...half(8, 8, "t")])).toBeNull();
  });
});
