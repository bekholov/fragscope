import { WebApp } from "../telegramWebApp";
import { resolveApiBaseUrl } from "../apiBaseUrl";

const apiBaseUrl = resolveApiBaseUrl(
  import.meta.env.VITE_FRAGSCOPE_API_URL,
  import.meta.env.DEV,
);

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

export class AdminApiError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

async function request<T>(path: string, method = "GET", signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api/admin${path}`, {
      method,
      signal,
      headers: { authorization: `tma ${WebApp.initData}` },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new AdminApiError("network");
  }
  const body = await response.json().catch(() => null) as { code?: unknown } | null;
  if (!response.ok || !body) {
    throw new AdminApiError(typeof body?.code === "string" ? body.code : "unknown");
  }
  return body as T;
}

export const adminApi = {
  overview: (signal: AbortSignal) =>
    request<{ overview: Overview; days: Day[] }>("/overview", "GET", signal),
  problems: (signal: AbortSignal) =>
    request<{ errors: ProblemGroup[]; clips: FailedClip[] }>("/problems", "GET", signal),
  users: (search: string, page: number, signal: AbortSignal) =>
    request<{ users: User[]; hasNext: boolean }>(
      `/users?${new URLSearchParams({ search, page: String(page) })}`, "GET", signal,
    ),
  user: (id: string, signal: AbortSignal) =>
    request<{ user: UserDetail }>(`/users/${id}`, "GET", signal),
  retryClip: (id: string) => request<{ status: string }>(`/clips/${id}/retry`, "POST"),
};
