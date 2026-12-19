import { z } from "zod";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { FaceitApi } from "../providers/faceit.js";
import type { PlayerStatistics } from "../providers/interfaces.js";

export const periodSchema = z.enum(["7d", "30d", "90d", "all"]);

export async function getUserProviderId(
  userId: string,
  provider: "steam" | "faceit",
): Promise<string | null> {
  const result = await pool.query(
    `SELECT provider_user_id
     FROM provider_accounts
     WHERE user_id = $1 AND provider = $2`,
    [userId, provider],
  );
  return result.rowCount ? String(result.rows[0].provider_user_id) : null;
}

export async function syncFaceitStatistics(
  userId: string,
  period: z.infer<typeof periodSchema>,
) {
  if (!config.FACEIT_API_KEY) {
    throw new Error("FACEIT_API_KEY is not configured");
  }

  const faceitId = await getUserProviderId(userId, "faceit");
  if (!faceitId) {
    return { linked: false as const, data: null };
  }

  await pool.query(
    `INSERT INTO provider_sync_state
      (user_id, provider, status, next_sync_at, attempt_count)
     VALUES ($1, 'faceit', 'running', NOW(), 1)
     ON CONFLICT (user_id, provider) DO UPDATE SET
       status = 'running',
       next_sync_at = NOW(),
       attempt_count = provider_sync_state.attempt_count + 1,
       updated_at = NOW()`,
    [userId],
  );

  try {
    const faceit = new FaceitApi(config.FACEIT_API_KEY);
    const statistics = await faceit.getPlayerStatistics(faceitId, period);
    const history = await faceit.getMatchHistory(faceitId, 100);

    for (const match of history) {
      const matchResult = await pool.query(
        `INSERT INTO matches
          (provider, provider_match_id, mode, map, status, region, competition_name,
           started_at, finished_at, result, score, raw_match)
         VALUES ('faceit', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (provider, provider_match_id) DO UPDATE SET
           mode = EXCLUDED.mode,
           map = EXCLUDED.map,
           status = EXCLUDED.status,
           region = EXCLUDED.region,
           competition_name = EXCLUDED.competition_name,
           started_at = EXCLUDED.started_at,
           finished_at = EXCLUDED.finished_at,
           result = EXCLUDED.result,
           score = EXCLUDED.score,
           raw_match = EXCLUDED.raw_match,
           updated_at = NOW()
         RETURNING id`,
        [
          match.providerMatchId,
          match.mode,
          match.map,
          match.status,
          match.region,
          match.competitionName,
          match.startedAt,
          match.finishedAt,
          match.result,
          JSON.stringify(match.score ?? {}),
          JSON.stringify(match.raw),
        ],
      );

      const matchId = matchResult.rows[0].id as string;
      const playerStats = await faceit.getMatchStats(
        match.providerMatchId,
        faceitId,
      );
      if (playerStats) {
        await pool.query(
          `INSERT INTO match_players
            (match_id, provider, provider_player_id, kills, deaths, assists,
             headshots, headshot_percentage, kd_ratio, map, result, won,
             raw_stats)
           VALUES ($1, 'faceit', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           ON CONFLICT (match_id, provider, provider_player_id) DO UPDATE SET
             kills = EXCLUDED.kills,
             deaths = EXCLUDED.deaths,
             assists = EXCLUDED.assists,
             headshots = EXCLUDED.headshots,
             headshot_percentage = EXCLUDED.headshot_percentage,
             kd_ratio = EXCLUDED.kd_ratio,
             map = EXCLUDED.map,
             result = EXCLUDED.result,
             won = EXCLUDED.won,
             raw_stats = EXCLUDED.raw_stats`,
          [
            matchId,
            faceitId,
            playerStats.kills,
            playerStats.deaths,
            playerStats.assists,
            playerStats.headshots,
            playerStats.headshotPercentage,
            playerStats.kdRatio,
            playerStats.map,
            playerStats.result,
            playerStats.won,
            JSON.stringify(playerStats.raw),
          ],
        );
      }
    }

    await savePlayerStatistics(faceitId, statistics);
    await saveMapStatistics(faceitId, period);
    await pool.query(
      `UPDATE provider_sync_state
       SET status = 'idle',
           last_synced_at = NOW(),
           next_sync_at = NOW() + INTERVAL '15 minutes',
           stale_after_seconds = 900,
           last_error = NULL,
           updated_at = NOW()
       WHERE user_id = $1 AND provider = 'faceit'`,
      [userId],
    );

    return { linked: true as const, data: statistics };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "FACEIT synchronization failed";
    await pool.query(
      `UPDATE provider_sync_state
       SET status = 'error',
           next_sync_at = NOW() + INTERVAL '5 minutes',
           last_error = $2,
           updated_at = NOW()
       WHERE user_id = $1 AND provider = 'faceit'`,
      [userId, message],
    );
    throw error;
  }
}

async function saveMapStatistics(
  faceitId: string,
  period: z.infer<typeof periodSchema>,
) {
  const result = await pool.query(
    `SELECT mp.map,
            COUNT(*)::int AS matches,
            COUNT(*) FILTER (WHERE mp.won = true)::int AS wins,
            COUNT(*) FILTER (WHERE mp.won = false)::int AS losses,
            AVG(mp.kd_ratio) AS kd_ratio,
            AVG(mp.headshot_percentage) AS headshot_percentage
     FROM match_players mp
     JOIN matches m ON m.id = mp.match_id
     WHERE mp.provider = 'faceit'
       AND mp.provider_player_id = $1
       AND mp.map IS NOT NULL
     GROUP BY mp.map`,
    [faceitId],
  );

  for (const row of result.rows) {
    const matches = Number(row.matches);
    const wins = Number(row.wins);
    const losses = Number(row.losses);
    await pool.query(
      `INSERT INTO map_statistics
        (provider, provider_player_id, period, map, matches, wins, losses,
         win_rate, kd_ratio, headshot_percentage, calculated_at)
       VALUES ('faceit', $1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
       ON CONFLICT (provider, provider_player_id, period, map)
       DO UPDATE SET
         matches = EXCLUDED.matches,
         wins = EXCLUDED.wins,
         losses = EXCLUDED.losses,
         win_rate = EXCLUDED.win_rate,
         kd_ratio = EXCLUDED.kd_ratio,
         headshot_percentage = EXCLUDED.headshot_percentage,
         calculated_at = NOW()`,
      [
        faceitId,
        period,
        row.map,
        matches,
        wins,
        losses,
        wins + losses > 0
          ? Number(((wins / (wins + losses)) * 100).toFixed(2))
          : null,
        row.kd_ratio,
        row.headshot_percentage,
      ],
    );
  }
}

async function savePlayerStatistics(
  faceitId: string,
  statistics: PlayerStatistics,
) {
  await pool.query(
    `INSERT INTO player_statistics
      (provider, provider_player_id, period, matches, wins, losses, win_rate,
       kills, deaths, assists, kd_ratio, headshots, headshot_percentage,
       elo, level, recent_form, trend, raw_statistics, calculated_at)
     VALUES ('faceit', $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
     ON CONFLICT (provider, provider_player_id, period) DO UPDATE SET
       matches = EXCLUDED.matches,
       wins = EXCLUDED.wins,
       losses = EXCLUDED.losses,
       win_rate = EXCLUDED.win_rate,
       kills = EXCLUDED.kills,
       deaths = EXCLUDED.deaths,
       assists = EXCLUDED.assists,
       kd_ratio = EXCLUDED.kd_ratio,
       headshots = EXCLUDED.headshots,
       headshot_percentage = EXCLUDED.headshot_percentage,
       elo = EXCLUDED.elo,
       level = EXCLUDED.level,
       recent_form = EXCLUDED.recent_form,
       trend = EXCLUDED.trend,
       raw_statistics = EXCLUDED.raw_statistics,
       calculated_at = NOW()`,
    [
      faceitId,
      statistics.period,
      statistics.matches,
      statistics.wins,
      statistics.losses,
      statistics.winRate,
      statistics.kills,
      statistics.deaths,
      statistics.assists,
      statistics.kdRatio,
      statistics.headshots,
      statistics.headshotPercentage,
      statistics.elo,
      statistics.level,
      JSON.stringify(statistics.recentForm),
      statistics.trend,
      JSON.stringify(statistics.raw),
    ],
  );
}

export async function getDashboardStatistics(
  userId: string,
  period: z.infer<typeof periodSchema>,
) {
  const faceitId = await getUserProviderId(userId, "faceit");
  const steamId = await getUserProviderId(userId, "steam");

  let faceit = null;
  if (faceitId) {
    const result = await pool.query(
      `SELECT * FROM player_statistics
       WHERE provider = 'faceit'
         AND provider_player_id = $1
         AND period = $2`,
      [faceitId, period],
    );
    if (result.rowCount) faceit = result.rows[0];
  }

  let steam = null;
  if (steamId) {
    const result = await pool.query(
      `SELECT steam_id, persona_name, avatar_url, profile_url, fetched_at
       FROM steam_profiles WHERE steam_id = $1`,
      [steamId],
    );
    if (result.rowCount) steam = result.rows[0];
  }

  const sync = await pool.query(
    `SELECT provider, status, last_synced_at, next_sync_at,
            stale_after_seconds, attempt_count, last_error
     FROM provider_sync_state
     WHERE user_id = $1`,
    [userId],
  );

  const matches = faceitId
    ? await pool.query(
        `SELECT m.provider_match_id, m.map, m.status, m.started_at,
                m.finished_at, m.result, m.score,
                mp.kills, mp.deaths, mp.assists, mp.headshots,
                mp.headshot_percentage, mp.kd_ratio, mp.won
         FROM matches m
         JOIN match_players mp ON mp.match_id = m.id
         WHERE mp.provider = 'faceit' AND mp.provider_player_id = $1
         ORDER BY m.finished_at DESC NULLS LAST
         LIMIT 20`,
        [faceitId],
      )
    : { rows: [] };

  return {
    period,
    steam,
    faceit,
    matches: matches.rows,
    sync: sync.rows,
  };
}
