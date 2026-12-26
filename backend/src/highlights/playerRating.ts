import type {
  DemoTeam,
  ParsedAliveSnapshot,
  ParsedDemoRound,
  ParsedKillEvent,
} from "./demoEventModel.js";

/** A death counts as traded when a teammate answers it within this time. */
const tradeSeconds = 5;

type Fight = {
  rounds: ParsedDemoRound[];
  kills: ParsedKillEvent[];
  snapshots: ParsedAliveSnapshot[];
  tickRate: number | null;
};

function sideIn(
  playerId: string,
  roundNumber: number,
  snapshots: ParsedAliveSnapshot[],
): DemoTeam | null {
  for (const snapshot of snapshots) {
    if (snapshot.roundNumber !== roundNumber) continue;
    const side = snapshot.players.find((player) => player.steamId === playerId)?.team;
    if (side) return side;
  }
  return null;
}

const isEnemyKill = (kill: ParsedKillEvent) =>
  Boolean(kill.killerTeam && kill.victimTeam && kill.killerTeam !== kill.victimTeam);

const assistedBy = (playerId: string, kill: ParsedKillEvent, side: DemoTeam | null) =>
  kill.assisterSteamId === playerId && isEnemyKill(kill) && side !== kill.victimTeam;

export function countAssists(playerId: string, { kills, snapshots }: Fight): number {
  return kills.filter((kill) =>
    kill.assisterSteamId === playerId &&
    // A fight can go on after the round is decided; it counts like the kills do.
    assistedBy(playerId, kill, kill.roundNumber === null
      ? null
      : sideIn(playerId, kill.roundNumber, snapshots))
  ).length;
}

/**
 * Rounds with a kill, an assist, survival or a traded death. Null when the
 * demo does not tell the time, because trades cannot be recognised then.
 */
export function countKastRounds(
  playerId: string,
  { rounds, kills, snapshots, tickRate }: Fight,
): number | null {
  if (tickRate === null || rounds.length === 0) return null;
  return rounds.filter(({ roundNumber }) => {
    const inRound = kills.filter((kill) => kill.roundNumber === roundNumber);
    const side = sideIn(playerId, roundNumber, snapshots);
    if (inRound.some((kill) =>
      (kill.killerSteamId === playerId && kill.victimSteamId !== playerId && isEnemyKill(kill)) ||
      assistedBy(playerId, kill, side)
    )) return true;
    const death = inRound.find((kill) => kill.victimSteamId === playerId);
    if (!death) {
      // Someone who had left the match did not survive the round. Without a
      // single death in it nobody was looked at, and everyone survived.
      return side !== null ||
        !snapshots.some((snapshot) => snapshot.roundNumber === roundNumber);
    }
    return death.killerSteamId !== null && inRound.some((kill) =>
      kill.victimSteamId === death.killerSteamId &&
      kill.killerTeam === death.victimTeam && isEnemyKill(kill) &&
      kill.tick >= death.tick && kill.tick - death.tick <= tradeSeconds * tickRate
    );
  }).length;
}

export type MatchTotals = {
  rounds: number;
  kills: number;
  deaths: number;
  assists: number | null;
  damage: number | null;
  kastRounds: number | null;
};

/** Share of useful rounds in percent. */
export function kastPercent({ rounds, kastRounds }: MatchTotals): number | null {
  return kastRounds === null || rounds <= 0 ? null : Math.round(kastRounds / rounds * 100);
}

/**
 * Nishon rating: about 1.00 for an average game. The weights are the publicly
 * known approximation of HLTV 2.0, so it is close to that number, not equal.
 */
export function nishonRating(totals: MatchTotals): number | null {
  const { rounds, kills, deaths, assists, damage, kastRounds } = totals;
  if (rounds <= 0 || assists === null || damage === null || kastRounds === null) return null;
  const perRound = (value: number) => value / rounds;
  const impact = 2.13 * perRound(kills) + 0.42 * perRound(assists) - 0.41;
  const rating = 0.0073 * perRound(kastRounds) * 100 + 0.3591 * perRound(kills) -
    0.5329 * perRound(deaths) + 0.2372 * impact + 0.0032 * perRound(damage) + 0.1587;
  return Math.max(0, Math.round(rating * 100) / 100);
}
