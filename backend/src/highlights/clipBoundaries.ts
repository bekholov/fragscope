import type { DetectedMoment, ParsedDemo } from "./demoEventModel.js";

export type ClipBoundaries = {
  startTick: number;
  endTick: number;
  startTimestampMs: number | null;
  endTimestampMs: number | null;
};

export function calculateClipBoundaries(
  demo: ParsedDemo,
  moment: DetectedMoment,
  options: { preRollSeconds: number; postRollSeconds: number },
): ClipBoundaries | null {
  if (
    demo.tickRate === null ||
    !Number.isSafeInteger(options.preRollSeconds) ||
    !Number.isSafeInteger(options.postRollSeconds) ||
    options.preRollSeconds < 0 ||
    options.postRollSeconds < 0
  ) {
    return null;
  }
  const round = demo.rounds.find(
    (candidate) => candidate.roundNumber === moment.roundNumber,
  );
  if (
    !round ||
    moment.startTick < round.startTick ||
    moment.endTick < moment.startTick
  ) {
    return null;
  }
  const startTick = Math.max(
    round.startTick,
    moment.startTick - options.preRollSeconds * demo.tickRate,
  );
  const requestedEndTick = moment.endTick + options.postRollSeconds * demo.tickRate;
  // The deciding kill usually ends the round on the same tick, so the post-roll
  // may run past the round end, but never into the next round.
  const nextRoundStartTick = demo.rounds
    .filter((candidate) => candidate.startTick > round.startTick)
    .reduce<number | null>(
      (earliest, candidate) =>
        earliest === null
          ? candidate.startTick
          : Math.min(earliest, candidate.startTick),
      null,
    );
  const latestEndTick = nextRoundStartTick ?? demo.totalTicks ?? round.endTick;
  if (latestEndTick === null) return null;
  const endTick = Math.min(requestedEndTick, latestEndTick);
  if (endTick <= moment.endTick || endTick <= startTick) return null;

  const toTimestamp = (tick: number) =>
    Math.max(
      0,
      Math.round((tick - demo.matchStartTick) * 1000 / demo.tickRate!),
    );
  return {
    startTick,
    endTick,
    startTimestampMs: toTimestamp(startTick),
    endTimestampMs: toTimestamp(endTick),
  };
}
