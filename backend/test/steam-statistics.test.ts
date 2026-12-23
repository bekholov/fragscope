import assert from "node:assert/strict";
import test from "node:test";
import { SteamApiError } from "../src/providers/steam.js";
import { SteamStatisticsApi } from "../src/providers/steamStatistics.js";

const steamId = "76561198000000000";
const apiKey = "server-test-key";

function playerSummary() {
  return {
    response: {
      players: [{
        steamid: steamId,
        personaname: "CS2 Player",
        avatarfull: "https://example.test/avatar.jpg",
        profileurl: "https://steamcommunity.com/profiles/76561198000000000",
        communityvisibilitystate: 3,
      }],
    },
  };
}

function installFetch(
  handler: (url: URL) => Response | Promise<Response>,
) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input) =>
    handler(new URL(String(input)))
  ) as typeof fetch;
  return () => {
    globalThis.fetch = originalFetch;
  };
}

test("retrieves public CS2 profile, ownership, playtime, stats and achievements", async () => {
  const requests: URL[] = [];
  const restoreFetch = installFetch((url) => {
    requests.push(url);
    if (url.pathname.includes("GetPlayerSummaries")) {
      return Response.json(playerSummary());
    }
    if (url.pathname.includes("GetOwnedGames")) {
      return Response.json({
        response: {
          game_count: 1,
          games: [{
            appid: 730,
            playtime_forever: 0,
            playtime_2weeks: 15,
          }],
        },
      });
    }
    return Response.json({
      playerstats: {
        stats: [{ name: "total_kills", value: 42 }],
        achievements: [
          { name: "first_blood", achieved: 1, unlocktime: 1700000000 },
          { name: "ace", achieved: 0, unlocktime: 0 },
        ],
      },
    });
  });

  try {
    const data = await new SteamStatisticsApi(apiKey)
      .getCs2Statistics(steamId);

    assert.equal(data.source, "steam");
    assert.equal(data.appId, 730);
    assert.equal(data.profile.personaName, "CS2 Player");
    assert.equal(data.profile.communityVisibilityState, 3);
    assert.deepEqual(data.ownership, {
      status: "owned",
      playtimeForeverMinutes: 0,
      playtimeTwoWeeksMinutes: 15,
    });
    assert.deepEqual(data.playerStats, {
      status: "available",
      stats: [{ name: "total_kills", value: 42 }],
    });
    assert.deepEqual(data.achievements, {
      status: "available",
      items: [
        { name: "first_blood", achieved: true, unlockTime: 1700000000 },
        { name: "ace", achieved: false, unlockTime: 0 },
      ],
    });
    assert.equal(requests.length, 3);
    assert.ok(requests.every((url) => url.searchParams.get("key") === apiKey));
    const ownedGamesRequest = requests.find((url) =>
      url.pathname.includes("GetOwnedGames"),
    );
    assert.equal(ownedGamesRequest?.searchParams.get("include_played_free_games"), "1");
    assert.equal(ownedGamesRequest?.searchParams.get("appids_filter[0]"), "730");
    const playerStatsRequest = requests.find((url) =>
      url.pathname.includes("GetUserStatsForGame"),
    );
    assert.equal(playerStatsRequest?.searchParams.get("appid"), "730");
  } finally {
    restoreFetch();
  }
});

test("does not turn private or omitted game data into zero ownership or playtime", async () => {
  const restoreFetch = installFetch((url) => {
    if (url.pathname.includes("GetPlayerSummaries")) {
      return Response.json(playerSummary());
    }
    if (url.pathname.includes("GetOwnedGames")) {
      return Response.json({ response: { game_count: 0, games: [] } });
    }
    return Response.json({
      playerstats: { error: "Profile is not public" },
    });
  });

  try {
    const data = await new SteamStatisticsApi(apiKey)
      .getCs2Statistics(steamId);
    assert.deepEqual(data.ownership, {
      status: "unavailable",
      reason: "not_returned",
    });
    assert.deepEqual(data.playerStats, {
      status: "unavailable",
      reason: "private_or_restricted",
    });
    assert.deepEqual(data.achievements, {
      status: "unavailable",
      reason: "private_or_restricted",
    });
  } finally {
    restoreFetch();
  }
});

test("exposes Steam rate limiting as unavailable data, not empty statistics", async () => {
  const restoreFetch = installFetch((url) => {
    if (url.pathname.includes("GetPlayerSummaries")) {
      return Response.json(playerSummary());
    }
    return new Response("", { status: 429 });
  });

  try {
    const data = await new SteamStatisticsApi(apiKey)
      .getCs2Statistics(steamId);
    assert.deepEqual(data.ownership, {
      status: "unavailable",
      reason: "rate_limited",
    });
    assert.deepEqual(data.playerStats, {
      status: "unavailable",
      reason: "rate_limited",
    });
    assert.deepEqual(data.achievements, {
      status: "unavailable",
      reason: "rate_limited",
    });
  } finally {
    restoreFetch();
  }
});

test("reports temporary Steam endpoint failures without fabricating data", async () => {
  const restoreFetch = installFetch((url) => {
    if (url.pathname.includes("GetPlayerSummaries")) {
      return Response.json(playerSummary());
    }
    return new Response("", { status: 503 });
  });

  try {
    const data = await new SteamStatisticsApi(apiKey)
      .getCs2Statistics(steamId);
    assert.deepEqual(data.ownership, {
      status: "unavailable",
      reason: "temporarily_unavailable",
    });
    assert.deepEqual(data.playerStats, {
      status: "unavailable",
      reason: "temporarily_unavailable",
    });
    assert.deepEqual(data.achievements, {
      status: "unavailable",
      reason: "temporarily_unavailable",
    });
  } finally {
    restoreFetch();
  }
});

test("requires a configured key and a linked SteamID64-shaped identifier", async () => {
  await assert.rejects(
    new SteamStatisticsApi(undefined).getCs2Statistics(steamId),
    /STEAM_API_KEY is not configured/,
  );
  await assert.rejects(
    new SteamStatisticsApi(apiKey).getCs2Statistics("not-a-steamid"),
    /Linked Steam ID is invalid/,
  );
});

test("reports profile-summary rate limits as a provider error", async () => {
  const restoreFetch = installFetch(() => new Response("", { status: 429 }));
  try {
    await assert.rejects(
      new SteamStatisticsApi(apiKey).getCs2Statistics(steamId),
      (error: unknown) =>
        error instanceof SteamApiError && error.status === 429,
    );
  } finally {
    restoreFetch();
  }
});
