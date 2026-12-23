import type { PoolClient } from "pg";

/** Records a Steam match and the user's place in it, and returns its id. */
export async function saveSteamMatch(
  client: PoolClient,
  match: { providerMatchId: string; steamId: string; mapName: string | null },
): Promise<string> {
  const saved = await client.query<{ id: string }>(
    `INSERT INTO matches (provider, provider_match_id, map)
     VALUES ('steam', $1, $2)
     ON CONFLICT (provider, provider_match_id) DO UPDATE SET
       map = COALESCE(EXCLUDED.map, matches.map), updated_at = NOW()
     RETURNING id`,
    [match.providerMatchId, match.mapName],
  );
  const matchId = saved.rows[0].id;
  await client.query(
    `INSERT INTO match_players (match_id, provider, provider_player_id, map)
     VALUES ($1, 'steam', $2, $3)
     ON CONFLICT (match_id, provider, provider_player_id) DO NOTHING`,
    [matchId, match.steamId, match.mapName],
  );
  return matchId;
}
