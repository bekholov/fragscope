import { z } from "zod";
import type { DetectedMoment, DetectedMomentType, KillTag } from "./demoEventModel.js";

export const defaultScoringWeights = {
  killCount: 20,
  clutchDifficulty: 20,
  headshotRatio: 15,
  weapon: 10,
  ace: 15,
  consecutive: 10,
  evidenceCompleteness: 10,
  special: 15,
};

const weightsSchema = z.object({
  killCount: z.number().finite().min(0).max(10_000),
  clutchDifficulty: z.number().finite().min(0).max(10_000),
  headshotRatio: z.number().finite().min(0).max(10_000),
  weapon: z.number().finite().min(0).max(10_000),
  ace: z.number().finite().min(0).max(10_000),
  consecutive: z.number().finite().min(0).max(10_000),
  evidenceCompleteness: z.number().finite().gt(0).max(10_000),
  special: z.number().finite().min(0).max(10_000).default(defaultScoringWeights.special),
}).strict().refine((value) => value.killCount > 0);

export type ScoringWeights = z.infer<typeof weightsSchema>;

export type HighlightScore = {
  score: number;
  factors: Record<string, {
    value: number;
    weight: number;
    points: number;
  }>;
  weights: ScoringWeights;
};

const clutchOpponentCount: Partial<Record<DetectedMomentType, number>> = {
  clutch_1v1: 1,
  clutch_1v2: 2,
  clutch_1v3: 3,
  clutch_1v4: 4,
  clutch_1v5: 5,
};

const tagValue: Record<KillTag, number> = {
  noscope: 1,
  blind_kill: 1,
  wallbang: 0.9,
  smoke_kill: 0.6,
};

export function parseScoringWeights(value: string | undefined): ScoringWeights {
  if (!value) return defaultScoringWeights;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value) as unknown;
  } catch {
    throw new Error("invalid_highlight_scoring_weights");
  }
  const result = weightsSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error("invalid_highlight_scoring_weights");
  }
  if (Object.values(result.data).every((weight) => weight === 0)) {
    throw new Error("invalid_highlight_scoring_weights");
  }
  return result.data;
}

function isWeaponSpecific(moment: DetectedMoment): boolean {
  const weapon = moment.weapon?.toLowerCase().replace(/[\s_-]/g, "");
  return weapon === "awp" || weapon === "weaponawp" ||
    weapon === "ak47" || weapon === "weaponak47";
}

function evidenceCompleteness(moment: DetectedMoment): number {
  if (moment.evidence.completeAliveSnapshot && moment.evidence.roundWinner) {
    return 1;
  }
  const totalHeadshots =
    moment.evidence.knownHeadshots + moment.evidence.unknownHeadshots;
  const headshotCompleteness = totalHeadshots === 0
    ? 1
    : moment.evidence.knownHeadshots / totalHeadshots;
  const weaponCompleteness = moment.weapon ? 1 : 0.75;
  return Math.round((headshotCompleteness * 0.8 + weaponCompleteness * 0.2) * 1000) / 1000;
}

export function scoreMoment(
  moment: DetectedMoment,
  weights: ScoringWeights = defaultScoringWeights,
): HighlightScore {
  const values: Record<string, { value: number; weight: number }> = {};
  const add = (name: keyof ScoringWeights, value: number, applicable = true) => {
    if (applicable && weights[name] > 0) {
      values[name] = { value: Math.max(0, Math.min(1, value)), weight: weights[name] };
    }
  };

  add("killCount", moment.killCount / 5, moment.killCount > 0);
  const tags = moment.evidence.tags ?? [];
  const opponents = clutchOpponentCount[moment.momentType];
  add("clutchDifficulty", (opponents ?? 0) / 5, opponents !== undefined);
  add(
    "headshotRatio",
    moment.killCount > 0 ? moment.headshotCount / moment.killCount : 0,
    moment.evidence.knownHeadshots > 0,
  );
  add("weapon", 1, isWeaponSpecific(moment));
  add("ace", 1, moment.momentType === "ace");
  add(
    "consecutive",
    moment.evidence.slow || moment.killCount === 1 ? 0 : 1,
    moment.evidence.eventIndices.length > 1 || tags.length > 0,
  );
  add("special", Math.max(0, ...tags.map((tag) => tagValue[tag])), tags.length > 0);
  add("evidenceCompleteness", evidenceCompleteness(moment));

  const totalWeight = Object.values(values).reduce(
    (total, factor) => total + factor.weight,
    0,
  );
  if (totalWeight === 0) {
    throw new Error("highlight_score_has_no_applicable_factors");
  }

  const factors = Object.fromEntries(
    Object.entries(values).map(([name, factor]) => [
      name,
      {
        value: factor.value,
        weight: factor.weight,
        points: Math.round(factor.value * factor.weight * 100) / 100,
      },
    ]),
  );
  const weightedPoints = Object.values(values).reduce(
    (total, factor) => total + factor.value * factor.weight,
    0,
  );

  return {
    score: Math.max(0, Math.min(100, Math.round(weightedPoints / totalWeight * 100))),
    factors,
    weights: { ...weights },
  };
}
