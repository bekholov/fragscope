export type PlayerMatch = {
  provider_match_id: string;
  map: string | null;
  status: string | null;
  started_at: string | null;
  finished_at: string | null;
  result: string | null;
  score: unknown;
  kills?: number | null;
  deaths?: number | null;
  assists?: number | null;
  headshots?: number | null;
  headshot_percentage?: number | null;
  kd_ratio?: number | null;
  won?: boolean | null;
};

export type DashboardStatistics = {
  period: "7d" | "30d" | "90d" | "all";
  steam: {
    steam_id: string;
    persona_name: string | null;
    avatar_url: string | null;
    profile_url: string | null;
    fetched_at: string;
  } | null;
  faceit: {
    matches: number;
    wins: number;
    losses: number;
    win_rate: number | null;
    kills: number;
    deaths: number;
    assists: number;
    kd_ratio: number | null;
    headshots: number;
    headshot_percentage: number | null;
    elo: number | null;
    level: number | null;
    recent_form: string[];
    calculated_at: string;
  } | null;
  matches: PlayerMatch[];
  sync: Array<{
    provider: string;
    status: string;
    last_synced_at: string | null;
    next_sync_at: string;
    stale_after_seconds: number;
    attempt_count: number;
    last_error: string | null;
  }>;
};

const apiBaseUrl =
  (import.meta.env.VITE_FRAGSCOPE_API_URL as string | undefined)
    ?.replace(/\/$/, "") ?? "http://localhost:4000";

function csrfHeaders(): Record<string, string> {
  const csrfCookie = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("fragscope_csrf="));
  const csrfToken = csrfCookie?.slice("fragscope_csrf=".length);
  return csrfToken ? { "x-fragscope-csrf": csrfToken } : {};
}

export async function getDashboardStatistics(
  period: DashboardStatistics["period"] = "30d",
): Promise<DashboardStatistics> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/dashboard?period=${period}`,
    { credentials: "include" },
  );
  if (response.status === 401) {
    throw new Error("AUTHENTICATION_REQUIRED");
  }
  if (!response.ok) {
    throw new Error("STATISTICS_UNAVAILABLE");
  }
  return response.json();
}

export async function syncStatistics(
  period: DashboardStatistics["period"] = "30d",
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/player/sync`, {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify({ period }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "STATISTICS_SYNC_FAILED");
  }
}

export async function lookupFaceitProfile(nickname: string) {
  const response = await fetch(
    `${apiBaseUrl}/api/faceit/profile/${encodeURIComponent(nickname)}`,
  );
  if (!response.ok) {
    throw new Error("FACEIT_PROFILE_LOOKUP_FAILED");
  }
  return response.json();
}

export async function connectFaceit(nickname: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/accounts/faceit/connect`, {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...csrfHeaders(),
    },
    body: JSON.stringify({ nickname }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "FACEIT_LINK_FAILED");
  }
}
