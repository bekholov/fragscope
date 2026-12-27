import type { DetectedMomentType } from "./demoEventModel.js";

export type RepeatFacts = {
  /** Whose round it is: player, match and round together. */
  place: string;
  type: string;
  eventIndices: number[];
  /** A clip was asked for, so the moment has to stay. */
  hasClip: boolean;
};

const plainTypes = ["single_kill", "double_kill", "triple_kill", "quad_kill"];
const byKills: DetectedMomentType[] = ["single_kill", "double_kill", "triple_kill", "quad_kill", "ace"];

/** What to call every kill of a round, when a part of them was a moment. */
export function wholeRoundType(partType: string | null, kills: number): DetectedMomentType {
  const special = partType !== null && !plainTypes.includes(partType) && !partType.endsWith("_multi_kill");
  return special
    ? partType as DetectedMomentType
    : byKills[Math.min(Math.max(kills, 1), byKills.length) - 1];
}

function rank({ type, hasClip }: RepeatFacts): number {
  const byType = type.startsWith("clutch_")
    ? 5
    : type === "ace"
      ? 4
      : plainTypes.includes(type)
        ? 0
        : type === "awp_multi_kill" || type === "ak47_multi_kill"
          ? 1
          : type === "headshot_streak" ? 2 : 3;
  return byType + (hasClip ? 10 : 0);
}

/**
 * The same kills are often found under several names: two kills with an AK-47
 * are a double kill and an AK-47 multi-kill. Only the fullest, most telling
 * moment stays. A clutch is a story of its own and always stays.
 */
export function withoutRepeats<T>(items: T[], factsOf: (item: T) => RepeatFacts): T[] {
  const known = items.map((item, index) => {
    const facts = factsOf(item);
    return { facts, index, kills: new Set(facts.eventIndices), rank: rank(facts) };
  });
  return items.filter((_, index) => {
    const own = known[index];
    if (own.facts.hasClip || own.facts.type.startsWith("clutch_") || own.kills.size === 0) {
      return true;
    }
    return !known.some((other) =>
      other.index !== index &&
      other.facts.place === own.facts.place &&
      other.kills.size >= own.kills.size &&
      [...own.kills].every((kill) => other.kills.has(kill)) &&
      (other.kills.size > own.kills.size ||
        other.rank > own.rank ||
        (other.rank === own.rank && other.index < index)));
  });
}
