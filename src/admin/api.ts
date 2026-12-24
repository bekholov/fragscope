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
};
export type Day = { day: string; users: number; matches: number; clips: number };
export type ProblemGroup = { stage: string; code: string; count: number; minutesAgo: number };
export type FailedClip = {
  id: string;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  userName: string | null;
  errorCode: string | null;
  failedAt: string;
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
};
export type UserDetail = User & {
  codesSaved: boolean;
  lastSyncedAt: string | null;
  syncError: string | null;
  plan: string | null;
  clipsUsed: number;
  clipLimit: number | null;
  storageBytes: number;
  failedClips: FailedClip[];
};

const request = telegramRequest("/api/admin");

export const adminApi = {
  overview: (signal: AbortSignal) =>
    request<{ overview: Overview; days: Day[] }>("/overview", { signal }),
  problems: (signal: AbortSignal) =>
    request<{ errors: ProblemGroup[]; clips: FailedClip[] }>("/problems", { signal }),
  users: (search: string, page: number, signal: AbortSignal) =>
    request<{ users: User[]; hasNext: boolean }>(
      `/users?${new URLSearchParams({ search, page: String(page) })}`, { signal },
    ),
  user: (id: string, signal: AbortSignal) =>
    request<{ user: UserDetail }>(`/users/${id}`, { signal }),
  retryClip: (id: string) => request<{ status: string }>(`/clips/${id}/retry`, { method: "POST" }),
};
