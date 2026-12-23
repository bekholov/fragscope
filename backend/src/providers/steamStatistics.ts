import { z } from "zod";
import { SteamApi } from "./steam.js";
import type {
  SteamCs2Statistics,
  SteamCs2UnavailableReason,
} from "./interfaces.js";

const steamId64Schema = z.string().regex(/^\d{17}$/);
const ownedGamesSchema = z.object({
  response: z.object({
    games: z.array(z.object({
      appid: z.number(),
      playtime_forever: z.number().nonnegative().optional(),
      playtime_2weeks: z.number().nonnegative().optional(),
    })).optional(),
  }),
});
const playerStatsSchema = z.object({
  playerstats: z.object({
    error: z.string().optional(),
    stats: z.array(z.object({
      name: z.string(),
      value: z.union([z.number(), z.string()]),
    })).optional(),
    achievements: z.array(z.object({
      name: z.string(),
      achieved: z.number(),
      unlocktime: z.number().optional(),
    })).optional(),
  }).optional(),
});

type SteamJsonResult =
  | { status: "available"; data: unknown }
  | { status: "unavailable"; reason: SteamCs2UnavailableReason };

function unavailable(reason: SteamCs2UnavailableReason): SteamJsonResult {
  return { status: "unavailable", reason };
}

export class SteamStatisticsApi {
  private readonly profileApi: SteamApi;

  constructor(private readonly apiKey: string | undefined) {
    this.profileApi = new SteamApi(apiKey);
  }

  async getCs2Statistics(steamId: string): Promise<SteamCs2Statistics> {
    if (!this.apiKey) {
      throw new Error("STEAM_API_KEY is not configured");
    }
    const parsedSteamId = steamId64Schema.safeParse(steamId);
    if (!parsedSteamId.success) {
      throw new Error("Linked Steam ID is invalid");
    }

    const profile = await this.profileApi.getPlayerProfile(
      parsedSteamId.data,
    );
    const [ownedGamesResult, playerStatsResult] = await Promise.all([
      this.getOwnedGames(parsedSteamId.data),
      this.getPlayerStats(parsedSteamId.data),
    ]);

    let ownership: SteamCs2Statistics["ownership"];
    if (ownedGamesResult.status === "unavailable") {
      ownership = {
        status: "unavailable",
        reason: ownedGamesResult.reason,
      };
    } else {
      const parsedOwnedGames = ownedGamesSchema.safeParse(
        ownedGamesResult.data,
      );
      if (!parsedOwnedGames.success) {
        ownership = { status: "unavailable", reason: "not_returned" };
      } else {
        const game = parsedOwnedGames.data.response.games?.find(
          (entry) => entry.appid === 730,
        );
        ownership = game
          ? {
              status: "owned",
              playtimeForeverMinutes:
                game.playtime_forever ?? null,
              playtimeTwoWeeksMinutes:
                game.playtime_2weeks ?? null,
            }
          : {
              status: "unavailable",
              reason: "not_returned",
            };
      }
    }

    let playerStats: SteamCs2Statistics["playerStats"];
    let achievements: SteamCs2Statistics["achievements"];
    if (playerStatsResult.status === "unavailable") {
      playerStats = {
        status: "unavailable",
        reason: playerStatsResult.reason,
      };
      achievements = {
        status: "unavailable",
        reason: playerStatsResult.reason,
      };
    } else {
      const parsedStats = playerStatsSchema.safeParse(
        playerStatsResult.data,
      );
      const responseStats = parsedStats.success
        ? parsedStats.data.playerstats
        : undefined;
      if (!responseStats || responseStats.error) {
        const reason: SteamCs2UnavailableReason = responseStats?.error
          ? "private_or_restricted"
          : "not_returned";
        playerStats = { status: "unavailable", reason };
        achievements = { status: "unavailable", reason };
      } else {
        playerStats = responseStats.stats
          ? { status: "available", stats: responseStats.stats }
          : { status: "unavailable", reason: "not_returned" };
        achievements = responseStats.achievements
          ? {
              status: "available",
              items: responseStats.achievements.map((achievement) => ({
                name: achievement.name,
                achieved: achievement.achieved > 0,
                unlockTime: achievement.unlocktime ?? null,
              })),
            }
          : { status: "unavailable", reason: "not_returned" };
      }
    }

    return {
      source: "steam",
      appId: 730,
      profile: {
        personaName: profile.personaName,
        avatarUrl: profile.avatarUrl,
        profileUrl: profile.profileUrl,
        communityVisibilityState: profile.communityVisibilityState,
      },
      ownership,
      playerStats,
      achievements,
      fetchedAt: new Date().toISOString(),
    };
  }

  private async getOwnedGames(steamId: string): Promise<SteamJsonResult> {
    const url = new URL(
      "https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/",
    );
    url.searchParams.set("key", this.apiKey ?? "");
    url.searchParams.set("steamid", steamId);
    url.searchParams.set("include_appinfo", "1");
    url.searchParams.set("include_played_free_games", "1");
    url.searchParams.set("appids_filter[0]", "730");
    return this.requestOptionalJson(url);
  }

  private async getPlayerStats(steamId: string): Promise<SteamJsonResult> {
    const url = new URL(
      "https://api.steampowered.com/ISteamUserStats/GetUserStatsForGame/v2/",
    );
    url.searchParams.set("key", this.apiKey ?? "");
    url.searchParams.set("steamid", steamId);
    url.searchParams.set("appid", "730");
    return this.requestOptionalJson(url);
  }

  private async requestOptionalJson(url: URL): Promise<SteamJsonResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch {
      return unavailable("temporarily_unavailable");
    } finally {
      clearTimeout(timeout);
    }

    if (response.status === 429) return unavailable("rate_limited");
    if (response.status === 401 || response.status === 403) {
      return unavailable("private_or_restricted");
    }
    if (response.status >= 500) {
      return unavailable("temporarily_unavailable");
    }
    if (response.status === 404) return unavailable("not_returned");
    if (!response.ok) {
      throw new Error(`Steam API returned ${response.status}`);
    }

    return { status: "available", data: await response.json() as unknown };
  }
}
