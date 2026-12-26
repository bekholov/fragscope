import { planned } from "../db/pool.js";
import { kastPercent, nishonRating, type MatchTotals } from "../highlights/playerRating.js";

/** Fewer matches together say nothing about who plays better. */
export const matchesToCompare = 3;
const mostCompared = 10;
const mostWaiting = 5;

export const comparedMetrics = [
  "rating", "adr", "kd", "kast", "headshots", "openings", "clutches",
] as const;
export type ComparedMetric = (typeof comparedMetrics)[number];

export type ComparisonRow = {
  metric: ComparedMetric;
  /** Rounded as they are shown, so equal numbers never have a winner. */
  you: number | null;
  friend: number | null;
  winner: "you" | "friend" | null;
};
export type Friend = {
  steamId: string;
  name: string | null;
  matches: number;
  wins: number;
  /** Null until there are enough matches together. */
  comparison: { yourName: string | null; you: number; friend: number; rows: ComparisonRow[] } | null;
};

/** One player's totals in one match the user played on the same side. */
export type SharedMatchRow = {
  parse_id: string;
  steam_id: string;
  player_name: string | null;
  is_own: boolean;
  round_count: number;
  rounds_won: number | null;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  kast_rounds: number;
  headshots: number;
  openings: number;
  clutches: number;
};

type Totals = MatchTotals & {
  assists: number; damage: number; kastRounds: number;
  headshots: number; openings: number; clutches: number;
};

function sum(rows: SharedMatchRow[]): Totals {
  const add = (read: (row: SharedMatchRow) => number) =>
    rows.reduce((total, row) => total + read(row), 0);
  return {
    rounds: add((row) => row.round_count),
    kills: add((row) => row.kills),
    deaths: add((row) => row.deaths),
    assists: add((row) => row.assists),
    damage: add((row) => row.damage),
    kastRounds: add((row) => row.kast_rounds),
    headshots: add((row) => row.headshots),
    openings: add((row) => row.openings),
    clutches: add((row) => row.clutches),
  };
}

function shown(totals: Totals): Record<ComparedMetric, number | null> {
  const { rounds, kills, deaths } = totals;
  const share = (part: number, whole: number) =>
    whole > 0 ? Math.round(part / whole * 100) : null;
  return {
    rating: nishonRating(totals),
    adr: rounds > 0 ? Math.round(totals.damage / rounds * 10) / 10 : null,
    kd: Math.round(kills / Math.max(1, deaths) * 100) / 100,
    kast: kastPercent(totals),
    headshots: share(totals.headshots, kills),
    openings: share(totals.openings, rounds),
    clutches: totals.clutches,
  };
}

export function compare(own: SharedMatchRow[], theirs: SharedMatchRow[]) {
  const you = shown(sum(own));
  const friend = shown(sum(theirs));
  const rows = comparedMetrics.map((metric): ComparisonRow => {
    const [left, right] = [you[metric], friend[metric]];
    const winner = left === null || right === null || left === right
      ? null
      : left > right ? "you" : "friend";
    return { metric, you: left, friend: right, winner };
  });
  return {
    yourName: own[0]?.player_name ?? null,
    you: rows.filter((row) => row.winner === "you").length,
    friend: rows.filter((row) => row.winner === "friend").length,
    rows,
  };
}

/** The rows come with the latest match first. */
export function groupFriends(rows: SharedMatchRow[]): Friend[] {
  const own = new Map(rows.filter((row) => row.is_own).map((row) => [row.parse_id, row]));
  const byFriend = new Map<string, SharedMatchRow[]>();
  for (const row of rows) {
    if (row.is_own || !own.has(row.parse_id)) continue;
    byFriend.set(row.steam_id, [...(byFriend.get(row.steam_id) ?? []), row]);
  }
  const friends = [...byFriend].map(([steamId, theirs]): Friend => ({
    steamId,
    name: theirs[0].player_name,
    matches: theirs.length,
    wins: theirs.filter((row) => row.rounds_won !== null && row.rounds_won * 2 > row.round_count).length,
    comparison: theirs.length < matchesToCompare
      ? null
      : compare(theirs.map((row) => own.get(row.parse_id)!), theirs),
  })).sort((left, right) => right.matches - left.matches);
  return [
    ...friends.filter((friend) => friend.comparison).slice(0, mostCompared),
    ...friends.filter((friend) => !friend.comparison).slice(0, mostWaiting),
  ];
}

/** People the user played with on the same side in analysed matches. */
export async function listFriends(userId: string): Promise<Friend[]> {
  const { rows } = await planned.query(
    `WITH mine AS (
       SELECT DISTINCT ON (parsed.demo_sha256)
              parsed.id AS parse_id, parsed.parsed_at, parsed.round_count,
              player.steam_id, player.team_number
       FROM faceit_demo_parses parsed
       JOIN faceit_demo_players player ON player.parse_id = parsed.id
       JOIN provider_accounts account
         ON account.user_id = parsed.user_id
        AND account.provider = 'steam'
        AND (account.linkage_status = 'verified' OR account.verified_at IS NOT NULL)
        AND account.provider_user_id = player.steam_id
       WHERE parsed.user_id = $1
       ORDER BY parsed.demo_sha256, parsed.parsed_at DESC
     ), kills AS (
       SELECT kill.parse_id, kill.killer_steam_id, kill.is_headshot, kill.round_number,
              ROW_NUMBER() OVER (
                PARTITION BY kill.parse_id, kill.round_number
                ORDER BY kill.tick, kill.event_index
              ) AS place
       FROM faceit_demo_kill_events kill
       JOIN mine ON mine.parse_id = kill.parse_id
       WHERE kill.killer_team <> kill.victim_team
     ), shots AS (
       SELECT parse_id, killer_steam_id AS steam_id,
              COUNT(*) FILTER (WHERE is_headshot) AS headshots,
              COUNT(*) FILTER (WHERE place = 1 AND round_number IS NOT NULL) AS openings
       FROM kills GROUP BY parse_id, killer_steam_id
     ), clutches AS (
       SELECT moment.parse_id, moment.player_steam_id AS steam_id, COUNT(*) AS won
       FROM faceit_demo_moments moment
       JOIN mine ON mine.parse_id = moment.parse_id
       WHERE moment.moment_type LIKE 'clutch%'
       GROUP BY moment.parse_id, moment.player_steam_id
     )
     SELECT mine.parse_id, player.steam_id, player.player_name,
            player.steam_id = mine.steam_id AS is_own,
            mine.round_count, player.rounds_won, player.kills, player.deaths,
            player.assists, player.damage, player.kast_rounds,
            COALESCE(shots.headshots, 0)::int AS headshots,
            COALESCE(shots.openings, 0)::int AS openings,
            COALESCE(clutches.won, 0)::int AS clutches
     FROM mine
     JOIN faceit_demo_players player
       ON player.parse_id = mine.parse_id AND player.team_number = mine.team_number
     LEFT JOIN shots ON shots.parse_id = mine.parse_id AND shots.steam_id = player.steam_id
     LEFT JOIN clutches
       ON clutches.parse_id = mine.parse_id AND clutches.steam_id = player.steam_id
     WHERE player.kills IS NOT NULL AND player.deaths IS NOT NULL
       AND player.damage IS NOT NULL AND player.assists IS NOT NULL
       AND player.kast_rounds IS NOT NULL
     ORDER BY mine.parsed_at DESC, mine.parse_id, player.steam_id`,
    [userId],
  );
  return groupFriends(rows as SharedMatchRow[]);
}
