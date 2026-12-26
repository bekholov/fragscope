import type { FaceitDemoProcessing } from "./api";

export type MatchResult = {
  /** Null when the demo does not tell every round's winner. */
  score: string | null;
  outcome: "win" | "loss" | "draw" | null;
  kills: number;
  deaths: number;
  damagePerRound: number | null;
  kast: number | null;
  rating: number | null;
};

/** The same numbers the bot's match report shows. */
export function matchResult(match: Pick<FaceitDemoProcessing, "player" | "round_count">): MatchResult | null {
  const { player, round_count: rounds } = match;
  if (!player || !rounds) return null;
  const won = player.rounds_won;
  const lost = won === null ? null : rounds - won;
  return {
    score: won === null ? null : `${won}:${lost}`,
    outcome: won === null || lost === null
      ? null
      : won > lost ? "win" : won < lost ? "loss" : "draw",
    kills: player.kills,
    deaths: player.deaths,
    damagePerRound: player.damage === null ? null : Math.round(player.damage / rounds),
    kast: player.kast,
    rating: player.rating,
  };
}
