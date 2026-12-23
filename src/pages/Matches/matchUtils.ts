import type { PlayerMatch } from "../../statistics/api";

export type MatchCategory = "all" | "premier" | "competitive" | "faceit";

export type MatchSummary = {
  total: number;
  wins: number;
  winRate: number | null;
  averageKd: number | null;
};

export function filterPlayerMatches(
  matches: PlayerMatch[],
  category: MatchCategory,
  query: string,
): PlayerMatch[] {
  if (category === "premier" || category === "competitive") return [];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return matches;

  return matches.filter((match) =>
    [
      match.provider_match_id,
      match.map ?? "",
      match.result ?? "",
      match.finished_at ?? "",
      match.started_at ?? "",
    ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery)),
  );
}

export function getMatchKd(match: PlayerMatch): number | null {
  if (typeof match.kd_ratio === "number" && Number.isFinite(match.kd_ratio)) {
    return match.kd_ratio;
  }
  if (
    typeof match.kills === "number" &&
    typeof match.deaths === "number" &&
    match.deaths > 0
  ) {
    return match.kills / match.deaths;
  }
  return null;
}

export function summarizeMatches(matches: PlayerMatch[]): MatchSummary {
  const decidedMatches = matches.filter(
    (match) => match.won === true || match.won === false,
  );
  const wins = decidedMatches.filter((match) => match.won === true).length;
  const kdValues = matches
    .map(getMatchKd)
    .filter((value): value is number => value !== null);

  return {
    total: matches.length,
    wins,
    winRate: decidedMatches.length
      ? (wins / decidedMatches.length) * 100
      : null,
    averageKd: kdValues.length
      ? kdValues.reduce((total, value) => total + value, 0) / kdValues.length
      : null,
  };
}

export function formatMatchScore(score: unknown): string | null {
  if (!score || typeof score !== "object" || Array.isArray(score)) return null;
  const record = score as Record<string, unknown>;
  const faction1 = record.faction1;
  const faction2 = record.faction2;
  if (
    typeof faction1 === "number" &&
    Number.isFinite(faction1) &&
    typeof faction2 === "number" &&
    Number.isFinite(faction2)
  ) {
    return `${faction1} : ${faction2}`;
  }
  const scores = Object.values(record).filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  return scores.length === 2 ? `${scores[0]} : ${scores[1]}` : null;
}
