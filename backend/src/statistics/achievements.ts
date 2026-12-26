import { planned } from "../db/pool.js";

export type Achievements = {
  /** Analysed matches these were counted in. */
  matches: number;
  aces: number;
  quads: number;
  clutches: number;
  /** Opponents in the hardest clutch won, 0 without one. */
  bestClutch: number;
  knives: number;
  noscopes: number;
  wallbangs: number;
};

/** What the player did in their analysed matches; an uploaded copy of a match counts once. */
export async function getAchievements(userId: string): Promise<Achievements> {
  const { rows } = await planned.query(
    `WITH own AS (
       SELECT provider_user_id AS steam_id FROM provider_accounts
       WHERE user_id = $1 AND provider = 'steam'
         AND (linkage_status = 'verified' OR verified_at IS NOT NULL)
     ), parses AS (
       SELECT DISTINCT ON (demo_sha256) id FROM faceit_demo_parses
       WHERE user_id = $1
         AND EXISTS (SELECT 1 FROM faceit_demo_players player JOIN own USING (steam_id)
                     WHERE player.parse_id = faceit_demo_parses.id)
       ORDER BY demo_sha256, parsed_at DESC
     ), kills AS (
       SELECT kill.parse_id, kill.round_number, kill.weapon
       FROM faceit_demo_kill_events kill
       JOIN parses ON parses.id = kill.parse_id
       JOIN own ON own.steam_id = kill.killer_steam_id
       WHERE kill.killer_team <> kill.victim_team
     ), rounds AS (
       SELECT COUNT(*) AS kills FROM kills
       WHERE round_number IS NOT NULL GROUP BY parse_id, round_number
     ), moments AS (
       SELECT moment.parse_id, moment.moment_type, moment.evidence
       FROM faceit_demo_moments moment
       JOIN parses ON parses.id = moment.parse_id
       JOIN own ON own.steam_id = moment.player_steam_id
     ), special AS (
       -- One kill can be part of several moments.
       SELECT DISTINCT moments.parse_id, tag.key AS event_index, tag.value AS kind
       FROM moments, jsonb_each_text(COALESCE(moments.evidence->'killTags', '{}'::jsonb)) tag
     )
     SELECT (SELECT COUNT(*) FROM parses)::int AS matches,
            (SELECT COUNT(*) FROM rounds WHERE kills >= 5)::int AS aces,
            (SELECT COUNT(*) FROM rounds WHERE kills = 4)::int AS quads,
            (SELECT COUNT(*) FROM kills WHERE weapon ~* 'knife|bayonet')::int AS knives,
            (SELECT COUNT(*) FROM moments WHERE moment_type LIKE 'clutch%')::int AS clutches,
            (SELECT COALESCE(MAX(RIGHT(moment_type, 1)::int), 0) FROM moments
             WHERE moment_type LIKE 'clutch%')::int AS "bestClutch",
            (SELECT COUNT(*) FROM special WHERE kind = 'noscope')::int AS noscopes,
            (SELECT COUNT(*) FROM special WHERE kind = 'wallbang')::int AS wallbangs`,
    [userId],
  );
  return rows[0] as Achievements;
}
