import { describe, expect, it } from "vitest";
import type { FaceitDemoProcessing } from "./api";
import { matchResult } from "./matchResult";

const match = (
  round_count: number | null,
  player: FaceitDemoProcessing["player"],
): FaceitDemoProcessing => ({
  source_provider: "steam",
  is_faceit: false,
  provider_match_id: "m",
  status: "completed",
  stage: "completed",
  progress: 100,
  error_code: null,
  map_name: "de_mirage",
  round_count,
  parsed_at: "2026-12-24T00:00:00.000Z",
  player,
});

describe("match result", () => {
  it("tells wins, losses and draws apart", () => {
    const player = { kills: 21, deaths: 14, damage: 1980, rounds_won: 13, kast: 77, rating: 1.31 };
    expect(matchResult(match(22, player))).toEqual({
      score: "13:9", outcome: "win", kills: 21, deaths: 14, damagePerRound: 90,
      kast: 77, rating: 1.31,
    });
    expect(matchResult(match(20, { ...player, rounds_won: 7 }))?.outcome).toBe("loss");
    expect(matchResult(match(24, { ...player, rounds_won: 12 }))?.outcome).toBe("draw");
  });

  it("does not invent what the demo did not tell", () => {
    expect(matchResult(match(22, null))).toBeNull();
    expect(matchResult(match(null, {
      kills: 1, deaths: 1, damage: 1, rounds_won: 1, kast: 100, rating: 1,
    }))).toBeNull();
    expect(matchResult(match(22, {
      kills: 3, deaths: 5, damage: null, rounds_won: null, kast: null, rating: null,
    }))).toEqual({
      score: null, outcome: null, kills: 3, deaths: 5, damagePerRound: null,
      kast: null, rating: null,
    });
  });
});
