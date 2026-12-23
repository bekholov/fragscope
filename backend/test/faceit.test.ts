import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFaceitStatistics,
  FaceitApi,
  isFaceitOwnershipVerified,
} from "../src/providers/faceit.js";

test("FACEIT ownership verification requires an exact linked Steam ID match", () => {
  const profile = {
    faceitId: "faceit-1",
    nickname: "TestPlayer",
    faceitLevel: 8,
    faceitElo: 2100,
    region: null,
    country: null,
    raw: {},
    steamId: "76561198000000001",
  };

  assert.equal(
    isFaceitOwnershipVerified(profile, "76561198000000001"),
    true,
  );
  assert.equal(
    isFaceitOwnershipVerified(profile, "76561198000000002"),
    false,
  );
  assert.equal(isFaceitOwnershipVerified(profile, null), false);
});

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

test("FACEIT match history normalizes the documented match fields", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        items: [{
          match_id: "match-1",
          started_at: Date.UTC(2026, 11, 1, 12) / 1000,
          finished_at: Date.UTC(2026, 11, 1, 13) / 1000,
          status: "FINISHED",
          game_mode: "5v5",
          results: {
            winner: "faction1",
            score: { faction1: 13, faction2: 9 },
          },
        }],
      }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    )
  ) as typeof fetch;

  try {
    const matches = await new FaceitApi("test-key").getMatchHistory(
      "faceit-1",
      20,
    );
    assert.equal(matches.length, 1);
    assert.equal(matches[0].providerMatchId, "match-1");
    assert.equal(matches[0].status, "FINISHED");
    assert.equal(matches[0].result, "faction1");
    assert.equal(matches[0].startedAt, "2026-12-01T12:00:00.000Z");
    assert.equal(matches[0].finishedAt, "2026-12-01T13:00:00.000Z");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("FACEIT match details collect documented demo URL fields without duplicates", async () => {
  const originalFetch = globalThis.fetch;
  const requestedHeaders: Headers[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    assert.equal(url.pathname, "/data/v4/matches/match-1");
    requestedHeaders.push(new Headers(init?.headers));
    return new Response(
      JSON.stringify({
        demo_url: ["https://demos.example.test/match.dem"],
        instances: [{
          id: "instance-1",
          demos: [
            "https://demos.example.test/match.dem",
            "https://demos.example.test/round-2.dem",
          ],
        }],
      }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
  }) as typeof fetch;

  try {
    const details = await new FaceitApi("test-key").getMatchDetails("match-1");
    assert.deepEqual(details.demoUrls, [
      "https://demos.example.test/match.dem",
      "https://demos.example.test/round-2.dem",
    ]);
    assert.equal(requestedHeaders[0].get("authorization"), "Bearer test-key");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("FACEIT match details represent missing demos as an empty list", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ match_id: "match-1", status: "FINISHED" }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    )
  ) as typeof fetch;

  try {
    const details = await new FaceitApi("test-key").getMatchDetails("match-1");
    assert.deepEqual(details.demoUrls, []);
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
