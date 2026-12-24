import type { FaceitDemoMomentType } from "./api";

export const momentGrades = [
  "milspec",
  "restricted",
  "classified",
  "covert",
  "rare",
] as const;

export type MomentGrade = (typeof momentGrades)[number];

const gradeByType: Partial<Record<FaceitDemoMomentType, MomentGrade>> = {
  ace: "covert",
  clutch_1v1: "restricted",
  clutch_1v2: "classified",
  clutch_1v3: "covert",
  clutch_1v4: "rare",
  clutch_1v5: "rare",
};

// Every other moment is a multi-kill, graded by how many players fell.
export function momentGrade(
  type: FaceitDemoMomentType,
  killCount: number,
): MomentGrade {
  const fixed = gradeByType[type];
  if (fixed) return fixed;
  if (killCount >= 5) return "covert";
  if (killCount === 4) return "classified";
  if (killCount === 3 || type === "noscope" || type === "blind_kill") return "restricted";
  return "milspec";
}

export function gradeRank(grade: MomentGrade): number {
  return momentGrades.indexOf(grade);
}
