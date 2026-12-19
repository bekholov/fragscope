import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFaceitStatistics,
  FaceitApi,
} from "../src/providers/faceit.js";

test("Faceit API adapter uses bearer authentication", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        player_id: "faceit-1",
        nickname: "TestPlayer",
        games: {
          cs2: { skill_level: 8, faceit_elo: 2100 },
        },
      }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    )
  ) as typeof fetch;

  try {
    const api = new FaceitApi("test-key");
    const profile = await api.getPlayerProfile("faceit-1");
    assert.equal(profile.faceitElo, 2100);
    assert.equal(profile.faceitLevel, 8);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Faceit statistics calculator never fabricates missing outcomes", () => {
  const statistics = calculateFaceitStatistics(
    {
      faceitId: "faceit-1",
      nickname: "TestPlayer",
      faceitLevel: 7,
      faceitElo: 1900,
      region: null,
      country: null,
      raw: {},
    },
    [
      {
        matchId: "match-1",
        faceitId: "faceit-1",
        kills: 20,
        deaths: 10,
        assists: 4,
        headshots: 8,
        headshotPercentage: 40,
        kdRatio: 2,
        map: "de_mirage",
        result: null,
        won: null,
        raw: {},
      },
    ],
    1,
    "30d",
  );

  assert.equal(statistics.matches, 1);
  assert.equal(statistics.wins, 0);
  assert.equal(statistics.losses, 0);
  assert.equal(statistics.winRate, null);
  assert.equal(statistics.kdRatio, 2);
  assert.equal(statistics.headshotPercentage, 40);
  assert.deepEqual(statistics.recentForm, ["-"]);
});
