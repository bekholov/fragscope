import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { SteamStatisticsApi } from "../providers/steamStatistics.js";
import type { SteamCs2Statistics } from "../providers/interfaces.js";

const STEAM_STATISTICS_CACHE_SECONDS = 15 * 60;

export async function getSteamCs2Statistics(userId: string) {
  const account = await pool.query(
    `SELECT provider_user_id
     FROM provider_accounts
     WHERE user_id = $1 AND provider = 'steam'`,
    [userId],
  );
  if (!account.rowCount) {
    return { linked: false as const, data: null, cached: false };
  }

  const steamId = String(account.rows[0].provider_user_id);
  const cached = await pool.query(
    `SELECT statistics
     FROM steam_cs2_statistics
     WHERE steam_id = $1
       AND fetched_at > NOW() - ($2 * INTERVAL '1 second')`,
    [steamId, STEAM_STATISTICS_CACHE_SECONDS],
  );
  if (cached.rowCount) {
    return {
      linked: true as const,
      data: cached.rows[0].statistics as SteamCs2Statistics,
      cached: true,
    };
  }

  if (!config.STEAM_API_KEY) {
    throw new Error("STEAM_API_KEY is not configured");
  }

  const statistics = await new SteamStatisticsApi(config.STEAM_API_KEY)
    .getCs2Statistics(steamId);

  await pool.query(
    `INSERT INTO steam_profiles
      (steam_id, persona_name, avatar_url, profile_url, raw_profile, fetched_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     ON CONFLICT (steam_id) DO UPDATE SET
       persona_name = EXCLUDED.persona_name,
       avatar_url = EXCLUDED.avatar_url,
       profile_url = EXCLUDED.profile_url,
       raw_profile = EXCLUDED.raw_profile,
       fetched_at = NOW()`,
    [
      steamId,
      statistics.profile.personaName,
      statistics.profile.avatarUrl,
      statistics.profile.profileUrl,
      JSON.stringify({
        steamid: steamId,
        personaname: statistics.profile.personaName,
        avatarfull: statistics.profile.avatarUrl,
        profileurl: statistics.profile.profileUrl,
        communityvisibilitystate:
          statistics.profile.communityVisibilityState,
      }),
    ],
  );

  await pool.query(
    `INSERT INTO steam_cs2_statistics (steam_id, statistics, fetched_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (steam_id) DO UPDATE SET
       statistics = EXCLUDED.statistics,
       fetched_at = NOW()`,
    [steamId, JSON.stringify(statistics)],
  );

  return { linked: true as const, data: statistics, cached: false };
}
