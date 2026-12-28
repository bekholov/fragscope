import { planned } from "../db/pool.js";
import { mapTitle } from "../highlights/momentText.js";
import type { SavedMate, Saves } from "./savesText.js";

/** Teammates in the answer. */
const mostPeople = 5;

export type SaveRow = {
  own_name: string | null;
  mine: boolean;
  mate: string;
  name: string | null;
  map_name: string | null;
  round_number: number;
  health_left: number;
  reaction_ms: number;
};

/** Rows come with the latest first. */
export function countSaves(matches: number, rows: SaveRow[]): Saves {
  const people = new Map<string, SavedMate>();
  const savers = new Map<string, Saves["savers"][number]>();
  for (const row of rows) {
    const mate = people.get(row.mate) ?? { name: row.name, saved: 0, savedMe: 0 };
    mate[row.mine ? "saved" : "savedMe"] += 1;
    people.set(row.mate, mate);
    if (row.mine) continue;
    const saver = savers.get(row.mate) ??
      { name: row.name, count: 0, map: mapTitle(row.map_name), round: row.round_number };
    saver.count += 1;
    savers.set(row.mate, saver);
  }
  const mine = rows.filter((row) => row.mine);
  const last = mine[0];
  return {
    name: rows[0]?.own_name ?? null,
    matches,
    saved: mine.length,
    savedMe: rows.length - mine.length,
    last: last ? {
      name: last.name, map: mapTitle(last.map_name), round: last.round_number,
      health: last.health_left, reactionMs: last.reaction_ms,
    } : null,
    closest: mine.length > 0 ? Math.min(...mine.map((row) => row.health_left)) : null,
    people: [...people.values()]
      .sort((left, right) =>
        right.saved + right.savedMe - left.saved - left.savedMe || right.saved - left.saved)
      .slice(0, mostPeople),
    savers: [...savers.values()]
      .sort((left, right) => right.count - left.count)
      .slice(0, mostPeople),
  };
}

/** Who saved whom in the player's own matches; an uploaded copy of a match counts once. */
async function querySaves(userId: string) {
  const { rows } = await planned.query(
    `WITH own AS (
       SELECT provider_user_id AS steam_id FROM provider_accounts
       WHERE user_id = $1 AND provider = 'steam'
         AND (linkage_status = 'verified' OR verified_at IS NOT NULL)
     ), parses AS (
       SELECT DISTINCT ON (parsed.demo_sha256)
              parsed.id, parsed.map_name, parsed.parsed_at, own.steam_id,
              player.player_name
       FROM faceit_demo_parses parsed
       JOIN faceit_demo_players player ON player.parse_id = parsed.id
       JOIN own ON own.steam_id = player.steam_id
       WHERE parsed.user_id = $1 AND parsed.saves_known
       ORDER BY parsed.demo_sha256, parsed.parsed_at DESC
     )
     SELECT (SELECT COUNT(*) FROM parses)::int AS matches,
            parses.player_name AS own_name, save.saver_steam_id = parses.steam_id AS mine,
            mate.steam_id AS mate, mate.player_name AS name, parses.map_name,
            save.round_number, save.health_left, save.reaction_ms, parses.parsed_at
     FROM parses
     LEFT JOIN faceit_demo_saves save
       ON save.parse_id = parses.id
      AND parses.steam_id IN (save.saver_steam_id, save.saved_steam_id)
     LEFT JOIN faceit_demo_players mate
       ON mate.parse_id = parses.id
      AND mate.steam_id = CASE WHEN save.saver_steam_id = parses.steam_id
                               THEN save.saved_steam_id ELSE save.saver_steam_id END
     ORDER BY parses.parsed_at DESC, parses.id, save.round_number DESC, save.event_index DESC`,
    [userId],
  );
  type Row = SaveRow & { parsed_at: Date };
  return {
    matches: (rows[0]?.matches ?? 0) as number,
    saves: (rows as Array<Row & { mate: string | null }>).filter((row): row is Row => row.mate !== null),
  };
}

export const listSaveRows = async (userId: string) => (await querySaves(userId)).saves;

export async function getSaves(userId: string): Promise<Saves> {
  const { matches, saves } = await querySaves(userId);
  return countSaves(matches, saves);
}
