import { describe, expect, it } from "vitest";
import type { PlayerMatch } from "../../statistics/api";
import {
  filterPlayerMatches,
  formatMatchScore,
  summarizeMatches,
} from "./matchUtils";

const matches: PlayerMatch[] = [
  {
    provider_match_id: "faceit-1",
    map: "de_mirage",
    status: "FINISHED",
    started_at: null,
    finished_at: "2026-12-19T12:00:00.000Z",
    result: "win",
    score: { faction1: 13, faction2: 9 },
    demo_status: "pending",
    demo_acquisition_status: "available",
    kills: 20,
    deaths: 10,
    assists: 3,
    won: true,
  },
  {
    provider_match_id: "faceit-2",
    map: "de_inferno",
    status: "FINISHED",
    started_at: null,
    finished_at: "2026-12-18T12:00:00.000Z",
    result: "loss",
    score: null,
    demo_status: "pending",
    demo_acquisition_status: "available",
    kills: 12,
    deaths: 16,
    assists: 5,
    won: false,
  },
];

describe("match utilities", () => {
  it("filters only available FACEIT records and searches real match fields", () => {
    expect(filterPlayerMatches(matches, "all", "")).toEqual(matches);
    expect(filterPlayerMatches(matches, "faceit", "mirage")).toEqual([
      matches[0],
    ]);
    expect(filterPlayerMatches(matches, "premier", "")).toEqual([]);
    expect(filterPlayerMatches(matches, "competitive", "")).toEqual([]);
  });

  it("summarizes known outcomes and match K/D without inventing unknown values", () => {
    expect(summarizeMatches(matches)).toEqual({
      total: 2,
      wins: 1,
      winRate: 50,
      averageKd: 1.375,
    });
    expect(summarizeMatches([])).toEqual({
      total: 0,
      wins: 0,
      winRate: null,
      averageKd: null,
    });
  });

  it("formats only a pair of real numeric team scores", () => {
    expect(formatMatchScore({ faction1: 13, faction2: 9 })).toBe("13 : 9");
    expect(formatMatchScore({ faction1: "13", faction2: 9 })).toBeNull();
    expect(formatMatchScore({ faction1: 13 })).toBeNull();
  });
});
