import { resolveApiBaseUrl } from "../apiBaseUrl";

export type AuthAccount = {
  provider: string;
  provider_user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  verified_at: string | null;
  linkage_status: "verified" | "unverified" | null;
};

export type AuthSessionResponse =
  | {
      authenticated: false;
    }
  | {
      authenticated: true;
      user: {
        id: string;
        accounts: AuthAccount[];
        // The owner of the site, who may open the admin panel.
        admin?: boolean;
      };
    };

export type SteamMatchHistoryCredentialStatus = {
    steamLinked: boolean;
    configured: boolean;
    updatedAt: string | null;
    lastSyncedAt?: string | null;
    syncErrorCode?: string | null;
};

const apiBaseUrl = resolveApiBaseUrl(
  import.meta.env.VITE_FRAGSCOPE_API_URL,
  import.meta.env.DEV,
);

export function csrfHeaders(): Record<string, string> {
  if (typeof document === "undefined") return {};
  const csrfCookie = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith("fragscope_csrf="));
  const csrfToken = csrfCookie?.slice("fragscope_csrf=".length);
  return csrfToken ? { "x-fragscope-csrf": csrfToken } : {};
}

export async function getAuthSession(): Promise<AuthSessionResponse> {
  const response = await fetch(`${apiBaseUrl}/api/auth/session`, {
    credentials: "include",
  });
  if (response.status === 401) return { authenticated: false };
  if (!response.ok) throw new Error("Unable to read authentication session");
  return response.json();
}

export async function getBackendHealth(): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/health`, {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Backend health check failed");
  const body = await response.json() as { status?: string };
  if (body.status !== "ok") throw new Error("Backend health check failed");
}

export async function authenticateTelegram(
  initData: string,
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/auth/telegram`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ initData }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "Telegram authentication failed");
  }
}

export function startSteamAuthentication(): void {
  window.location.assign(`${apiBaseUrl}/api/auth/steam/start`);
}

export async function logout(): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: csrfHeaders(),
  });
  if (!response.ok) throw new Error("Unable to end authentication session");
}

/** Deletes the account and everything kept about the person. */
export async function deleteAccount(): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/account`, {
    method: "DELETE",
    credentials: "include",
    headers: csrfHeaders(),
  });
  if (!response.ok) throw new Error("Unable to delete the account");
}

export async function refreshSession(): Promise<AuthSessionResponse> {
  const response = await fetch(`${apiBaseUrl}/api/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: csrfHeaders(),
  });
  if (response.status === 401) return { authenticated: false };
  if (!response.ok) throw new Error("Unable to refresh authentication session");
  return getAuthSession();
}

export async function unlinkProvider(
  provider: "steam" | "faceit" | "telegram",
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/accounts/${provider}`, {
    method: "DELETE",
    credentials: "include",
    headers: csrfHeaders(),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "Unable to unlink provider account");
  }
}

export async function getSteamMatchHistoryCredentialStatus(): Promise<SteamMatchHistoryCredentialStatus> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/steam/match-history-credentials`,
    { credentials: "include", cache: "no-store" },
  );
  if (!response.ok) {
    throw new Error(await getSafeApiErrorCode(response, "STEAM_CREDENTIAL_STATUS_FAILED"));
  }
  return response.json();
}

export async function saveSteamMatchHistoryCredentials(
  authenticationCode: string,
  matchToken: string,
): Promise<SteamMatchHistoryCredentialStatus> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/steam/match-history-credentials`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "content-type": "application/json",
        ...csrfHeaders(),
      },
      body: JSON.stringify({ authenticationCode, matchToken }),
    },
  );
  if (!response.ok) {
    throw new Error(await getSafeApiErrorCode(response, "STEAM_CREDENTIAL_SAVE_FAILED"));
  }
  return response.json();
}

export async function revokeSteamMatchHistoryCredentials(): Promise<void> {
  const response = await fetch(
    `${apiBaseUrl}/api/player/steam/match-history-credentials`,
    {
      method: "DELETE",
      credentials: "include",
      headers: csrfHeaders(),
    },
  );
  if (!response.ok) {
    throw new Error(await getSafeApiErrorCode(response, "STEAM_CREDENTIAL_REVOKE_FAILED"));
  }
}

async function getSafeApiErrorCode(
  response: Response,
  fallback: string,
): Promise<string> {
  const body = await response.json().catch(() => null) as
    | { code?: unknown }
    | null;
  return typeof body?.code === "string" ? body.code : fallback;
}
