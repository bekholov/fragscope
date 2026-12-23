import { z } from "zod";
import type {
  FaceitApiService,
  FaceitMatch,
  FaceitMatchDetails,
  FaceitPlayerMatchStats,
  FaceitProfile,
  PlayerStatistics,
} from "./interfaces.js";

const faceitProfileSchema = z.object({
  player_id: z.string(),
  nickname: z.string().optional(),
  avatar: z.string().optional(),
  steam_id_64: z.string().optional(),
  games: z.record(z.string(), z.unknown()).optional(),
  region: z.string().optional(),
  country: z.string().optional(),
});

const faceitMatchDetailsSchema = z.object({
  demo_url: z.array(z.string()).nullable().optional(),
  instances: z.array(z.object({
    demos: z.array(z.string()).nullable().optional(),
  }).passthrough()).nullable().optional(),
}).passthrough();

export function calculateFaceitStatistics(
  profile: FaceitProfile,
  playerStats: FaceitPlayerMatchStats[],
  historyCount: number,
  period: string,
): PlayerStatistics {
  const matches = playerStats.length;
  const wins = playerStats.filter((value) => value.won === true).length;
  const losses = playerStats.filter((value) => value.won === false).length;
  const kills = playerStats.reduce(
    (sum, value) => sum + (value.kills ?? 0),
    0,
  );
  const deaths = playerStats.reduce(
    (sum, value) => sum + (value.deaths ?? 0),
    0,
  );
  const assists = playerStats.reduce(
    (sum, value) => sum + (value.assists ?? 0),
    0,
  );
  const headshots = playerStats.reduce(
    (sum, value) => sum + (value.headshots ?? 0),
    0,
  );
  const hsValues = playerStats
    .map((value) => value.headshotPercentage)
    .filter((value): value is number => value !== null);

  return {
    provider: "faceit",
    period,
    matches,
    wins,
    losses,
    winRate:
      wins + losses > 0
        ? Number(((wins / (wins + losses)) * 100).toFixed(2))
        : null,
    kills,
    deaths,
    assists,
    kdRatio:
      deaths > 0
        ? Number((kills / deaths).toFixed(2))
        : kills > 0
          ? kills
          : null,
    headshots,
    headshotPercentage:
      hsValues.length > 0
        ? Number(
            (
              hsValues.reduce((sum, value) => sum + value, 0) /
              hsValues.length
            ).toFixed(2),
          )
        : null,
    elo: profile.faceitElo,
    level: profile.faceitLevel,
    recentForm: playerStats
      .slice(0, 10)
      .map((value) =>
        value.won === true
          ? "W"
          : value.won === false
            ? "L"
            : "-",
      ),
    trend: null,
    raw: { profile, historyCount },
  };
}

export function isFaceitOwnershipVerified(
  profile: FaceitProfile,
  linkedSteamId: string | null,
): boolean {
  return Boolean(
    linkedSteamId &&
    profile.steamId &&
    linkedSteamId === profile.steamId,
  );
}

export class FaceitApi implements FaceitApiService {
  constructor(private readonly apiKey: string | undefined) {}

  private async request(path: string) {
    if (!this.apiKey) {
      throw new Error("FACEIT_API_KEY is not configured");
    }

    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(new Error("FACEIT API timeout")),
        10_000,
      );
      let response: Response;
      try {
        response = await fetch(`https://open.faceit.com/data/v4${path}`, {
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timeout);
        throw error;
      } finally {
        clearTimeout(timeout);
      }
      if (response.ok) return response.json();
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`FACEIT API returned ${response.status}`);
        const retryAfter = response.headers.get("retry-after");
        const delay = retryAfter
          ? Math.min(Number(retryAfter) * 1000 || 1000, 30_000)
          : 250 * (attempt + 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new Error(`FACEIT API returned ${response.status}`);
    }
    throw lastError instanceof Error
      ? lastError
      : new Error("FACEIT API request failed");
  }

  async getPlayerByNickname(nickname: string): Promise<FaceitProfile> {
    const data = await this.request(
      `/players?nickname=${encodeURIComponent(nickname)}`,
    );
    return this.normalize(data);
  }

  async getPlayerProfile(faceitId: string): Promise<FaceitProfile> {
    return this.normalize(await this.request(`/players/${faceitId}`));
  }

  async getMatchHistory(
    faceitId: string,
    limit = 20,
  ): Promise<FaceitMatch[]> {
    const data = await this.request(
      `/players/${encodeURIComponent(faceitId)}/history?game=cs2&limit=${Math.min(limit, 100)}`,
    ) as { items?: unknown[] };

    return (data.items ?? []).flatMap((item) => {
      const match = z.object({
        match_id: z.string(),
        started_at: z.number().optional(),
        finished_at: z.number().optional(),
        status: z.string().optional(),
        region: z.string().optional(),
        competition_name: z.string().optional(),
        game_mode: z.string().optional(),
        game: z.string().optional(),
        i1: z.string().optional(),
        results: z.object({
          winner: z.string().optional(),
          score: z.record(z.string(), z.number()).optional(),
        }).optional(),
      }).safeParse(item);
      if (!match.success) return [];
      const value = match.data;
      return [{
        providerMatchId: value.match_id,
        startedAt: value.started_at
          ? new Date(value.started_at * 1000).toISOString()
          : null,
        finishedAt: value.finished_at
          ? new Date(value.finished_at * 1000).toISOString()
          : null,
        status: value.status ?? null,
        region: value.region ?? null,
        competitionName: value.competition_name ?? null,
        mode: value.game_mode ?? null,
        map: null,
        result: value.results?.winner ?? null,
        score: value.results?.score ?? null,
        raw: value,
      }];
    });
  }

  async getMatchDetails(matchId: string): Promise<FaceitMatchDetails> {
    const response = await this.request(
      `/matches/${encodeURIComponent(matchId)}`,
    );
    const parsed = faceitMatchDetailsSchema.safeParse(response);
    if (!parsed.success) {
      throw new Error("FACEIT match details response is invalid");
    }

    const urls = [
      ...(parsed.data.demo_url ?? []),
      ...(parsed.data.instances ?? []).flatMap((instance) =>
        instance.demos ?? [],
      ),
    ];
    const demoUrls: string[] = [];
    for (const value of urls) {
      const parsedUrl = z.string().url().safeParse(value);
      if (!parsedUrl.success) {
        throw new Error("FACEIT match details contained an invalid demo URL");
      }
      demoUrls.push(parsedUrl.data);
    }

    return { demoUrls: [...new Set(demoUrls)] };
  }

  async getMatchStats(
    matchId: string,
    faceitId: string,
  ): Promise<FaceitPlayerMatchStats | null> {
    const data = await this.request(`/matches/${matchId}/stats`) as {
      rounds?: Array<{
        round_stats?: Record<string, unknown>;
        teams?: Array<{
          team_id?: string;
          team_name?: string;
          players?: Array<{
            player_id?: string;
            nickname?: string;
            player_stats?: Record<string, unknown>;
          }>;
        }>;
      }>;
    };

    let teamId: string | null = null;
    let teamName: string | null = null;
    let kills = 0;
    let deaths = 0;
    let assists = 0;
    let headshots = 0;
    let headshotPercentage: number | null = null;
    let map: string | null = null;
    let won: boolean | null = null;
    let matchedRoundCount = 0;

    for (const round of data.rounds ?? []) {
      for (const team of round.teams ?? []) {
        const player = team.players?.find(
          (candidate) => candidate.player_id === faceitId,
        );
        if (!player) continue;
        teamId = team.team_id ?? teamId;
        teamName = team.team_name ?? teamName;
        const stats = player.player_stats ?? {};
        const number = (key: string) => {
          const value = stats[key];
          return typeof value === "number"
            ? value
            : typeof value === "string" && value.trim() !== ""
              ? Number(value)
              : null;
        };
        const roundKills = number("Kills");
        const roundDeaths = number("Deaths");
        const roundAssists = number("Assists");
        const roundHeadshots = number("Headshots");
        const roundHsPercent = number("Headshots %");
        if (roundKills !== null) kills += roundKills;
        if (roundDeaths !== null) deaths += roundDeaths;
        if (roundAssists !== null) assists += roundAssists;
        if (roundHeadshots !== null) headshots += roundHeadshots;
        if (roundHsPercent !== null) {
          headshotPercentage =
            headshotPercentage === null
              ? roundHsPercent
              : (headshotPercentage + roundHsPercent) / 2;
        }
        if (!map && typeof round.round_stats?.Map === "string") {
          map = round.round_stats.Map;
        }
        matchedRoundCount += 1;
      }
    }

    if (matchedRoundCount === 0) return null;

    if (data.rounds && teamId && teamName) {
      const wins = data.rounds.filter((round) => {
        const winner =
          typeof round.round_stats?.Winner === "string"
            ? round.round_stats.Winner
            : null;
        return winner !== null &&
          (winner === teamId || winner === teamName);
      }).length;
      if (wins >= 0) {
        const completedRounds = data.rounds.filter((round) =>
          typeof round.round_stats?.Winner === "string",
        ).length;
        if (completedRounds > 0) {
          const losses = completedRounds - wins;
          won = losses >= 0
            ? wins > losses
              ? true
              : wins < losses
                ? false
                : null
            : null;
        }
      }
    }

    return {
      matchId,
      faceitId,
      kills,
      deaths,
      assists,
      headshots,
      headshotPercentage,
      kdRatio:
        deaths > 0
          ? Number((kills / deaths).toFixed(2))
          : kills > 0
            ? kills
            : null,
      map,
      result: won === true ? "win" : won === false ? "loss" : null,
      won,
      raw: {
        teamId,
        teamName,
        matchedRoundCount,
        rounds: data.rounds?.length ?? 0,
      },
    };
  }

  async getPlayerStatistics(
    faceitId: string,
    period: string,
  ): Promise<PlayerStatistics> {
    const profile = await this.getPlayerProfile(faceitId);
    const limit =
      period === "7d"
        ? 20
        : period === "30d"
          ? 50
          : 100;
    const history = await this.getMatchHistory(faceitId, limit);
    const periodMs: Record<string, number> = {
      "7d": 7 * 24 * 60 * 60 * 1000,
      "30d": 30 * 24 * 60 * 60 * 1000,
      "90d": 90 * 24 * 60 * 60 * 1000,
      all: 0,
    };
    const cutoff = periodMs[period] > 0
      ? Date.now() - periodMs[period]
      : null;
    const filteredHistory = cutoff === null
      ? history
      : history.filter((match) =>
          match.finishedAt
            ? Date.parse(match.finishedAt) >= cutoff
            : false,
        );

    const sample = [];
    for (let index = 0; index < filteredHistory.length; index += 5) {
      const batch = filteredHistory
        .slice(index, index + 5)
        .map((match) =>
          this.getMatchStats(match.providerMatchId, faceitId),
        );
      sample.push(...await Promise.all(batch));
    }
    const playerStats = sample.filter(
      (value): value is FaceitPlayerMatchStats => value !== null,
    );
    return calculateFaceitStatistics(
      profile,
      playerStats,
      history.length,
      period,
    );
  }

  private normalize(data: unknown): FaceitProfile {
    const player = faceitProfileSchema.parse(data);
    const cs2 = player.games?.cs2;
    const cs2Data =
      cs2 && typeof cs2 === "object"
        ? z.object({
            skill_level: z.number().optional(),
            faceit_elo: z.number().optional(),
          }).safeParse(cs2)
        : null;

    return {
      faceitId: player.player_id,
      nickname: player.nickname ?? null,
      faceitLevel: cs2Data?.success
        ? cs2Data.data.skill_level ?? null
        : null,
      faceitElo: cs2Data?.success
        ? cs2Data.data.faceit_elo ?? null
        : null,
      region: player.region ?? null,
      country: player.country ?? null,
      raw: player,
      avatarUrl: player.avatar ?? null,
      steamId: player.steam_id_64 ?? null,
    };
  }
}
