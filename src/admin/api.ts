import { csrfHeaders } from "../auth/api";
import { telegramRequest } from "../telegramRequest";

export type Overview = {
  users: number;
  usersToday: number;
  usersWeek: number;
  botUsers: number;
  botLinked: number;
  botBlocked: number;
  matches: number;
  clips: number;
  storageBytes: number;
  demosWaiting: number;
  rendersWaiting: number;
  oldestRenderMinutes: number | null;
  deliveriesWaiting: number;
  errorsToday: number;
  supportWaiting: number;
};
export type Day = { day: string; users: number; matches: number; clips: number };
export type ServiceName = "bot" | "sender" | "parser" | "finder" | "recorder" | "steam";
export type Service = {
  name: ServiceName;
  startedAt: string | null;
  lastSeenAt: string | null;
  running: boolean;
};
export type System = {
  databaseBytes: number;
  lastBackupAt: string | null;
  clipFiles: "r2" | "r2_unreachable" | "disk";
  configured: { telegramBot: boolean; steamKey: boolean; ai: boolean; dailyBackup: boolean };
};
export type ProblemKind = "clip" | "analysis" | "download" | "delivery" | "sync" | "upload";
export type Problem = {
  kind: ProblemKind;
  id: string;
  code: string | null;
  at: string;
  userId: string;
  userName: string | null;
  mapName: string | null;
  momentType: string | null;
  roundNumber: number | null;
};
export type QueuedClip = {
  id: string;
  userName: string | null;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  recording: boolean;
  createdAt: string;
  errorCode: string | null;
};
export type User = {
  id: string;
  createdAt: string;
  steamName: string | null;
  steamId: string | null;
  telegramName: string | null;
  telegramLinked: boolean;
  matches: number;
  clips: number;
  lastMatchAt: string | null;
  blocked: boolean;
  avatar?: string | null;
  codesSaved: boolean;
};
export type UserGroup = "all" | "played" | "waiting" | "blocked";
export type UserDetail = User & {
  lastSyncedAt: string | null;
  syncError: string | null;
  plan: string | null;
  planCode: string | null;
  plans: Array<{ code: string; name: string; clips: number; days?: number | null }>;
  clipsUsed: number;
  clipLimit: number | null;
  clipDays?: number | null;
  storageBytes: number;
  problems: Problem[];
};
export type SwitchName = "sign_ups" | "clips" | "auto_clips" | "demo_uploads" | "match_search" | "plus";
export type Notice = { enabled: boolean; uz: string; ru: string; en: string };
export type Settings = { switches: Record<SwitchName, boolean>; notice: Notice };
export type LogEntry = {
  id: string;
  adminId: string;
  action: string;
  subject: string | null;
  createdAt: string;
};

// Outside Telegram the owner is known by the site's own sign-in.
const request = telegramRequest("/api/admin", csrfHeaders);
const post = (path: string, body?: unknown) =>
  request<{ ok: true }>(path, { method: "POST", body });

export const adminApi = {
  overview: (signal: AbortSignal) =>
    request<{ overview: Overview; days: Day[]; services: Service[]; system: System }>(
      "/overview", { signal },
    ),
  problems: (signal: AbortSignal) =>
    request<{ problems: Problem[]; queue: QueuedClip[] }>("/problems", { signal }),
  users: (search: string, group: UserGroup, page: number, signal: AbortSignal) =>
    request<{ users: User[]; hasNext: boolean; counts?: Record<UserGroup, number> }>(
      `/users?${new URLSearchParams({ search, group, page: String(page) })}`, { signal },
    ),
  user: (id: string, signal: AbortSignal) =>
    request<{ user: UserDetail }>(`/users/${id}`, { signal }),
  settings: (signal: AbortSignal) => request<Settings>("/settings", { signal }),
  log: (before: string | null, signal: AbortSignal) =>
    request<{ entries: LogEntry[]; hasNext: boolean }>(
      before ? `/log?before=${before}` : "/log", { signal },
    ),
  retry: (problem: Problem) => post(`/problems/${problem.kind}/${problem.id}/retry`),
  hide: (problem: Problem) => post(`/problems/${problem.kind}/${problem.id}/hide`),
  cancelClip: (id: string) => post(`/queue/${id}/cancel`),
  setBlocked: (id: string, blocked: boolean) => post(`/users/${id}/blocked`, { blocked }),
  setPlan: (id: string, plan: string) => post(`/users/${id}/plan`, { plan }),
  addBonus: (id: string, clips: number) => post(`/users/${id}/bonus`, { clips }),
  setSwitch: (name: SwitchName, enabled: boolean) =>
    post(`/settings/switches/${name}`, { enabled }),
  setNotice: (notice: Notice) => post("/settings/notice", notice),
};
