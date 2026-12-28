import type { ClipProgress, FaceitDemoMomentType, RoundStep } from "../../statistics/api";
import { gradeRank, momentGrade, type MomentGrade } from "../../statistics/momentGrade";
import { formatWeaponName } from "../../statistics/weaponName";

/** A moment as both the site and the mini app know it. */
export type RoundMoment = {
  id: string;
  type: FaceitDemoMomentType;
  title: string;
  round: number;
  kills: number;
  score: number | null;
  clip: "queued" | "processing" | "completed" | "failed" | "blocked" | "cancelled" | null;
  progress: ClipProgress | null;
  problem: string | null;
  canCreate: boolean;
};

export type RoundRow = {
  round: number;
  step: RoundStep;
  grade: MomentGrade;
  /** The moment that shows all the kills; without one the round itself is recorded. */
  whole: RoundMoment | null;
  /** Clips of only a part of the round's kills. */
  parts: RoundMoment[];
  /** What was special in the round, for example a clutch. */
  special: string[];
  /** One for each kill, in order; empty when the weapons are not known. */
  shots: { weapon: string; headshot: boolean; thrown: Thrown | null }[];
};

/** Kills that look different from a shot. */
export const thrownKinds = ["fire", "blast"] as const;
export type Thrown = (typeof thrownKinds)[number];

function thrownOf(weapon: string | null): Thrown | null {
  if (/inferno|molotov|incgrenade/i.test(weapon ?? "")) return "fire";
  return /hegrenade/i.test(weapon ?? "") ? "blast" : null;
}

// The kills listed in the row already say this much.
const plain: FaceitDemoMomentType[] = ["single_kill", "double_kill", "triple_kill", "quad_kill"];

export function roundRows(path: RoundStep[], moments: RoundMoment[]): RoundRow[] {
  return path.map((step, index) => {
    const round = index + 1;
    const own = moments.filter((moment) => moment.round === round);
    const full = own.filter((moment) => step.kills > 0 && moment.kills === step.kills);
    const whole = full.find((moment) => moment.clip !== null) ?? full[0] ?? null;
    return {
      round,
      step,
      grade: momentGrade(whole?.type ?? "double_kill", step.kills),
      whole,
      parts: own.filter((moment) => moment !== whole && moment.clip !== null),
      special: [...new Set(own
        .filter((moment) => !plain.includes(moment.type) && !moment.type.endsWith("_multi_kill"))
        .map((moment) => moment.title))],
      shots: (step.shots ?? []).map(({ weapon, headshot }) => ({
        weapon: formatWeaponName(weapon) || "Kill",
        headshot,
        thrown: thrownOf(weapon),
      })),
    };
  });
}

/** The rounds most worth a clip: the rarest first, then the most kills. */
export function bestRounds(rows: RoundRow[], count = 3): RoundRow[] {
  const headshots = (row: RoundRow) => row.shots.filter((shot) => shot.headshot).length;
  return rows
    .filter((row) => row.step.kills > 0)
    .sort((left, right) =>
      gradeRank(right.grade) - gradeRank(left.grade) ||
      right.step.kills - left.step.kills ||
      (right.whole?.score ?? 0) - (left.whole?.score ?? 0) ||
      headshots(right) - headshots(left) ||
      left.round - right.round)
    .slice(0, count);
}

export function quietKey({ won, died }: RoundStep):
  "wonAlive" | "wonDied" | "lostAlive" | "lostDied" | "alive" | "died" {
  if (won === null) return died ? "died" : "alive";
  return won ? (died ? "wonDied" : "wonAlive") : (died ? "lostDied" : "lostAlive");
}
