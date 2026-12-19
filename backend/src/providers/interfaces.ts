export type SteamProfile = {
  steamId: string;
  personaName: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
  raw: unknown;
};

export type FaceitProfile = {
  faceitId: string;
  nickname: string | null;
  faceitLevel: number | null;
  faceitElo: number | null;
  region: string | null;
  country: string | null;
  raw: unknown;
  avatarUrl?: string | null;
  steamId?: string | null;
};

export type FaceitMatch = {
  providerMatchId: string;
  startedAt: string | null;
  finishedAt: string | null;
  status: string | null;
  region: string | null;
  competitionName: string | null;
  mode: string | null;
  map: string | null;
  result: string | null;
  score: unknown;
  raw: unknown;
};

export type FaceitPlayerMatchStats = {
  matchId: string;
  faceitId: string;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  headshots: number | null;
  headshotPercentage: number | null;
  kdRatio: number | null;
  map: string | null;
  result: string | null;
  won: boolean | null;
  raw: unknown;
};

export type PlayerStatistics = {
  provider: "steam" | "faceit";
  period: string;
  matches: number;
  wins: number;
  losses: number;
  winRate: number | null;
  kills: number;
  deaths: number;
  assists: number;
  kdRatio: number | null;
  headshots: number;
  headshotPercentage: number | null;
  elo: number | null;
  level: number | null;
  recentForm: string[];
  trend: number | null;
  raw: unknown;
};

export interface SteamApiService {
  getPlayerProfile(steamId: string): Promise<SteamProfile>;
}

export interface FaceitApiService {
  getPlayerByNickname(nickname: string): Promise<FaceitProfile>;
  getPlayerProfile(faceitId: string): Promise<FaceitProfile>;
  getMatchHistory(faceitId: string, limit?: number): Promise<FaceitMatch[]>;
  getMatchStats(matchId: string, faceitId: string): Promise<FaceitPlayerMatchStats | null>;
  getPlayerStatistics(faceitId: string, period: string): Promise<PlayerStatistics>;
}
