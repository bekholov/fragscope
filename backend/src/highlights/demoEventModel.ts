export type DemoTeam = "CT" | "TERRORIST";

export type ParsedDemoPlayer = {
  steamId: string;
  name: string | null;
  teamNumber: number | null;
};

export type ParsedDemoRound = {
  roundNumber: number;
  startTick: number;
  endTick: number | null;
  winnerTeam: DemoTeam | null;
};

export type ParsedKillEvent = {
  eventIndex: number;
  roundNumber: number | null;
  tick: number;
  timestampMs: number | null;
  killerSteamId: string | null;
  killerName: string | null;
  victimSteamId: string | null;
  victimName: string | null;
  assisterSteamId: string | null;
  killerTeam: DemoTeam | null;
  victimTeam: DemoTeam | null;
  weapon: string | null;
  isHeadshot: boolean | null;
};

export type ParsedAlivePlayer = {
  steamId: string | null;
  name: string | null;
  team: DemoTeam | null;
  isAlive: boolean | null;
};

export type ParsedAliveSnapshot = {
  roundNumber: number;
  tick: number;
  complete: boolean;
  players: ParsedAlivePlayer[];
};

export type ParsedDemo = {
  mapName: string | null;
  tickRate: number | null;
  matchStartTick: number;
  totalTicks: number | null;
  players: ParsedDemoPlayer[];
  rounds: ParsedDemoRound[];
  kills: ParsedKillEvent[];
  aliveSnapshots: ParsedAliveSnapshot[];
};

export type DetectedMomentType =
  | "double_kill"
  | "triple_kill"
  | "quad_kill"
  | "ace"
  | "awp_multi_kill"
  | "ak47_multi_kill"
  | "headshot_streak"
  | "clutch_1v1"
  | "clutch_1v2"
  | "clutch_1v3"
  | "clutch_1v4"
  | "clutch_1v5";

export type DetectedMoment = {
  momentKey: string;
  momentType: DetectedMomentType;
  roundNumber: number;
  playerSteamId: string;
  weapon: string | null;
  killCount: number;
  headshotCount: number;
  /** First and last tick of the action a clip has to show. */
  startTick: number;
  endTick: number;
  tick: number;
  timestampMs: number | null;
  evidence: {
    eventIndices: number[];
    completeAliveSnapshot: boolean;
    opponentsRemaining: number | null;
    roundWinner: DemoTeam | null;
    knownHeadshots: number;
    unknownHeadshots: number;
    /** The kills are further apart than a real multi-kill. */
    slow?: true;
  };
};

export type DemoParserOutput = ParsedDemo;
