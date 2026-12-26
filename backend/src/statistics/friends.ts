import { planned } from "../db/pool.js";
import { kastPercent, nishonRating, type MatchTotals } from "../highlights/playerRating.js";

const mostFriends = 10;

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
/** One of the two, over all their analysed matches. */
export type Player = {
  name: string | null;
  matches: number;
  /** 1 to 5, by the rating. */
  level: number;
  /** In how many of the rows they are ahead. */
  score: number;
};
export type Friend = {
  steamId: string;
  name: string | null;
  /** Together on one side, and how many of those were won. */
  matches: number;
  wins: number;
  comparison: { you: Player; friend: Player; rows: ComparisonRow[] };
};

/** One player's totals in one match. */
export type SharedMatchRow = {
  steam_id: string;
  player_name: string | null;
  is_own: boolean;
  /** On the same side as the user in this match. */
  together: boolean;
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

function shown(totals: Totals, matches: number): Record<ComparedMetric, number | null> {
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
    clutches: Math.round(totals.clutches / matches * 100) / 100,
  };
}

/** The rating each level above the first begins at; 1.00 is an average game. */
const levelsFrom = [0.8, 0.95, 1.1, 1.3];
export const levelOf = (rating: number): number =>
  1 + levelsFrom.filter((from) => rating >= from).length;

export function compare(own: SharedMatchRow[], theirs: SharedMatchRow[]) {
  const you = shown(sum(own), own.length);
  const friend = shown(sum(theirs), theirs.length);
  const rows = comparedMetrics.map((metric): ComparisonRow => {
    const [left, right] = [you[metric], friend[metric]];
    const winner = left === null || right === null || left === right
      ? null
      : left > right ? "you" : "friend";
    return { metric, you: left, friend: right, winner };
  });
  const player = (side: "you" | "friend", matches: SharedMatchRow[], rating: number | null) => ({
    name: matches[0].player_name,
    matches: matches.length,
    level: levelOf(rating ?? 0),
    score: rows.filter((row) => row.winner === side).length,
  });
  return {
    you: player("you", own, you.rating),
    friend: player("friend", theirs, friend.rating),
    rows,
  };
}

/** The rows come with the latest match first. */
export function groupFriends(rows: SharedMatchRow[]): Friend[] {
  const own = rows.filter((row) => row.is_own);
  if (own.length === 0) return [];
  const byFriend = new Map<string, SharedMatchRow[]>();
  for (const row of rows) {
    if (row.is_own) continue;
    byFriend.set(row.steam_id, [...(byFriend.get(row.steam_id) ?? []), row]);
  }
  return [...byFriend].map(([steamId, theirs]): Friend => {
    const together = theirs.filter((row) => row.together);
    return {
      steamId,
      name: theirs[0].player_name,
      matches: together.length,
      wins: together
        .filter((row) => row.rounds_won !== null && row.rounds_won * 2 > row.round_count).length,
      comparison: compare(own, theirs),
    };
  }).filter((friend) => friend.matches > 0)
    .sort((left, right) => right.matches - left.matches)
    .slice(0, mostFriends);
}

/**
 * People the user played with on the same side, each with all their matches
 * Nishon knows: those of the user, and those of the friend's own account.
 */
export async function listFriends(userId: string): Promise<Friend[]> {
  const { rows } = await planned.query(
    `WITH accounts AS (
       SELECT account.user_id, account.provider_user_id AS steam_id
       FROM provider_accounts account
       JOIN users ON users.id = account.user_id AND users.blocked_at IS NULL
       WHERE account.provider = 'steam'
         AND (account.linkage_status = 'verified' OR account.verified_at IS NOT NULL)
     ), mine AS (
       SELECT DISTINCT ON (parsed.demo_sha256)
              parsed.demo_sha256, player.parse_id, player.steam_id, player.team_number
       FROM faceit_demo_parses parsed
       JOIN accounts ON accounts.user_id = parsed.user_id
       JOIN faceit_demo_players player
         ON player.parse_id = parsed.id AND player.steam_id = accounts.steam_id
       WHERE parsed.user_id = $1
       ORDER BY parsed.demo_sha256, parsed.parsed_at DESC
     ), people AS (
       SELECT player.steam_id, player.steam_id = mine.steam_id AS is_own
       FROM mine
       JOIN faceit_demo_players player
         ON player.parse_id = mine.parse_id AND player.team_number = mine.team_number
       GROUP BY player.steam_id, player.steam_id = mine.steam_id
       ORDER BY is_own DESC, COUNT(*) DESC, player.steam_id
       LIMIT $2
     ), games AS (
       SELECT DISTINCT ON (people.steam_id, parsed.demo_sha256)
              people.steam_id, people.is_own, parsed.id AS parse_id, parsed.parsed_at,
              parsed.round_count,
              COALESCE(mine.team_number = player.team_number, FALSE) AS together
       FROM people
       LEFT JOIN accounts ON accounts.steam_id = people.steam_id
       JOIN faceit_demo_parses parsed
         ON parsed.user_id = $1 OR parsed.user_id = accounts.user_id
       JOIN faceit_demo_players player
         ON player.parse_id = parsed.id AND player.steam_id = people.steam_id
       LEFT JOIN mine ON mine.demo_sha256 = parsed.demo_sha256
       ORDER BY people.steam_id, parsed.demo_sha256, parsed.parsed_at DESC
     ), kills AS (
       SELECT kill.parse_id, kill.killer_steam_id, kill.is_headshot, kill.round_number,
              ROW_NUMBER() OVER (
                PARTITION BY kill.parse_id, kill.round_number
                ORDER BY kill.tick, kill.event_index
              ) AS place
       FROM faceit_demo_kill_events kill
       WHERE kill.parse_id IN (SELECT parse_id FROM games)
         AND kill.killer_team <> kill.victim_team
     ), shots AS (
       SELECT parse_id, killer_steam_id AS steam_id,
              COUNT(*) FILTER (WHERE is_headshot) AS headshots,
              COUNT(*) FILTER (WHERE place = 1 AND round_number IS NOT NULL) AS openings
       FROM kills GROUP BY parse_id, killer_steam_id
     ), clutches AS (
       SELECT parse_id, player_steam_id AS steam_id, COUNT(*) AS won
       FROM faceit_demo_moments
       WHERE parse_id IN (SELECT parse_id FROM games) AND moment_type LIKE 'clutch%'
       GROUP BY parse_id, player_steam_id
     )
     SELECT games.steam_id, player.player_name, games.is_own, games.together,
            games.round_count, player.rounds_won, player.kills, player.deaths,
            player.assists, player.damage, player.kast_rounds,
            COALESCE(shots.headshots, 0)::int AS headshots,
            COALESCE(shots.openings, 0)::int AS openings,
            COALESCE(clutches.won, 0)::int AS clutches
     FROM games
     JOIN faceit_demo_players player
       ON player.parse_id = games.parse_id AND player.steam_id = games.steam_id
     LEFT JOIN shots ON shots.parse_id = games.parse_id AND shots.steam_id = games.steam_id
     LEFT JOIN clutches
       ON clutches.parse_id = games.parse_id AND clutches.steam_id = games.steam_id
     WHERE player.kills IS NOT NULL AND player.deaths IS NOT NULL
       AND player.damage IS NOT NULL AND player.assists IS NOT NULL
       AND player.kast_rounds IS NOT NULL
     ORDER BY games.parsed_at DESC, games.parse_id, games.steam_id`,
    [userId, mostFriends + 1],
  );
  return groupFriends(rows as SharedMatchRow[]);
}
