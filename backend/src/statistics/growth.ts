import { planned } from "../db/pool.js";
import { mapTitle } from "../highlights/momentText.js";
import { kastPercent, nishonRating } from "../highlights/playerRating.js";
import { goalOf, isMet, listMatches, measure, usual, worry, type CoachMatch } from "./coach.js";
import { drillKinds, type DrillKind } from "./coachText.js";
import {
  growthPeriods, matchesForMates, matchesForSkills, matchesForStyle,
  type Change, type Growth, type GrowthPeriod, type Mate, type PeriodGrowth,
  type Plan, type Skill, type Style, type StyleId, type StyleShare, type TrendPoint,
} from "./growthText.js";

/** Two years, so that the last one has something to be compared with. */
const countedDays = 730;
const countedMatches = 200;
const skillMatches = 10;
const styleMatches = 30;
const dayMs = 86_400_000;
/** Tashkent has no summer time. */
const tashkentMs = 5 * 3_600_000;

/** What one player did in one match. */
export type PlayerFacts = {
  steamId: string;
  name: string | null;
  mate: boolean;
  kills: number;
  deaths: number;
  assists: number | null;
  damage: number | null;
  kastRounds: number | null;
  /** Kills to the head, without those of sniper rifles. */
  heads: number;
  snipes: number;
  firstKills: number;
  firstDeaths: number;
  /** Kills that answered a teammate's death in time. */
  avenged: number;
  clutches: number;
};
export type GrowthMatch = {
  map: string | null;
  playedAt: Date;
  rounds: number;
  won: boolean | null;
  me: PlayerFacts;
  others: PlayerFacts[];
  /** Deaths by an enemy's hand and those a teammate answered; null without the clock. */
  shotDeaths: number;
  answered: number | null;
  /** How often the player was the first of the team to die, the second and so on. */
  falls: number[];
  weapons: Array<{ weapon: string; kills: number; heads: number }>;
};

const sum = <T>(list: T[], read: (item: T) => number) =>
  list.reduce((total, item) => total + read(item), 0);
const share = (part: number, whole: number) => whole > 0 ? part / whole * 100 : null;
const round = (value: number | null, digits = 0) =>
  value === null ? null : Math.round(value * 10 ** digits) / 10 ** digits;

type Line = PlayerFacts & { rounds: number };
const mine = (matches: GrowthMatch[]): Line[] =>
  matches.map((match) => ({ ...match.me, rounds: match.rounds }));
const theirs = (matches: GrowthMatch[]): Line[] =>
  matches.flatMap((match) => match.others.map((player) => ({ ...player, rounds: match.rounds })));

const headShare = (lines: Line[]) => {
  const kills = sum(lines, (line) => line.kills - line.snipes);
  return kills < 10 ? null : share(sum(lines, (line) => line.heads), kills);
};
const duelShare = (lines: Line[]) => {
  const duels = sum(lines, (line) => line.firstKills + line.firstDeaths);
  return duels < 5 ? null : share(sum(lines, (line) => line.firstKills), duels);
};
const kastShare = (lines: Line[]) => {
  const known = lines.filter((line) => line.kastRounds !== null);
  return share(sum(known, (line) => line.kastRounds!), sum(known, (line) => line.rounds));
};
const aliveShare = (lines: Line[]) =>
  share(sum(lines, (line) => Math.max(0, line.rounds - line.deaths)), sum(lines, (line) => line.rounds));

// Points for each percent above or below the people played with.
const skillRules = [
  { id: "aim", points: 2, read: headShare },
  { id: "attack", points: 2, read: duelShare },
  { id: "team", points: 3, read: kastShare },
  { id: "patience", points: 3, read: aliveShare },
] as const;

/** 50 is the average of the other players of the same matches. */
export function skillsOf(matches: GrowthMatch[]): Growth["skills"] {
  const latest = matches.slice(0, skillMatches);
  if (latest.length < matchesForSkills) return null;
  const [own, others] = [mine(latest), theirs(latest)];
  return {
    matches: latest.length,
    items: skillRules.map(({ id, points, read }): Skill => {
      const [value, usualValue] = [round(read(own)), round(read(others))];
      return {
        id,
        value,
        usual: usualValue,
        score: value === null || usualValue === null ? null
          : Math.max(3, Math.min(99, Math.round(50 + (value - usualValue) * points))),
      };
    }),
  };
}

// A few made-up average events keep a small count from deciding the style.
const steady = 5;
const styleRules: Array<{ id: StyleId; part: (line: Line) => number; whole: (line: Line) => number }> = [
  { id: "opener", part: (line) => line.firstKills + line.firstDeaths, whole: (line) => line.rounds },
  { id: "marksman", part: (line) => line.snipes, whole: (line) => line.kills },
  { id: "avenger", part: (line) => line.avenged, whole: (line) => line.kills },
  { id: "patient", part: (line) => Math.max(0, line.rounds - line.deaths), whole: (line) => line.rounds },
  { id: "wolf", part: (line) => line.clutches, whole: (line) => line.rounds },
];

/** What the player does more than the people around them. */
export function styleOf(matches: GrowthMatch[]): Style {
  const latest = matches.slice(0, styleMatches);
  if (latest.length < matchesForStyle) return { matches: latest.length, id: null, items: [] };
  const [own, others] = [mine(latest), theirs(latest)];
  const found = styleRules.map(({ id, part, whole }) => {
    const [did, chances] = [sum(own, part), sum(own, whole)];
    const usualShare = (share(sum(others, part), sum(others, whole)) ?? 0) / 100;
    const item: StyleShare = {
      id, value: round(share(did, chances), id === "wolf" ? 1 : 0) ?? 0,
      usual: round(usualShare * 100, id === "wolf" ? 1 : 0) ?? 0,
    };
    return { item, strength: (did + steady) / (chances * usualShare + steady) };
  });
  const best = found.reduce((left, right) => right.strength > left.strength ? right : left);
  return {
    matches: latest.length,
    id: best.strength >= 1.1 ? best.item.id : "even",
    items: found.map(({ item }) => item),
  };
}

export function mondayOf(now: Date): Date {
  const local = Math.floor((now.getTime() + tashkentMs) / dayMs);
  // Day 0 of 1970 was a Thursday.
  return new Date((local - (local + 3) % 7) * dayMs - tashkentMs);
}

/**
 * Three things for the week. They come only from matches before it, so the
 * plan stays the same until the next Monday without being saved anywhere.
 */
export function planOf(matches: CoachMatch[], now: Date): Plan | null {
  const monday = mondayOf(now);
  let start = monday.getTime() - 1;
  let before = matches.filter((match) => match.playedAt.getTime() <= start);
  if (before.length < matchesForSkills) {
    // A newcomer gets the plan as soon as there is something to judge by.
    before = matches.slice(-matchesForSkills);
    if (before.length < matchesForSkills) return null;
    start = Math.max(start, before[0].playedAt.getTime());
  }
  const played = matches.filter((match) => match.playedAt.getTime() > start && match.rounds >= 10);
  const ranked = drillKinds.flatMap((kind) => {
    const value = usual(kind, before);
    const goal = goalOf(kind, before);
    if (value === null || isMet(kind, value, goal)) return [];
    const { from, step } = worry[kind];
    const results = played.map((match) => measure(kind, match)).filter((result) => result !== null);
    return [{
      gap: (kind === "opening" ? value - from : from - value) / step,
      task: {
        kind, value, goal, map: worstMap(kind, before, value),
        played: results.length,
        met: results.filter((result) => isMet(kind, result, goal)).length,
      },
    }];
  }).sort((left, right) => right.gap - left.gap).slice(0, 3);
  return {
    from: monday.toISOString(),
    to: new Date(monday.getTime() + 6 * dayMs).toISOString(),
    tasks: ranked.map(({ task }) => task),
  };
}

function worstMap(kind: DrillKind, matches: CoachMatch[], value: number) {
  const byMap = new Map<string, number[]>();
  for (const match of matches) {
    const result = measure(kind, match);
    if (match.map && result !== null) byMap.set(match.map, [...byMap.get(match.map) ?? [], result]);
  }
  const worse = (left: number, right: number) => kind === "opening" ? left - right : right - left;
  const maps = [...byMap].filter(([, results]) => results.length >= 2)
    .map(([name, results]) => ({ name, value: Math.round(sum(results, (item) => item) / results.length) }))
    .sort((left, right) => worse(right.value, left.value));
  // One map says nothing about which is the hard one.
  return maps.length > 1 && worse(maps[0].value, value) >= worry[kind].step / 2 ? maps[0] : null;
}

function numbersOf(matches: GrowthMatch[]) {
  // The rating needs every part of it, so matches read before those were kept stay out.
  const full = mine(matches).filter((line) =>
    line.assists !== null && line.damage !== null && line.kastRounds !== null);
  const totals = {
    rounds: sum(full, (line) => line.rounds), kills: sum(full, (line) => line.kills),
    deaths: sum(full, (line) => line.deaths), assists: sum(full, (line) => line.assists!),
    damage: sum(full, (line) => line.damage!), kastRounds: sum(full, (line) => line.kastRounds!),
  };
  return {
    rating: nishonRating(totals),
    adr: totals.rounds > 0 ? Math.round(totals.damage / totals.rounds) : null,
    kast: kastPercent(totals),
  };
}

const slices: Record<30 | 90, number> = { 30: 5, 90: 6 };

function trendOf(matches: GrowthMatch[], period: GrowthPeriod, now: Date): TrendPoint[] {
  const slotOf = (at: number): number => {
    if (period === 365) {
      const local = new Date(at + tashkentMs);
      return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - tashkentMs;
    }
    const length = period / slices[period] * dayMs;
    return now.getTime() - (Math.floor(Math.max(0, now.getTime() - at) / length) + 1) * length;
  };
  const bySlot = new Map<number, GrowthMatch[]>();
  for (const match of [...matches].reverse()) {
    const slot = slotOf(match.playedAt.getTime());
    bySlot.set(slot, [...bySlot.get(slot) ?? [], match]);
  }
  return [...bySlot].map(([from, list]) => ({
    from: new Date(from).toISOString(), matches: list.length, ...numbersOf(list),
  })).filter((point) => point.rating !== null);
}

const winShare = (matches: GrowthMatch[]) => {
  const known = matches.filter((match) => match.won !== null);
  return share(known.filter((match) => match.won).length, known.length);
};

function changesOf(now: GrowthMatch[], before: GrowthMatch[]): Change[] {
  if (before.length < matchesForSkills || now.length < matchesForSkills) return [];
  const read = (matches: GrowthMatch[]) => {
    const lines = mine(matches);
    const clocked = matches.filter((match) => match.answered !== null);
    const answered = share(sum(clocked, (match) => match.answered!), sum(clocked, (match) => match.shotDeaths));
    return {
      kd: round(sum(lines, (line) => line.kills) / Math.max(1, sum(lines, (line) => line.deaths)), 2),
      wins: round(winShare(matches)),
      heads: round(headShare(lines)),
      duels: round(duelShare(lines)),
      clutches: round(sum(lines, (line) => line.clutches) / matches.length, 2),
      unanswered: answered === null ? null : 100 - Math.round(answered),
    };
  };
  const [after, earlier] = [read(now), read(before)];
  return (Object.keys(after) as Change["id"][]).flatMap((id) => {
    const [value, was] = [after[id], earlier[id]];
    return value === null || was === null ? [] : [{ id, value, before: was }];
  });
}

export function periodOf(matches: GrowthMatch[], period: GrowthPeriod, now: Date): PeriodGrowth {
  const from = now.getTime() - period * dayMs;
  const inside = matches.filter((match) => match.playedAt.getTime() >= from);
  const before = matches.filter((match) =>
    match.playedAt.getTime() < from && match.playedAt.getTime() >= from - period * dayMs);
  const byMap = new Map<string, GrowthMatch[]>();
  const byWeapon = new Map<string, { kills: number; heads: number }>();
  for (const match of inside) {
    if (match.map) byMap.set(match.map, [...byMap.get(match.map) ?? [], match]);
    for (const { weapon, kills, heads } of match.weapons) {
      const known = byWeapon.get(weapon) ?? { kills: 0, heads: 0 };
      byWeapon.set(weapon, { kills: known.kills + kills, heads: known.heads + heads });
    }
  }
  return {
    matches: inside.length,
    ...numbersOf(inside),
    trend: trendOf(inside, period, now),
    changes: changesOf(inside, before),
    maps: [...byMap].map(([name, list]) => ({
      name, matches: list.length, wins: list.filter((match) => match.won).length,
      rating: numbersOf(list).rating,
    })).sort((left, right) => right.matches - left.matches || left.name.localeCompare(right.name)).slice(0, 8),
    weapons: [...byWeapon].map(([weapon, counts]) => ({ weapon, ...counts }))
      .sort((left, right) => right.kills - left.kills).slice(0, 6),
    falls: Array.from({ length: 5 }, (_, place) => sum(inside, (match) => match.falls[place] ?? 0)),
  };
}

/** Teammates with enough matches both with them and without them. */
export function matesOf(matches: GrowthMatch[]): Mate[] {
  const known = matches.filter((match) => match.won !== null);
  const names = new Map<string, string | null>();
  for (const match of known) {
    for (const { mate, steamId, name } of match.others) {
      if (mate && !names.has(steamId)) names.set(steamId, name);
    }
  }
  return [...names].flatMap(([steamId, name]): Mate[] => {
    const together = known.filter((match) =>
      match.others.some((player) => player.mate && player.steamId === steamId));
    const apart = known.filter((match) => !together.includes(match));
    return together.length < matchesForMates || apart.length < matchesForMates ? [] : [{
      steamId, name, matches: together.length,
      together: round(winShare(together))!, apart: round(winShare(apart))!,
    }];
  }).sort((left, right) => right.matches - left.matches).slice(0, 6);
}

export function growthOf(
  matches: GrowthMatch[], coached: CoachMatch[], locked: boolean, now = new Date(),
): Growth {
  return {
    total: matches.length,
    locked,
    skills: skillsOf(matches),
    style: styleOf(matches),
    mates: matesOf(matches),
    // What Plus sells never leaves the server for anyone else.
    plan: locked ? null : planOf(coached, now),
    periods: locked ? null : Object.fromEntries(
      growthPeriods.map((period) => [period, periodOf(matches, period, now)]),
    ) as Growth["periods"],
  };
}

const weaponKey = (weapon: string) => {
  const name = weapon.toLowerCase().replace(/^weapon_/, "");
  if (/knife|bayonet/.test(name)) return "knife";
  return /inferno|incgrenade/.test(name) ? "molotov" : name;
};

type GameRow = {
  id: string;
  map_name: string | null;
  played_at: Date;
  round_count: number;
  tick_rate: number | null;
  me: string;
  team_number: number | null;
  rounds_won: number | null;
};
type PlayerRow = {
  parse_id: string;
  steam_id: string;
  player_name: string | null;
  team_number: number | null;
  kills: number;
  deaths: number;
  assists: number | null;
  damage: number | null;
  kast_rounds: number | null;
  clutches: number;
};
/** A kill as [round, tick, killer, victim, killer's team, victim's team, weapon, headshot]. */
export type KillRow = [
  number, number, string | null, string | null, string | null, string | null, string | null, boolean | null,
];

const answerSeconds = 5;
const isSnipe = (weapon: string | null) => /awp|ssg08|scar20|g3sg1/i.test(weapon ?? "");

/** One match from its players and its kills in order. */
export function readMatch(game: GameRow, players: PlayerRow[], kills: KillRow[]): GrowthMatch {
  const facts = new Map(players.map((player): [string, PlayerFacts] => [player.steam_id, {
    steamId: player.steam_id,
    name: player.player_name,
    mate: player.team_number !== null && player.team_number === game.team_number,
    kills: player.kills, deaths: player.deaths, assists: player.assists,
    damage: player.damage, kastRounds: player.kast_rounds,
    heads: 0, snipes: 0, firstKills: 0, firstDeaths: 0, avenged: 0, clutches: player.clutches,
  }]));
  const add = (steamId: string | null, field: "heads" | "snipes" | "firstKills" | "firstDeaths" | "avenged") => {
    const player = steamId === null ? undefined : facts.get(steamId);
    if (player) player[field] += 1;
  };
  const weapons = new Map<string, { kills: number; heads: number }>();
  const falls = [0, 0, 0, 0, 0];
  let shotDeaths = 0;
  let answered = 0;

  const byRound = new Map<number, KillRow[]>();
  for (const kill of kills) {
    const list = byRound.get(kill[0]);
    if (list) list.push(kill);
    else byRound.set(kill[0], [kill]);
  }
  for (const events of byRound.values()) {
    const own = events.find((kill) => kill[3] === game.me);
    if (own?.[5]) {
      const place = events.slice(0, events.indexOf(own) + 1).filter((kill) => kill[5] === own[5]).length;
      falls[Math.min(5, place) - 1] += 1;
    }
    const fights = events.filter((kill) => kill[4] && kill[5] && kill[4] !== kill[5]);
    for (const [index, kill] of fights.entries()) {
      const [, tick, killer, victim, killerTeam, victimTeam, weapon, headshot] = kill;
      if (index === 0) {
        add(killer, "firstKills");
        add(victim, "firstDeaths");
      }
      if (isSnipe(weapon)) add(killer, "snipes");
      else if (headshot) add(killer, "heads");
      if (killer === game.me && weapon) {
        const known = weapons.get(weaponKey(weapon)) ?? { kills: 0, heads: 0 };
        weapons.set(weaponKey(weapon), { kills: known.kills + 1, heads: known.heads + Number(headshot === true) });
      }
      const inTime = (death: KillRow, answer: KillRow) =>
        game.tick_rate !== null && !/c4/i.test(death[6] ?? "") &&
        answer[1] >= death[1] && answer[1] - death[1] <= answerSeconds * game.tick_rate;
      if (fights.some((death) => death[2] === victim && death[5] === killerTeam && inTime(death, kill))) {
        add(killer, "avenged");
      }
      // The bomb has nobody to answer to.
      if (victim === game.me && !/c4/i.test(weapon ?? "")) {
        shotDeaths += 1;
        if (fights.some((answer) => answer[3] === killer && answer[4] === victimTeam &&
          answer[1] >= tick && inTime(kill, answer))) answered += 1;
      }
    }
  }
  const list = [...facts.values()];
  return {
    map: mapTitle(game.map_name),
    playedAt: game.played_at,
    rounds: game.round_count,
    won: game.rounds_won === null ? null : game.rounds_won * 2 > game.round_count,
    me: facts.get(game.me)!,
    others: list.filter((player) => player.steamId !== game.me),
    shotDeaths,
    answered: game.tick_rate === null ? null : answered,
    falls,
    weapons: [...weapons].map(([weapon, counts]) => ({ weapon, ...counts })),
  };
}

async function listGrowthMatches(userId: string): Promise<GrowthMatch[]> {
  const { rows: games } = await planned.query(
    `WITH own AS (
       SELECT provider_user_id AS steam_id FROM provider_accounts
       WHERE user_id = $1 AND provider = 'steam'
         AND (linkage_status = 'verified' OR verified_at IS NOT NULL)
     ), copies AS (
       -- An uploaded copy of a match counts once.
       SELECT DISTINCT ON (parsed.demo_sha256)
              parsed.id, parsed.map_name, parsed.round_count, parsed.tick_rate,
              own.steam_id AS me, player.team_number, player.rounds_won,
              COALESCE(game.finished_at, parsed.parsed_at) AS played_at
       FROM faceit_demo_parses parsed
       JOIN highlight_jobs job ON job.id = parsed.highlight_job_id
       JOIN matches game ON game.id = job.match_id
       JOIN faceit_demo_players player ON player.parse_id = parsed.id
       JOIN own ON own.steam_id = player.steam_id
       WHERE parsed.user_id = $1 AND parsed.round_count >= 10
         AND player.kills IS NOT NULL AND player.deaths IS NOT NULL
       ORDER BY parsed.demo_sha256, parsed.parsed_at DESC
     )
     SELECT * FROM copies WHERE played_at > NOW() - INTERVAL '${countedDays} days'
     ORDER BY played_at DESC, id LIMIT ${countedMatches}`,
    [userId],
  );
  if (games.length === 0) return [];
  const ids = games.map((game) => game.id);
  // The kills are counted here: joining them with each other is slow in the database.
  const [players, kills] = await Promise.all([
    planned.query(
      `SELECT player.parse_id, player.steam_id, player.player_name, player.team_number,
              player.kills, player.deaths, player.assists, player.damage, player.kast_rounds,
              (SELECT COUNT(*) FROM faceit_demo_moments moment
               WHERE moment.parse_id = player.parse_id AND moment.moment_type LIKE 'clutch%'
                 AND moment.player_steam_id = player.steam_id)::int AS clutches
       FROM faceit_demo_players player
       WHERE player.parse_id = ANY($1::uuid[])
         AND player.kills IS NOT NULL AND player.deaths IS NOT NULL`,
      [ids],
    ),
    planned.query(
      `SELECT parse_id, json_agg(json_build_array(
                round_number, tick, killer_steam_id, victim_steam_id,
                killer_team, victim_team, weapon, is_headshot
              ) ORDER BY round_number, tick, event_index) AS list
       FROM faceit_demo_kill_events
       WHERE parse_id = ANY($1::uuid[]) AND round_number IS NOT NULL
       GROUP BY parse_id`,
      [ids],
    ),
  ]);
  const people = new Map<string, PlayerRow[]>();
  for (const player of players.rows as PlayerRow[]) {
    people.set(player.parse_id, [...people.get(player.parse_id) ?? [], player]);
  }
  const fights = new Map(kills.rows.map((row) => [row.parse_id as string, row.list as KillRow[]]));
  return (games as GameRow[]).map((game) =>
    readMatch(game, people.get(game.id) ?? [], fights.get(game.id) ?? []));
}

/** While Plus is on sale, the free plan sees only a part of the page. */
async function isLocked(userId: string): Promise<boolean> {
  const { rows } = await planned.query(
    `SELECT EXISTS (SELECT 1 FROM site_switches WHERE name = 'plus' AND enabled)
        AND NOT EXISTS (
          SELECT 1 FROM user_subscriptions subscription
          JOIN subscription_plans plan ON plan.id = subscription.plan_id
          WHERE subscription.user_id = $1 AND plan.plan_code <> 'free'
            AND subscription.status IN ('active', 'trialing')
            AND subscription.period_start <= NOW()
            AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
        ) AS locked`,
    [userId],
  );
  return rows[0].locked;
}

export async function getGrowth(userId: string): Promise<Growth> {
  const [matches, coached, locked] = await Promise.all([
    listGrowthMatches(userId), listMatches(userId, 60), isLocked(userId),
  ]);
  return growthOf(matches, coached.filter((match) => match.rounds >= 10), locked);
}
