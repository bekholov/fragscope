export type SteamProfile = {
  steamId: string;
  personaName: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
  communityVisibilityState: number | null;
  raw: unknown;
};

export type SteamCs2UnavailableReason =
  | "private_or_restricted"
  | "rate_limited"
  | "temporarily_unavailable"
  | "not_returned";

export type SteamCs2Statistics = {
  source: "steam";
  appId: 730;
  profile: {
    personaName: string | null;
    avatarUrl: string | null;
    profileUrl: string | null;
    communityVisibilityState: number | null;
  };
  ownership:
    | {
        status: "owned";
        playtimeForeverMinutes: number | null;
        playtimeTwoWeeksMinutes: number | null;
      }
    | {
        status: "unavailable";
        reason: SteamCs2UnavailableReason;
      };
  playerStats:
    | {
        status: "available";
        stats: Array<{ name: string; value: number | string }>;
      }
    | {
        status: "unavailable";
        reason: SteamCs2UnavailableReason;
      };
  achievements:
    | {
        status: "available";
        items: Array<{
          name: string;
          achieved: boolean;
          unlockTime: number | null;
        }>;
      }
    | {
        status: "unavailable";
        reason: SteamCs2UnavailableReason;
      };
  fetchedAt: string;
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

export type FaceitMatchDetails = {
  demoUrls: string[];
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
  getMatchDetails(matchId: string): Promise<FaceitMatchDetails>;
  getMatchStats(matchId: string, faceitId: string): Promise<FaceitPlayerMatchStats | null>;
  getPlayerStatistics(faceitId: string, period: string): Promise<PlayerStatistics>;
}
