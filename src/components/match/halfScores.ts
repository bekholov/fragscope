import type { RoundStep } from "../../statistics/api";

/** The score of each half; null with overtime or an unknown round. */
export function halfScores(path: RoundStep[]): [string, string] | null {
  if (path.some((step) => step.won === null || step.side === null)) return null;
  const swaps = path.flatMap((step, index) =>
    index > 0 && step.side !== path[index - 1].side ? [index] : []);
  if (swaps.length !== 1 || path.length > 24) return null;
  const score = (steps: RoundStep[]) => {
    const won = steps.filter((step) => step.won).length;
    return `${won}:${steps.length - won}`;
  };
  return [score(path.slice(0, swaps[0])), score(path.slice(swaps[0]))];
}
