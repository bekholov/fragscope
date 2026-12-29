import type { Coach, DrillKind } from "../../backend/src/statistics/coachText";
import type { Growth } from "../../backend/src/statistics/growthText";
import type { ClipChoice } from "../components/clipSettings/clipSettingsText";
import { apiBaseUrl, telegramRequest } from "../telegramRequest";
import type {
  Achievements,
  ClipProgress,
  FaceitDemoMomentType,
  FaceitDemoProcessing,
  FriendList,
  Invite,
  Saves,
} from "../statistics/api";

export type AppLanguage = "uz" | "ru" | "en";

export type Account = {
  steamName: string | null;
  steamLinked: boolean;
  matchCodesSaved: boolean;
  delivery: boolean;
  clipsUsed: number;
  clipLimit: number | null;
  /** Null while the limit is a monthly one. */
  clipDays?: number | null;
  /** The day the next clip comes, when none is left now. */
  nextClipDay?: string | null;
  /** Null while a full storage simply takes no more clips. */
  storage?: {
    graceUntil: string | null; nextVideoId: string | null; full: boolean; limitBytes: number;
  } | null;
};
export type Me = { language: AppLanguage; newsEnabled: boolean; paperEnabled: boolean; account: Account | null };
export type Settings = {
  language: AppLanguage;
  delivery: boolean;
  news: boolean;
  paper: boolean;
};

export type Moment = {
  id: string;
  type: FaceitDemoMomentType;
  title: string;
  round: number;
  kills: number;
  headshots: number;
  weapon: string | null;
  score: number | null;
  clip: "queued" | "processing" | "completed" | "failed" | "blocked" | "cancelled" | null;
  progress: ClipProgress | null;
  problem: string | null;
  canCreate: boolean;
};
export type Match = {
  id: string;
  state: "ready" | "waiting" | "failed";
  map: string | null;
  rounds: number | null;
  player: FaceitDemoProcessing["player"];
  canClip: boolean;
  /** The recording holds what the teammates said. */
  hasVoices: boolean;
  /** Null when nothing tells when it was played. */
  playedAt: string | null;
  /** When it was added here, null while it is getting ready. */
  foundAt: string | null;
  moments: Moment[];
};
export type Clip = {
  id: string;
  momentId: string;
  type: FaceitDemoMomentType;
  title: string;
  map: string | null;
  round: number;
  kills: number;
  headshots: number;
  weapon: string | null;
  seconds: number;
  createdAt: string;
  video: string;
  hasVertical: boolean;
  /** The clip itself is 9:16, made for TikTok. */
  isVertical: boolean;
  picture: string | null;
  /** Path of the page anyone may open, null while the clip is private. */
  sharePath: string | null;
  /** Marked by the owner, so it is never deleted to make room. */
  kept?: boolean;
};

const request = telegramRequest("/api/app");

export const mediaUrl = (path: string) => `${apiBaseUrl}${path}`;

export const miniApi = {
  me: (signal: AbortSignal) => request<Me>("/me", { signal }),
  matches: (signal: AbortSignal) => request<{ matches: Match[] }>("/matches", { signal }),
  clips: (signal: AbortSignal) => request<{ clips: Clip[] }>("/clips", { signal }),
  createClip: (momentId: string, choice: ClipChoice) =>
    request<{ status: string }>(`/moments/${momentId}/clip`, { method: "POST", body: choice }),
  createRoundClip: (matchId: string, round: number, choice: ClipChoice) =>
    request<{ status: string }>(
      `/matches/${encodeURIComponent(matchId)}/rounds/${round}/clip`, { method: "POST", body: choice },
    ),
  sendClip: (clipId: string, vertical: boolean) =>
    request<{ status: "sent" | "queued" }>(`/clips/${clipId}/send`, {
      method: "POST", body: vertical ? { vertical: true } : {},
    }),
  deleteClip: (clipId: string) =>
    request<{ status: string }>(`/clips/${clipId}/delete`, { method: "POST" }),
  keepClip: (clipId: string, keep: boolean) =>
    request<{ kept: boolean }>(`/clips/${clipId}/keep`, { method: "POST", body: { keep } }),
  shareClip: (clipId: string, open: boolean) =>
    request<{ sharePath: string | null }>(`/clips/${clipId}/share`, {
      method: "POST", body: { open },
    }),
  achievements: (signal: AbortSignal) => request<Achievements>("/achievements", { signal }),
  saves: (signal: AbortSignal) => request<Saves>("/saves", { signal }),
  coach: (kind?: DrillKind | null) => kind === undefined
    ? request<Coach>("/coach")
    : request<Coach>("/coach", { method: "POST", body: { kind } }),
  sendAchievements: () => request<{ status: string }>("/achievements/send", { method: "POST" }),
  growth: () => request<Growth>("/growth"),
  friends: () => request<FriendList>("/friends"),
  invite: () => request<Invite>("/invite"),
  sendFriend: (steamId: string) =>
    request<{ status: string }>(`/friends/${encodeURIComponent(steamId)}/send`, { method: "POST" }),
  save: (settings: Partial<Settings>) =>
    request<{ status: string }>("/settings", { method: "POST", body: settings }),
};
