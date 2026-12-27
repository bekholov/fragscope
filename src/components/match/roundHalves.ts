import type { RoundStep } from "../../statistics/api";

export type RoundHalf = { from: number; to: number; score: string | null };

/** The rounds before and after the teams changed sides, then any overtime. */
export function roundHalves(path: RoundStep[]): RoundHalf[] {
  const swaps = path.flatMap((step, index) =>
    index > 0 && step.side && path[index - 1].side && step.side !== path[index - 1].side ? [index] : []);
  const half = path.length <= 24 && swaps.length === 1 ? swaps[0] : 12;
  return [[0, half], [half, 2 * half < 24 ? path.length : 24], [24, path.length]]
    .map(([from, to]) => ({ from, to: Math.min(to, path.length) }))
    .filter(({ from, to }) => from < to)
    .map(({ from, to }) => {
      const steps = path.slice(from, to);
      const won = steps.filter((step) => step.won).length;
      return {
        from,
        to,
        score: steps.some((step) => step.won === null) ? null : `${won}:${steps.length - won}`,
      };
    });
}
