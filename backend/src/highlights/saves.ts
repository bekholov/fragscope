import type { DemoTeam, ParsedKillEvent, ParsedSave } from "./demoEventModel.js";

/** The enemy must have hit the teammate this recently, and the teammate must outlive the kill by as much. */
const saveSeconds = 3;

export type Hit = {
  tick: number;
  attackerSteamId: string;
  victimSteamId: string;
  attackerTeam: DemoTeam;
  victimTeam: DemoTeam;
  /** What the victim had left. */
  health: number;
  /** A burn or a grenade does not mean the enemy was shooting at them. */
  thrown: boolean;
};

export function findSaves(
  hits: Hit[],
  kills: ParsedKillEvent[],
  tickRate: number | null,
): ParsedSave[] | null {
  if (tickRate === null || hits.length === 0) return null;
  const window = saveSeconds * tickRate;
  return kills.flatMap((kill): ParsedSave[] => {
    const { killerSteamId: saver, victimSteamId: enemy, roundNumber } = kill;
    if (
      !saver || !enemy || roundNumber === null || !kill.killerTeam || !kill.victimTeam ||
      kill.killerTeam === kill.victimTeam
    ) return [];
    const threats = hits.filter((hit) =>
      hit.attackerSteamId === enemy && hit.victimSteamId !== saver && !hit.thrown &&
      hit.victimTeam === kill.killerTeam && hit.attackerTeam === kill.victimTeam &&
      hit.tick <= kill.tick && kill.tick - hit.tick <= window
    );
    return [...new Set(threats.map((hit) => hit.victimSteamId))].flatMap((saved) => {
      const died = kills.some((other) =>
        other.victimSteamId === saved && other.roundNumber === roundNumber &&
        other.tick <= kill.tick + window
      );
      const healthLeft = hits.filter((hit) =>
        hit.victimSteamId === saved && hit.tick <= kill.tick
      ).at(-1)?.health ?? 0;
      if (died || healthLeft <= 0) return [];
      const first = threats.find((hit) => hit.victimSteamId === saved)?.tick ?? kill.tick;
      return [{
        eventIndex: kill.eventIndex,
        roundNumber,
        saverSteamId: saver,
        savedSteamId: saved,
        healthLeft,
        reactionMs: Math.round((kill.tick - first) * 1000 / tickRate),
      }];
    });
  });
}
