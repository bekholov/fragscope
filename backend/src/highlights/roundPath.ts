import { planned } from "../db/pool.js";

type Side = "CT" | "TERRORIST";

export type RoundShot = { weapon: string | null; headshot: boolean };

/** What one round was for the player. */
export type RoundStep = {
  kills: number;
  died: boolean;
  /** Null when the demo does not tell the winner or the player's side. */
  won: boolean | null;
  side: "ct" | "t" | null;
  /** The player's kills in order. */
  shots: RoundShot[];
};

export type RoundRow = {
  round: number;
  winner: Side | null;
  /** The player's side, known when they killed or died in the round. */
  side: Side | null;
  kills: number;
  died: boolean;
  shots?: RoundShot[] | null;
};

const other = (side: Side): Side => side === "CT" ? "TERRORIST" : "CT";

/**
 * Only fights name the player's side. A quiet round takes the side of the
 * rounds around it; where the teams swapped inside a quiet stretch, the swap
 * goes to the place that agrees with the rounds the team is known to have won.
 */
function sidesOf(rows: RoundRow[], roundsWon: number | null): Array<Side | null> {
  const sides = rows.map((row) => row.side);
  const wins = (list: Array<Side | null>) =>
    list.filter((side, index) => side !== null && side === rows[index].winner).length;
  const swaps: Array<{ from: number; to: number; before: Side }> = [];
  const fought = new Set(rows.flatMap((row) => row.side ?? []));
  // Before the first fight or after the last one only the score can confirm it.
  const fillEdge = (side: Side | null, from: number, to: number, leading: boolean) => {
    const swapAt = rows.findIndex((row) => row.round === 13);
    const crosses = fought.size === 1 &&
      (leading ? swapAt > from && swapAt <= to : swapAt >= from && swapAt < to);
    for (let index = from; index < to; index += 1) {
      const beyond = crosses && (leading ? index < swapAt : index >= swapAt);
      sides[index] = side && beyond ? other(side) : side;
    }
  };
  let last = -1;
  for (let index = 0; index <= rows.length; index += 1) {
    const side = index < rows.length ? rows[index].side : null;
    if (index < rows.length && !side) continue;
    const before = last < 0 ? null : rows[last].side;
    if (before && side && before !== side && index - last > 1) {
      swaps.push({ from: last + 1, to: index, before });
    } else if (before && side) {
      sides.fill(side, last + 1, index);
    } else if (roundsWon !== null) {
      fillEdge(before ?? side, last + 1, index, before === null);
    }
    last = index;
  }
  for (const { from, to, before } of swaps) {
    const options = Array.from({ length: to - from + 1 }, (_, step) => {
      const list = [...sides];
      list.fill(before, from, from + step);
      list.fill(other(before), from + step, to);
      return { list, swapAt: from + step };
    });
    // The teams swap after round 12; any other place needs the score to prove it.
    const usual = options.find(({ swapAt }) => rows[swapAt]?.round === 13);
    const fits = swaps.length === 1 && roundsWon !== null
      ? options.filter(({ list }) => wins(list) === roundsWon)
      : options;
    const pick = usual && fits.includes(usual) ? usual : fits.length === 1 ? fits[0] : null;
    if (pick) sides.splice(0, sides.length, ...pick.list);
  }
  // A guess that disagrees with the score is no better than not knowing.
  const complete = sides.every(Boolean) && rows.every((row) => row.winner);
  return complete && roundsWon !== null && wins(sides) !== roundsWon
    ? rows.map((row) => row.side)
    : sides;
}

export function roundPath(rows: RoundRow[], roundsWon: number | null): RoundStep[] {
  const sides = sidesOf(rows, roundsWon);
  return rows.map((row, index) => {
    const side = sides[index];
    return {
      kills: row.kills,
      died: row.died,
      won: side && row.winner ? side === row.winner : null,
      side: side === "CT" ? "ct" : side === "TERRORIST" ? "t" : null,
      shots: row.shots ?? [],
    };
  });
}

/** Every parsed match of the user, by parse id. */
export async function listRoundRows(userId: string): Promise<Map<string, RoundRow[]>> {
  const found = await planned.query(
    `SELECT rounds.parse_id,
            json_agg(json_build_object(
              'round', rounds.round_number, 'winner', rounds.winner_team,
              'side', fights.side, 'kills', COALESCE(fights.kills, 0),
              'died', COALESCE(fights.died, FALSE), 'shots', fights.shots
            ) ORDER BY rounds.round_number) AS rounds
     FROM faceit_demo_parses parsed
     JOIN provider_accounts steam
       ON steam.user_id = parsed.user_id
      AND steam.provider = 'steam'
      AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
     JOIN faceit_demo_rounds rounds ON rounds.parse_id = parsed.id
     LEFT JOIN LATERAL (
       SELECT MAX(CASE WHEN kill.killer_steam_id = steam.provider_user_id
                       THEN kill.killer_team ELSE kill.victim_team END) AS side,
              (COUNT(*) FILTER (WHERE kill.killer_steam_id = steam.provider_user_id
                AND kill.killer_team <> kill.victim_team))::int AS kills,
              json_agg(json_build_object(
                'weapon', kill.weapon, 'headshot', kill.is_headshot IS TRUE
              ) ORDER BY kill.tick, kill.event_index)
                FILTER (WHERE kill.killer_steam_id = steam.provider_user_id
                  AND kill.killer_team <> kill.victim_team) AS shots,
              BOOL_OR(kill.victim_steam_id = steam.provider_user_id) AS died
       FROM faceit_demo_kill_events kill
       WHERE kill.parse_id = rounds.parse_id
         AND kill.round_number = rounds.round_number
         AND steam.provider_user_id IN (kill.killer_steam_id, kill.victim_steam_id)
     ) fights ON TRUE
     WHERE parsed.user_id = $1
     GROUP BY rounds.parse_id`,
    [userId],
  );
  return new Map(found.rows.map((row) => [String(row.parse_id), row.rounds as RoundRow[]]));
}
