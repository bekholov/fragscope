import { createRequire } from "node:module";
import type * as Demoparser from "@laihoe/demoparser2";
import { readDemoFileInfo, type DemoFileInfo } from "./demoFileInfo.js";
import type {
  DemoParserOutput,
  DemoTeam,
  KillTag,
  ParsedAlivePlayer,
  ParsedAliveSnapshot,
  ParsedDemoPlayer,
  ParsedDemoRound,
  ParsedKillEvent,
  ParsedPlayerStats,
} from "./demoEventModel.js";
import { countAssists, countKastRounds } from "./playerRating.js";
import { findSaves, type Hit } from "./saves.js";

export const cs2DemoParserName = "demoparser2";
export const cs2DemoParserVersion = "0.42.3";

const demoStamp = "PBDEMS2\0";
// Valve demos emit the first round_start one tick before begin_new_match.
const firstRoundStartToleranceTicks = 64;
const eventNames = [
  "begin_new_match",
  "round_start",
  "round_end",
  "player_death",
  "player_hurt",
];

export type ParserBindings = Pick<
  typeof Demoparser,
  "parseHeader" | "parsePlayerInfo" | "parseEvents" | "parseTicks"
>;
type Row = Record<string, unknown>;

function row(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Row
    : null;
}

function rows(value: unknown): Row[] {
  return Array.isArray(value)
    ? value.map(row).filter((entry): entry is Row => entry !== null)
    : [];
}

function string(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== ""
    ? value.trim()
    : null;
}

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  if (
    typeof value === "string" &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value))
  ) {
    return Number(value);
  }
  return null;
}

function steamId(value: unknown): string | null {
  const candidate = string(value);
  return candidate && /^[0-9]{17}$/.test(candidate) ? candidate : null;
}

function deriveTickRate(fileInfo: DemoFileInfo | null): number | null {
  if (!fileInfo) return null;
  const rate = fileInfo.playbackTicks / fileInfo.playbackSeconds;
  const roundedRate = Math.round(rate);
  return roundedRate >= 1 && roundedRate <= 256 &&
      Math.abs(rate - roundedRate) < 0.05
    ? roundedRate
    : null;
}

function timestampForTick(
  tick: number,
  matchStartTick: number,
  tickRate: number | null,
): number | null {
  return tickRate === null
    ? null
    : Math.max(0, Math.round((tick - matchStartTick) * 1000 / tickRate));
}

function team(value: unknown): DemoTeam | null {
  if (value === 3) return "CT";
  if (value === 2) return "TERRORIST";
  const normalized = string(value)?.toUpperCase().replace(/[\s_-]/g, "");
  if (normalized === "CT" || normalized === "COUNTERTERRORISTS") return "CT";
  if (normalized === "T" || normalized === "TERRORIST") return "TERRORIST";
  return null;
}

function bool(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === 1) return true;
  if (value === 0) return false;
  return null;
}

const scopedWeapons = new Set(["awp", "ssg08", "scar20", "g3sg1"]);
const thrownOrMelee = /grenade|molotov|inferno|flashbang|decoy|knife|bayonet|taser/;

function killTagsOf(event: Row): KillTag[] {
  const weapon = string(event.weapon)?.toLowerCase().replace(/^weapon_/, "");
  if (!weapon || thrownOrMelee.test(weapon)) return [];
  const tags: KillTag[] = [];
  if (event.noscope === true && scopedWeapons.has(weapon)) tags.push("noscope");
  if (event.attackerblind === true) tags.push("blind_kill");
  if ((number(event.penetrated) ?? 0) > 0) tags.push("wallbang");
  if (event.thrusmoke === true) tags.push("smoke_kill");
  return tags;
}

/** Damage to enemies per player, never more than the health the enemy had left. */
function damageByPlayer(
  events: Array<{ event: Row; tick: number }>,
): Map<string, number> | null {
  const damage = new Map<string, number>();
  const health = new Map<string, number>();
  let known = false;
  for (const { event } of events) {
    if (event.event_name === "round_start") health.clear();
    if (event.event_name !== "player_hurt" || event.is_warmup_period === true) continue;
    const victim = steamId(event.user_steamid);
    const left = number(event.health);
    if (!victim || left === null) continue;
    known = true;
    const taken = Math.max(0, (health.get(victim) ?? 100) - left);
    health.set(victim, left);
    const attacker = steamId(event.attacker_steamid);
    const attackerTeam = team(event.attacker_team_name);
    const victimTeam = team(event.user_team_name);
    if (!attacker || !attackerTeam || !victimTeam || attackerTeam === victimTeam) continue;
    damage.set(attacker, (damage.get(attacker) ?? 0) + taken);
  }
  return known ? damage : null;
}

function hitsOf(events: Array<{ event: Row; tick: number }>): Hit[] {
  return events.flatMap(({ event, tick }): Hit[] => {
    if (event.event_name !== "player_hurt" || event.is_warmup_period === true) return [];
    const attackerSteamId = steamId(event.attacker_steamid);
    const victimSteamId = steamId(event.user_steamid);
    const attackerTeam = team(event.attacker_team_name);
    const victimTeam = team(event.user_team_name);
    const health = number(event.health);
    return attackerSteamId && victimSteamId && attackerTeam && victimTeam && health !== null
      ? [{
          tick, attackerSteamId, victimSteamId, attackerTeam, victimTeam, health,
          thrown: /grenade|molotov|inferno|flashbang|decoy/.test(string(event.weapon) ?? ""),
        }]
      : [];
  });
}

/** Rounds won by the player's side, or null when a side or a winner is unknown. */
function roundsWonBy(
  playerId: string,
  rounds: ParsedDemoRound[],
  snapshots: ParsedAliveSnapshot[],
): number | null {
  let won = 0;
  for (const round of rounds) {
    const side = snapshots
      .filter((snapshot) => snapshot.roundNumber === round.roundNumber)
      .flatMap((snapshot) => snapshot.players)
      .find((player) => player.steamId === playerId && player.team)?.team;
    if (!side || !round.winnerTeam) return null;
    if (side === round.winnerTeam) won += 1;
  }
  return rounds.length > 0 ? won : null;
}

function toPlayers(playerRows: Row[]): ParsedDemoPlayer[] {
  const players = new Map<string, ParsedDemoPlayer>();
  for (const player of playerRows) {
    const id = steamId(player.steamid ?? player.player_steamid);
    if (!id) continue;
    players.set(id, {
      steamId: id,
      name: string(player.name ?? player.player_name),
      teamNumber: number(player.team_number),
    });
  }
  return [...players.values()];
}

function roundForTick(
  tick: number,
  rounds: ParsedDemoRound[],
): ParsedDemoRound | null {
  return rounds.find(
    (candidate) =>
      tick >= candidate.startTick &&
      (candidate.endTick === null || tick <= candidate.endTick),
  ) ?? null;
}

function toRounds(
  starts: Row[],
  ends: Row[],
  matchStartTick: number,
): ParsedDemoRound[] {
  const roundStarts = starts
    .map((event) => number(event.tick))
    .filter((tick): tick is number => tick !== null && tick >= matchStartTick)
    .filter((tick, index, values) => values.indexOf(tick) === index)
    .sort((left, right) => left - right);
  const roundEnds = ends
    .map((event) => ({
      tick: number(event.tick),
      winner: team(event.winner),
    }))
    .filter(
      (event): event is { tick: number; winner: DemoTeam | null } =>
        event.tick !== null && event.tick >= matchStartTick,
    )
    .sort((left, right) => left.tick - right.tick);

  return roundStarts.map((startTick, index) => {
    const nextStartTick = roundStarts[index + 1] ?? null;
    const roundEnd = roundEnds.find(
      (event) =>
        event.tick >= startTick &&
        (nextStartTick === null || event.tick < nextStartTick),
    );
    return {
      roundNumber: index + 1,
      startTick,
      endTick: roundEnd?.tick ?? (nextStartTick === null ? null : nextStartTick - 1),
      winnerTeam: roundEnd?.winner ?? null,
    };
  });
}

export function normalizeDemoParserData(
  headerValue: unknown,
  playerInfoValue: unknown,
  eventValue: unknown,
  tickValue: unknown,
  fileInfo: DemoFileInfo | null,
): DemoParserOutput {
  const header = row(headerValue);
  if (header?.demo_file_stamp !== demoStamp) {
    throw new Error("invalid_cs2_demo_header");
  }
  const tickRate = deriveTickRate(fileInfo);
  const totalTicks = fileInfo?.playbackTicks ?? null;

  const events = rows(eventValue)
    .map((event, index) => ({ event, index, tick: number(event.tick) }))
    .filter(
      (item): item is { event: Row; index: number; tick: number } =>
        item.tick !== null,
    )
    .sort((left, right) => left.tick - right.tick || left.index - right.index);
  const beginMatchTick =
    events.find((item) => item.event.event_name === "begin_new_match")?.tick ?? 0;
  const matchStartTick = events.find(
    (item) =>
      item.event.event_name === "round_start" &&
      item.event.is_warmup_period !== true &&
      item.tick <= beginMatchTick &&
      item.tick >= beginMatchTick - firstRoundStartToleranceTicks,
  )?.tick ?? beginMatchTick;
  const matchEvents = events.filter((item) => item.tick >= matchStartTick);
  const roundStarts = matchEvents
    .filter(
      (item) =>
        item.event.event_name === "round_start" &&
        item.event.is_warmup_period !== true,
    )
    .map((item) => item.event);
  const roundEnds = matchEvents
    .filter(
      (item) =>
        item.event.event_name === "round_end" &&
        item.event.is_warmup_period !== true,
    )
    .map((item) => item.event);
  const rounds = toRounds(roundStarts, roundEnds, matchStartTick);

  const players = new Map(
    toPlayers(rows(playerInfoValue)).map((player) => [player.steamId, player]),
  );
  const killRows = matchEvents
    .filter(
      (item) =>
        item.event.event_name === "player_death" &&
        item.event.is_warmup_period !== true,
    )
    .map((item) => ({ ...item, round: roundForTick(item.tick, rounds) }));
  const kills: ParsedKillEvent[] = killRows.map((item, eventIndex) => {
    const event = item.event;
    const killerSteamId = steamId(event.attacker_steamid);
    const victimSteamId = steamId(event.user_steamid);
    const assisterSteamId = steamId(event.assister_steamid);
    const killerName = string(event.attacker_name);
    const victimName = string(event.user_name);
    const assisterName = string(event.assister_name);
    const playerRecords = [
      [killerSteamId, killerName, team(event.attacker_team_name)],
      [victimSteamId, victimName, team(event.user_team_name)],
      [assisterSteamId, assisterName, null],
    ] as const;
    for (const [id, name, playerTeam] of playerRecords) {
      if (!id) continue;
      const current = players.get(id);
      players.set(id, {
        steamId: id,
        name: current?.name ?? name,
        teamNumber: current?.teamNumber ??
          (playerTeam === "CT" ? 3 : playerTeam === "TERRORIST" ? 2 : null),
      });
    }

    const tags = killTagsOf(event);
    return {
      eventIndex,
      roundNumber: item.round?.roundNumber ?? null,
      tick: item.tick,
      timestampMs: timestampForTick(item.tick, matchStartTick, tickRate),
      killerSteamId,
      killerName,
      victimSteamId,
      victimName,
      assisterSteamId,
      killerTeam: team(event.attacker_team_name),
      victimTeam: team(event.user_team_name),
      weapon: string(event.weapon),
      isHeadshot: bool(event.headshot),
      ...(tags.length > 0 ? { tags } : {}),
    };
  });

  const expectedPlayers = new Set(
    [...players.values()]
      .filter((player) => player.teamNumber === 2 || player.teamNumber === 3)
      .map((player) => player.steamId),
  );
  const tickRows = rows(tickValue);
  const aliveSnapshots = [...new Set(
    tickRows.map((tickRow) => number(tickRow.tick))
      .filter((tick): tick is number => tick !== null),
  )]
    .map((tick) => {
      const round = roundForTick(tick, rounds);
      if (!round) return null;
      const tickPlayers = tickRows
        .filter((tickRow) => number(tickRow.tick) === tick)
        .map((tickRow): ParsedAlivePlayer => ({
          steamId: steamId(tickRow.steamid ?? tickRow.player_steamid),
          name: string(tickRow.name ?? tickRow.player_name),
          team: team(tickRow.team_name),
          isAlive: bool(tickRow.is_alive),
        }));
      const presentPlayers = new Set(
        tickPlayers.map((player) => player.steamId).filter(Boolean),
      );
      const complete =
        expectedPlayers.size >= 10 &&
        [...expectedPlayers].every((id) => presentPlayers.has(id)) &&
        tickPlayers.every(
          (player) =>
            player.steamId &&
            // A disconnected player has no team but is known to be dead.
            (player.isAlive === false || (player.isAlive && player.team)),
        );
      for (const player of tickPlayers) {
        if (!player.steamId) continue;
        const current = players.get(player.steamId);
        players.set(player.steamId, {
          steamId: player.steamId,
          name: current?.name ?? player.name,
          teamNumber: current?.teamNumber ??
            (player.team === "CT" ? 3 : player.team === "TERRORIST" ? 2 : null),
        });
      }
      return { roundNumber: round.roundNumber, tick, complete, players: tickPlayers };
    })
    .filter(
      (snapshot): snapshot is NonNullable<typeof snapshot> => snapshot !== null,
    );

  const damage = damageByPlayer(matchEvents);
  const fight = { rounds, kills, snapshots: aliveSnapshots, tickRate };
  const statsOf = (id: string): ParsedPlayerStats => ({
    kills: kills.filter((kill) =>
      kill.killerSteamId === id && kill.victimSteamId !== id &&
      kill.killerTeam && kill.victimTeam && kill.killerTeam !== kill.victimTeam
    ).length,
    deaths: kills.filter((kill) => kill.victimSteamId === id).length,
    damage: damage && (damage.get(id) ?? 0),
    roundsWon: roundsWonBy(id, rounds, aliveSnapshots),
    assists: countAssists(id, fight),
    kastRounds: countKastRounds(id, fight),
  });

  return {
    mapName: string(header?.map_name),
    tickRate,
    matchStartTick,
    totalTicks,
    players: [...players.values()].map((player) => ({
      ...player,
      stats: statsOf(player.steamId),
    })),
    rounds,
    kills,
    aliveSnapshots,
    saves: findSaves(hitsOf(matchEvents), kills, tickRate),
  };
}

export function parseCs2DemoFile(
  filePath: string,
  bindings?: ParserBindings,
  readFileInfo: (filePath: string) => DemoFileInfo | null = readDemoFileInfo,
): DemoParserOutput {
  const parser = bindings ??
    createRequire(import.meta.url)("@laihoe/demoparser2") as ParserBindings;
  const header = parser.parseHeader(filePath);
  const playerInfo = parser.parsePlayerInfo(filePath);
  const events = parser.parseEvents(
    filePath,
    eventNames,
    ["team_name"],
    ["total_rounds_played", "is_warmup_period"],
  );
  const deathTicks = rows(events)
    .filter((event) => event.event_name === "player_death")
    .map((event) => number(event.tick))
    .filter((tick): tick is number => tick !== null);
  const tickRows = deathTicks.length > 0
    ? parser.parseTicks(filePath, ["is_alive", "team_name"], [...new Set(deathTicks)])
    : [];

  return normalizeDemoParserData(
    header,
    playerInfo,
    events,
    tickRows,
    readFileInfo(filePath),
  );
}
