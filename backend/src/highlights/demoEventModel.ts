export type DemoTeam = "CT" | "TERRORIST";

/** What made a kill unusual, rarest first. */
export const killTags = ["noscope", "blind_kill", "wallbang", "smoke_kill"] as const;
export type KillTag = (typeof killTags)[number];

export type ParsedPlayerStats = {
  kills: number;
  deaths: number;
  damage: number | null;
  roundsWon: number | null;
  assists: number;
  /** Rounds with a kill, an assist, survival or a traded death. */
  kastRounds: number | null;
};

export type ParsedDemoPlayer = {
  steamId: string;
  name: string | null;
  teamNumber: number | null;
  /** Totals of the match; null when the demo does not tell. */
  stats?: ParsedPlayerStats;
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
  tags?: KillTag[];
};

/** A teammate kept alive by killing the enemy who was shooting at them. */
export type ParsedSave = {
  /** The kill that did it. */
  eventIndex: number;
  roundNumber: number;
  saverSteamId: string;
  savedSteamId: string;
  /** What the teammate had left. */
  healthLeft: number;
  /** From the enemy's first hit to the kill. */
  reactionMs: number;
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
  /** Null when the demo does not tell who hit whom, or the time. */
  saves?: ParsedSave[] | null;
};

export type DetectedMomentType =
  /** Only when the player picks the round by hand. */
  | "single_kill"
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
  | "clutch_1v5"
  | KillTag;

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
    /** Unusual kills in the moment, rarest first. */
    tags?: KillTag[];
    /** The rarest tag of each unusual kill, by event index. */
    killTags?: Record<string, KillTag>;
  };
};

export type DemoParserOutput = ParsedDemo;
