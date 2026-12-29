import { planned, pool } from "../db/pool.js";
import { mapTitle } from "../highlights/momentText.js";
import { kastPercent } from "../highlights/playerRating.js";
import {
  drillKinds, peppersOf, peppersPerDrill,
  type Advice, type Coach, type Drill, type DrillKind, type Fault, type Mistake, type Praise,
} from "./coachText.js";

/** Later matches say more about a player than old ones. */
const countedMatches = 30;
const usualOver = 5;

export type CoachMatch = {
  matchId: string;
  map: string | null;
  playedAt: Date;
  rounds: number;
  kills: number;
  deaths: number;
  damage: number | null;
  kastRounds: number | null;
  headshots: number;
  /** Kills with a sniper rifle, where the head hardly matters. */
  sniperKills: number;
  /** Deaths by an enemy's hand, and those a teammate answered in time. */
  shotDeaths: number;
  answered: number | null;
  firstKills: number[];
  firstDeaths: number;
  bestRound: { round: number; kills: number } | null;
  /** Deaths no teammate answered, in rounds the team lost. */
  costly: Array<{
    round: number;
    /** Nobody of either team had died yet. */
    first: boolean;
    /** Alive before it; null unless ten people played. */
    mates: number | null;
    enemies: number | null;
  }>;
};

/** The number a drill is about; null when the match does not tell it. */
export function measure(kind: DrillKind, match: CoachMatch): number | null {
  switch (kind) {
    case "together":
      return match.answered === null || match.shotDeaths < 3
        ? null : Math.round(match.answered / match.shotDeaths * 100);
    case "opening":
      return match.firstDeaths;
    case "headshot":
      return match.kills < 8 || match.sniperKills * 5 >= match.kills * 2
        ? null : Math.round(match.headshots / match.kills * 100);
    case "damage":
      return match.damage === null ? null : Math.round(match.damage / match.rounds);
    case "useful":
      return kastPercent({ ...match, assists: null });
  }
}

// Where Qoplon starts to worry, and how fast: both are our own choice, so the
// words never compare the player with other people.
export const worry: Record<DrillKind, { from: number; step: number }> = {
  together: { from: 20, step: 10 },
  opening: { from: 2, step: 1.5 },
  headshot: { from: 35, step: 12 },
  damage: { from: 70, step: 15 },
  useful: { from: 68, step: 10 },
};
export const isMet = (kind: DrillKind, value: number, goal: number) =>
  kind === "opening" ? value <= goal : value >= goal;

export function usual(kind: DrillKind, matches: CoachMatch[]): number | null {
  const values = matches.map((match) => measure(kind, match))
    .filter((value) => value !== null).slice(0, usualOver);
  return values.length === 0
    ? null : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** A little better than the player usually is, so that it can be reached. */
export function goalOf(kind: DrillKind, matches: CoachMatch[]): number {
  const now = usual(kind, matches);
  const between = (value: number, least: number, most: number) =>
    Math.max(least, Math.min(most, value));
  switch (kind) {
    case "together": return between((now ?? 0) + 5, 25, 35);
    case "opening": return 1;
    case "headshot": return between((now ?? 0) + 5, 30, 55);
    case "damage": return between((now ?? 0) + 5, 60, 95);
    case "useful": return between((now ?? 0) + 4, 60, 80);
  }
}

function praiseOf(match: CoachMatch, previous: CoachMatch | undefined): Praise[] {
  const damage = measure("damage", match);
  const useful = measure("useful", match);
  const found: Array<Praise | null> = [
    previous && previous.firstDeaths >= 2 && match.firstDeaths === 0
      ? { kind: "safe", map: previous.map, before: previous.firstDeaths } : null,
    match.firstKills.length >= 3 ? { kind: "entry", rounds: match.firstKills } : null,
    damage !== null && damage >= 90 ? { kind: "damage", value: damage } : null,
    match.kills >= 8 && match.headshots * 2 >= match.kills
      ? { kind: "headshot", kills: match.kills, headshots: match.headshots } : null,
    useful !== null && useful >= 75 ? { kind: "useful", value: useful } : null,
    match.bestRound ? { kind: "round", ...match.bestRound } : null,
    { kind: "alive", rounds: Math.max(0, match.rounds - match.deaths) },
  ];
  const praise = found.filter((item) => item !== null);
  // A single good round is only worth a word when there is nothing bigger.
  const big = praise.filter((item) => item.kind !== "round" && item.kind !== "alive");
  return big.length > 0 ? big.slice(0, 2) : praise.slice(0, 1);
}

/** Rounds that were lost with the player's death: ahead in numbers, or the first to fall. */
function mistakesOf(match: CoachMatch): Mistake[] {
  return match.costly.flatMap(({ round, first, mates, enemies }): Mistake[] =>
    mates !== null && enemies !== null && mates > enemies
      ? [{ kind: "ahead", round, mates, enemies }]
      : first ? [{ kind: "first", round }] : [])
    .sort((left, right) => Number(right.kind === "ahead") - Number(left.kind === "ahead"))
    .slice(0, 3)
    .sort((left, right) => left.round - right.round);
}

/** Matches come with the latest first; each is judged by what came before it. */
export function adviceFor(matches: CoachMatch[], index: number): Advice {
  const match = matches[index];
  const previous = matches[index + 1];
  // A short match proves nothing.
  const worst = match.rounds < 10 ? undefined : drillKinds
    .map((kind) => ({ kind, value: measure(kind, match) }))
    .flatMap(({ kind, value }) => {
      if (value === null) return [];
      const { from, step } = worry[kind];
      const gap = (kind === "opening" ? value - from : from - value) / step;
      return gap > 0 ? [{ kind, value, gap }] : [];
    })
    .sort((left, right) => right.gap - left.gap)[0];
  const before = worst && previous ? measure(worst.kind, previous) : null;
  const fault: Fault | null = worst ? {
    kind: worst.kind,
    value: worst.value,
    goal: goalOf(worst.kind, matches),
    answered: match.answered ?? 0,
    deaths: match.shotDeaths,
    previous: before === null ? null : { map: previous.map, value: before },
  } : null;
  const praise = praiseOf(match, previous)
    // Never praise and blame the same number.
    .filter((item) => !(item.kind === "safe" && fault?.kind === "opening") && item.kind !== fault?.kind);
  return { praise, fault, mistakes: mistakesOf(match) };
}

type DrillRow = {
  id: string; kind: DrillKind; goal: number; before_value: number | null;
  started_at: Date; finished_at: Date | null;
};

export function drillOf(row: DrillRow, matches: CoachMatch[]): Drill {
  const results: Drill["results"] = [];
  for (const match of [...matches].reverse()) {
    if (match.playedAt <= row.started_at) continue;
    if (row.finished_at && match.playedAt > row.finished_at) continue;
    const value = measure(row.kind, match);
    // A match that cannot show the number neither helps nor harms.
    if (value === null || match.rounds < 10) continue;
    results.push({
      matchId: match.matchId, map: match.map, value, met: isMet(row.kind, value, row.goal),
    });
    if (results.filter((result) => result.met).length === peppersPerDrill) break;
  }
  const drill = {
    kind: row.kind, goal: row.goal, before: row.before_value, results,
    finished: row.finished_at !== null,
  };
  return { ...drill, finished: drill.finished || peppersOf(drill) === peppersPerDrill };
}

export async function listMatches(userId: string, limit = countedMatches): Promise<CoachMatch[]> {
  const { rows } = await planned.query(
    `WITH own AS (
       SELECT provider_user_id AS steam_id FROM provider_accounts
       WHERE user_id = $1 AND provider = 'steam'
         AND (linkage_status = 'verified' OR verified_at IS NOT NULL)
     ), copies AS (
       -- An uploaded copy of a match counts once.
       SELECT DISTINCT ON (parsed.demo_sha256)
              parsed.id, parsed.map_name, parsed.round_count, parsed.tick_rate,
              job.provider_match_id, own.steam_id,
              COALESCE(game.finished_at, parsed.parsed_at) AS played_at,
              player.kills, player.deaths, player.damage, player.kast_rounds
       FROM faceit_demo_parses parsed
       JOIN highlight_jobs job ON job.id = parsed.highlight_job_id
       JOIN matches game ON game.id = job.match_id
       JOIN faceit_demo_players player ON player.parse_id = parsed.id
       JOIN own ON own.steam_id = player.steam_id
       WHERE parsed.user_id = $1 AND parsed.round_count > 0
         AND player.kills IS NOT NULL AND player.deaths IS NOT NULL
       ORDER BY parsed.demo_sha256, parsed.parsed_at DESC
     ), parses AS (
       SELECT * FROM copies ORDER BY played_at DESC, id LIMIT $2
     ), fights AS (
       SELECT kill.*, parses.steam_id AS me, parses.tick_rate,
              ROW_NUMBER() OVER (PARTITION BY kill.parse_id, kill.round_number
                                 ORDER BY kill.tick, kill.event_index) AS place
       FROM parses JOIN faceit_demo_kill_events kill ON kill.parse_id = parses.id
       WHERE kill.round_number IS NOT NULL AND kill.killer_team <> kill.victim_team
     ), shots AS (
       SELECT parse_id, COUNT(*) FILTER (WHERE is_headshot)::int AS headshots,
              COUNT(*) FILTER (WHERE weapon ~* 'awp|ssg08|scar20|g3sg1')::int AS sniper_kills,
              COALESCE(array_agg(round_number::int ORDER BY round_number)
                FILTER (WHERE place = 1), '{}') AS first_kills
       FROM fights WHERE killer_steam_id = me GROUP BY parse_id
     ), falls AS (
       SELECT fall.parse_id, COUNT(*)::int AS shot_deaths,
              COUNT(*) FILTER (WHERE fall.place = 1)::int AS first_deaths,
              COUNT(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM faceit_demo_kill_events answer
                WHERE answer.parse_id = fall.parse_id
                  AND answer.round_number = fall.round_number
                  AND answer.victim_steam_id = fall.killer_steam_id
                  AND answer.killer_team = fall.victim_team
             AND answer.victim_team = fall.killer_team
                  AND answer.tick BETWEEN fall.tick AND fall.tick + 5 * fall.tick_rate
              ))::int AS answered
       FROM fights fall
       -- The bomb has nobody to answer to.
       WHERE fall.victim_steam_id = me AND COALESCE(fall.weapon, '') !~* 'c4'
       GROUP BY fall.parse_id
     ), best AS (
       SELECT DISTINCT ON (parse_id) parse_id, round_number::int AS round, COUNT(*)::int AS kills
       FROM fights WHERE killer_steam_id = me
       GROUP BY parse_id, round_number ORDER BY parse_id, COUNT(*) DESC, round_number
     ), costly AS (
       SELECT fall.parse_id, json_agg(json_build_object(
                'round', fall.round_number, 'first', dead.mates + dead.enemies = 0,
                'mates', CASE WHEN people.count = 10 THEN 5 - dead.mates END,
                'enemies', CASE WHEN people.count = 10 THEN 5 - dead.enemies END
              ) ORDER BY fall.round_number) AS list
       FROM fights fall
       JOIN faceit_demo_rounds round
         ON round.parse_id = fall.parse_id AND round.round_number = fall.round_number
        AND round.winner_team = fall.killer_team
       CROSS JOIN LATERAL (
         SELECT COUNT(*) FROM faceit_demo_players player WHERE player.parse_id = fall.parse_id
       ) people
       CROSS JOIN LATERAL (
         SELECT COUNT(*) FILTER (WHERE earlier.victim_team = fall.victim_team) AS mates,
                COUNT(*) FILTER (WHERE earlier.victim_team = fall.killer_team) AS enemies
         FROM faceit_demo_kill_events earlier
         WHERE earlier.parse_id = fall.parse_id AND earlier.round_number = fall.round_number
           AND (earlier.tick, earlier.event_index) < (fall.tick, fall.event_index)
       ) dead
       WHERE fall.victim_steam_id = fall.me AND COALESCE(fall.weapon, '') !~* 'c4'
         AND fall.tick_rate IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM faceit_demo_kill_events answer
           WHERE answer.parse_id = fall.parse_id AND answer.round_number = fall.round_number
             AND answer.victim_steam_id = fall.killer_steam_id
             AND answer.killer_team = fall.victim_team
             AND answer.victim_team = fall.killer_team
             AND answer.tick BETWEEN fall.tick AND fall.tick + 5 * fall.tick_rate
         )
       GROUP BY fall.parse_id
     )
     SELECT parses.*, COALESCE(shots.headshots, 0) AS headshots,
            COALESCE(shots.sniper_kills, 0) AS sniper_kills,
            COALESCE(shots.first_kills, '{}') AS first_kills,
            COALESCE(falls.shot_deaths, 0) AS shot_deaths,
            COALESCE(falls.first_deaths, 0) AS first_deaths,
            COALESCE(falls.answered, 0) AS answered,
            COALESCE(costly.list, '[]') AS costly,
            best.round AS best_round, best.kills AS best_kills
     FROM parses
     LEFT JOIN shots ON shots.parse_id = parses.id
     LEFT JOIN falls ON falls.parse_id = parses.id
     LEFT JOIN best ON best.parse_id = parses.id
     LEFT JOIN costly ON costly.parse_id = parses.id
     ORDER BY parses.played_at DESC, parses.id`,
    [userId, limit],
  );
  return rows.map((row) => ({
    matchId: row.provider_match_id,
    map: mapTitle(row.map_name),
    playedAt: row.played_at,
    rounds: row.round_count,
    kills: row.kills,
    deaths: row.deaths,
    damage: row.damage,
    kastRounds: row.kast_rounds,
    headshots: row.headshots,
    sniperKills: row.sniper_kills,
    shotDeaths: row.shot_deaths,
    // Without the clock nobody knows what was in time.
    answered: row.tick_rate === null ? null : row.answered,
    firstKills: row.first_kills,
    firstDeaths: row.first_deaths,
    bestRound: row.best_round === null ? null : { round: row.best_round, kills: row.best_kills },
    costly: row.costly,
  }));
}

export async function getCoach(userId: string): Promise<Coach> {
  const [matches, drills] = await Promise.all([
    listMatches(userId),
    pool.query<DrillRow>(
      "SELECT * FROM coach_drills WHERE user_id = $1 ORDER BY id DESC LIMIT 1", [userId],
    ),
  ]);
  const row = drills.rows[0];
  const drill = row ? drillOf(row, matches) : null;
  if (row && !row.finished_at && drill?.finished) {
    await pool.query(
      "UPDATE coach_drills SET finished_at = NOW() WHERE id = $1 AND finished_at IS NULL", [row.id],
    );
  }
  return {
    matches: Object.fromEntries(
      matches.map((match, index) => [match.matchId, adviceFor(matches, index)]),
    ),
    drill,
    goals: matches.length === 0
      ? {} : Object.fromEntries(drillKinds.map((kind) => [kind, goalOf(kind, matches)])),
  };
}

/** Starts a drill in place of the current one; null only stops it. */
export async function startDrill(userId: string, kind: DrillKind | null): Promise<Coach> {
  // One that has just been completed must not be thrown away.
  const { drill } = await getCoach(userId);
  if (kind === null || !drill || drill.finished || drill.kind !== kind) {
    const matches = kind === null ? [] : await listMatches(userId);
    await pool.query("DELETE FROM coach_drills WHERE user_id = $1 AND finished_at IS NULL", [userId]);
    if (kind !== null && matches.length > 0) {
      await pool.query(
        `INSERT INTO coach_drills (user_id, kind, goal, before_value) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id) WHERE finished_at IS NULL DO NOTHING`,
        [userId, kind, goalOf(kind, matches), usual(kind, matches)],
      );
    }
  }
  return getCoach(userId);
}
