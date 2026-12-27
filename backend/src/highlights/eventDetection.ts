import { killTags } from "./demoEventModel.js";
import type {
  DemoTeam,
  DetectedMoment,
  DetectedMomentType,
  KillTag,
  ParsedDemo,
  ParsedKillEvent,
} from "./demoEventModel.js";
import { wholeRoundType, withoutRepeats } from "./momentRepeats.js";

const multiKillWindowMs = 5_000;
const headshotStreakSize = 3;
const bestRoundWindowMs = 30_000;

function isEnemyKill(kill: ParsedKillEvent): boolean {
  return Boolean(
    kill.killerSteamId &&
    kill.victimSteamId &&
    kill.killerSteamId !== kill.victimSteamId &&
    kill.killerTeam &&
    kill.victimTeam &&
    kill.killerTeam !== kill.victimTeam,
  );
}

function canonicalWeapon(weapon: string | null): "awp" | "ak47" | null {
  const normalized = weapon?.toLowerCase().replace(/[\s_-]/g, "") ?? "";
  if (normalized === "awp" || normalized === "weaponawp") return "awp";
  if (normalized === "ak47" || normalized === "weaponak47") return "ak47";
  return null;
}

function tagsOf(kills: ParsedKillEvent[]): KillTag[] {
  return killTags.filter((tag) => kills.some((kill) => kill.tags?.includes(tag)));
}

function tagEvidence(
  kills: ParsedKillEvent[],
): Pick<DetectedMoment["evidence"], "tags" | "killTags"> {
  const tags = tagsOf(kills);
  if (tags.length === 0) return {};
  return {
    tags,
    killTags: Object.fromEntries(kills.flatMap((kill) => {
      const tag = tagsOf([kill])[0];
      return tag ? [[String(kill.eventIndex), tag]] : [];
    })),
  };
}

function makeMoment(
  momentType: DetectedMomentType,
  roundNumber: number,
  playerSteamId: string,
  kills: ParsedKillEvent[],
): DetectedMoment {
  const lastKill = kills[kills.length - 1];
  return {
    momentKey: `${momentType}:${roundNumber}:${playerSteamId}:${lastKill.tick}`,
    momentType,
    roundNumber,
    playerSteamId,
    weapon: lastKill.weapon,
    killCount: kills.length,
    headshotCount: kills.filter((kill) => kill.isHeadshot === true).length,
    startTick: kills[0].tick,
    endTick: lastKill.tick,
    tick: lastKill.tick,
    timestampMs: lastKill.timestampMs,
    evidence: {
      eventIndices: kills.map((kill) => kill.eventIndex),
      completeAliveSnapshot: false,
      opponentsRemaining: null,
      roundWinner: null,
      knownHeadshots: kills.filter((kill) => kill.isHeadshot !== null).length,
      unknownHeadshots: kills.filter((kill) => kill.isHeadshot === null).length,
      ...tagEvidence(kills),
    },
  };
}

function teamAliveCounts(
  alivePlayers: ParsedDemo["aliveSnapshots"][number]["players"],
): Map<DemoTeam, ParsedDemo["aliveSnapshots"][number]["players"]> {
  const counts = new Map<DemoTeam, ParsedDemo["aliveSnapshots"][number]["players"]>([
    ["CT", []],
    ["TERRORIST", []],
  ]);
  for (const player of alivePlayers) {
    if (player.isAlive && player.team && player.steamId) {
      counts.get(player.team)?.push(player);
    }
  }
  return counts;
}

// Most kills first, then the quicker ones, then more headshots, then the later round.
function compareRounds(left: ParsedKillEvent[], right: ParsedKillEvent[]): number {
  const span = (kills: ParsedKillEvent[]) =>
    kills[kills.length - 1].timestampMs! - kills[0].timestampMs!;
  const headshots = (kills: ParsedKillEvent[]) =>
    kills.filter((kill) => kill.isHeadshot === true).length;
  return right.length - left.length ||
    span(left) - span(right) ||
    headshots(right) - headshots(left) ||
    right[0].tick - left[0].tick;
}

/** Every run of kills in one round that fits a single clip, one kill included. */
function clipWindows(kills: ParsedKillEvent[]): ParsedKillEvent[][] {
  if (kills.some((kill) => kill.timestampMs === null)) return [];
  let start = 0;
  return kills.map((kill, end) => {
    while (kill.timestampMs! - kills[start].timestampMs! > bestRoundWindowMs) start += 1;
    return kills.slice(start, end + 1);
  });
}

/**
 * The round's unusual kill that no other moment shows, with the kills around
 * it. A lone kill through smoke is too common to count.
 */
function specialMoment(
  kills: ParsedKillEvent[],
  shown: Set<number>,
): DetectedMoment | null {
  const best = clipWindows(kills)
    .filter((window) =>
      window.some((kill) => kill.tags?.length && !shown.has(kill.eventIndex)) &&
      (window.length > 1 || tagsOf(window)[0] !== "smoke_kill"))
    .sort(compareRounds)[0];
  if (!best) return null;
  const moment = makeMoment(
    tagsOf(best)[0],
    best[0].roundNumber!,
    best[0].killerSteamId!,
    best,
  );
  return best.length > 1
    ? { ...moment, evidence: { ...moment.evidence, slow: true } }
    : moment;
}

/**
 * A player whose match held no real moment still gets their best round, if it
 * has two kills close enough to fit one clip.
 */
function bestRound(rounds: ParsedKillEvent[][]): DetectedMoment | null {
  const best = rounds
    .flatMap(clipWindows)
    .filter((window) => window.length > 1)
    .sort(compareRounds)[0];
  if (!best) return null;
  const type = best.length === 2 ? "double_kill" : best.length === 3 ? "triple_kill" : "quad_kill";
  const moment = makeMoment(type, best[0].roundNumber!, best[0].killerSteamId!, best);
  return { ...moment, evidence: { ...moment.evidence, slow: true } };
}

/** The moment with every kill the player made in its round, so none is missing. */
function wholeRound(moment: DetectedMoment, kills: ParsedKillEvent[]): DetectedMoment {
  // A clutch is about its own part of the round.
  if (
    moment.evidence.opponentsRemaining !== null ||
    moment.momentType === "ace" ||
    kills.length <= moment.killCount
  ) return moment;
  const type = wholeRoundType(moment.momentType, kills.length);
  const whole = makeMoment(type, moment.roundNumber, moment.playerSteamId, kills);
  const first = kills[0].timestampMs;
  const last = kills[kills.length - 1].timestampMs;
  const slow = moment.evidence.slow ||
    (type !== moment.momentType && first !== null && last !== null && last - first > multiKillWindowMs);
  return {
    ...whole,
    momentKey: moment.momentKey,
    evidence: { ...whole.evidence, ...(slow ? { slow: true as const } : {}) },
  };
}

export function detectDemoMoments(demo: ParsedDemo): DetectedMoment[] {
  const detections = new Map<string, DetectedMoment>();
  const add = (moment: DetectedMoment) => {
    detections.set(moment.momentKey, moment);
  };

  const killsByPlayerAndRound = new Map<string, ParsedKillEvent[]>();
  const seenKills = new Set<string>();
  for (const kill of demo.kills) {
    if (kill.roundNumber === null || !kill.killerSteamId || !isEnemyKill(kill)) {
      continue;
    }
    const killKey = [
      kill.roundNumber,
      kill.tick,
      kill.killerSteamId,
      kill.victimSteamId,
      kill.weapon?.toLowerCase() ?? "",
      kill.isHeadshot,
    ].join(":");
    if (seenKills.has(killKey)) continue;
    seenKills.add(killKey);
    const key = `${kill.roundNumber}:${kill.killerSteamId}`;
    const group = killsByPlayerAndRound.get(key) ?? [];
    group.push(kill);
    killsByPlayerAndRound.set(key, group);
  }

  for (const [groupKey, unsortedKills] of killsByPlayerAndRound) {
    const [roundText, playerSteamId] = groupKey.split(":");
    const roundNumber = Number(roundText);
    const kills = [...unsortedKills].sort(
      (left, right) => left.tick - right.tick || left.eventIndex - right.eventIndex,
    );

    if (kills.every((kill) => kill.timestampMs !== null)) {
      let windowStart = 0;
      for (let index = 0; index < kills.length; index += 1) {
        while (
          windowStart < index &&
          kills[index].timestampMs! - kills[windowStart].timestampMs! >
            multiKillWindowMs
        ) {
          windowStart += 1;
        }

        const recentKills = kills.slice(windowStart, index + 1);
        if (recentKills.length === 2) {
          add(makeMoment("double_kill", roundNumber, playerSteamId, recentKills));
        } else if (recentKills.length === 3) {
          add(makeMoment("triple_kill", roundNumber, playerSteamId, recentKills));
        } else if (recentKills.length === 4) {
          add(makeMoment("quad_kill", roundNumber, playerSteamId, recentKills));
        }

        const weapon = canonicalWeapon(kills[index].weapon);
        if (weapon && recentKills.filter((kill) => canonicalWeapon(kill.weapon) === weapon).length === 2) {
          add(makeMoment(
            weapon === "awp" ? "awp_multi_kill" : "ak47_multi_kill",
            roundNumber,
            playerSteamId,
            recentKills.filter((kill) => canonicalWeapon(kill.weapon) === weapon),
          ));
        }
      }
    }

    const victims = new Set<string>();
    const aceKills: ParsedKillEvent[] = [];
    for (const kill of kills) {
      if (victims.has(kill.victimSteamId!)) continue;
      victims.add(kill.victimSteamId!);
      aceKills.push(kill);
      if (victims.size === 5) {
        add(makeMoment("ace", roundNumber, playerSteamId, aceKills));
        break;
      }
    }

    let headshotRun: ParsedKillEvent[] = [];
    const addHeadshotStreak = () => {
      if (headshotRun.length < headshotStreakSize) return;
      add(makeMoment(
        "headshot_streak",
        roundNumber,
        playerSteamId,
        headshotRun.slice(0, headshotStreakSize),
      ));
    };
    for (const kill of kills) {
      if (kill.isHeadshot === true) {
        headshotRun.push(kill);
      } else {
        addHeadshotStreak();
        headshotRun = [];
      }
    }
    addHeadshotStreak();
  }

  const roundsByNumber = new Map(
    demo.rounds.map((round) => [round.roundNumber, round]),
  );
  const clutchByRound = new Map<number, DetectedMoment>();
  for (const snapshot of demo.aliveSnapshots) {
    const round = roundsByNumber.get(snapshot.roundNumber);
    if (!round?.winnerTeam || !snapshot.complete) continue;

    const alive = teamAliveCounts(snapshot.players);
    const ct = alive.get("CT") ?? [];
    const terrorists = alive.get("TERRORIST") ?? [];
    const soloTeam: DemoTeam | null =
      ct.length === 1 && round.winnerTeam === "CT"
        ? "CT"
        : terrorists.length === 1 && round.winnerTeam === "TERRORIST"
          ? "TERRORIST"
          : null;
    if (!soloTeam) continue;

    const soloPlayers = alive.get(soloTeam) ?? [];
    const enemyCount = soloTeam === "CT" ? terrorists.length : ct.length;
    if (enemyCount < 1 || enemyCount > 5) continue;

    const soloPlayer = soloPlayers[0];
    if (!soloPlayer.steamId) continue;
    const clutchType = `clutch_1v${enemyCount}` as DetectedMomentType;
    const firstSoloTick = demo.aliveSnapshots
      .filter(
        (candidate) =>
          candidate.complete &&
          candidate.roundNumber === snapshot.roundNumber &&
          candidate.tick <= snapshot.tick,
      )
      .filter((candidate) => {
        const candidateAlive = teamAliveCounts(candidate.players);
        const side = candidateAlive.get(soloTeam) ?? [];
        return side.length === 1 && side[0].steamId === soloPlayer.steamId;
      })
      .reduce(
        (earliest, candidate) => Math.min(earliest, candidate.tick),
        snapshot.tick,
      );
    const playerKills = demo.kills.filter(
      (kill) =>
        kill.roundNumber === snapshot.roundNumber &&
        kill.tick > firstSoloTick &&
        (round.endTick === null || kill.tick <= round.endTick) &&
        kill.killerSteamId === soloPlayer.steamId &&
        isEnemyKill(kill),
    );
    const lastKill = playerKills[playerKills.length - 1];
    const momentTick = lastKill?.tick ?? snapshot.tick;
    const moment: DetectedMoment = {
      momentKey: `${clutchType}:${snapshot.roundNumber}:${soloPlayer.steamId}`,
      momentType: clutchType,
      roundNumber: snapshot.roundNumber,
      playerSteamId: soloPlayer.steamId,
      weapon: lastKill?.weapon ?? null,
      killCount: playerKills.length,
      headshotCount: playerKills.filter((kill) => kill.isHeadshot === true).length,
      startTick: firstSoloTick,
      endTick: round.endTick ?? momentTick,
      tick: momentTick,
      timestampMs: demo.tickRate === null
        ? null
        : Math.max(
            0,
            Math.round((momentTick - demo.matchStartTick) * 1000 / demo.tickRate),
          ),
      evidence: {
        eventIndices: playerKills.map((kill) => kill.eventIndex),
        completeAliveSnapshot: snapshot.complete,
        opponentsRemaining: enemyCount,
        roundWinner: round.winnerTeam,
        knownHeadshots: playerKills.filter((kill) => kill.isHeadshot !== null).length,
        unknownHeadshots: playerKills.filter((kill) => kill.isHeadshot === null).length,
        ...tagEvidence(playerKills),
      },
    };
    const existing = clutchByRound.get(snapshot.roundNumber);
    const existingOpponents = existing
      ? Number(existing.momentType.slice("clutch_1v".length))
      : 0;
    if (enemyCount > existingOpponents) {
      clutchByRound.set(snapshot.roundNumber, moment);
    }
  }
  for (const moment of clutchByRound.values()) add(moment);

  const shownByPlayer = new Map<string, Set<number>>();
  for (const moment of detections.values()) {
    const shown = shownByPlayer.get(moment.playerSteamId) ?? new Set();
    for (const eventIndex of moment.evidence.eventIndices) shown.add(eventIndex);
    shownByPlayer.set(moment.playerSteamId, shown);
  }
  for (const unsortedKills of killsByPlayerAndRound.values()) {
    const kills = [...unsortedKills].sort(
      (left, right) => left.tick - right.tick || left.eventIndex - right.eventIndex,
    );
    const moment = specialMoment(
      kills,
      shownByPlayer.get(kills[0].killerSteamId!) ?? new Set(),
    );
    if (moment) add(moment);
  }

  // One lone kill is no reason to skip a round with more of them. A clutch
  // counts whatever its kills.
  const playersWithMoments = new Set(
    [...detections.values()]
      .filter((moment) => moment.killCount !== 1 || moment.evidence.opponentsRemaining !== null)
      .map((moment) => moment.playerSteamId),
  );
  const roundsByPlayer = new Map<string, ParsedKillEvent[][]>();
  for (const kills of killsByPlayerAndRound.values()) {
    const player = kills[0].killerSteamId!;
    if (playersWithMoments.has(player)) continue;
    const rounds = roundsByPlayer.get(player) ?? [];
    rounds.push([...kills].sort(
      (left, right) => left.tick - right.tick || left.eventIndex - right.eventIndex,
    ));
    roundsByPlayer.set(player, rounds);
  }
  for (const rounds of roundsByPlayer.values()) {
    const moment = bestRound(rounds);
    if (moment) add(moment);
  }

  const killsInOrder = (moment: DetectedMoment) =>
    [...killsByPlayerAndRound.get(`${moment.roundNumber}:${moment.playerSteamId}`) ?? []].sort(
      (left, right) => left.tick - right.tick || left.eventIndex - right.eventIndex,
    ).filter((kill, index, all) =>
      all.findIndex((other) => other.victimSteamId === kill.victimSteamId) === index);
  const found = [...detections.values()].map((moment) => wholeRound(moment, killsInOrder(moment))).sort(
    (left, right) =>
      left.tick - right.tick ||
      left.momentType.localeCompare(right.momentType),
  );
  return withoutRepeats(found, (moment) => ({
    place: `${moment.roundNumber}:${moment.playerSteamId}`,
    type: moment.momentType,
    eventIndices: moment.evidence.eventIndices,
    hasClip: false,
  }));
}
