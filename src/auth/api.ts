export type AuthAccount = {
  provider: string;
  provider_user_id: string;
  display_name: string | null;
  avatar_url: string | null;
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
      };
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

export async function getAuthSession(): Promise<AuthSessionResponse> {
  const response = await fetch(`${apiBaseUrl}/api/auth/session`, {
    credentials: "include",
  });
  if (response.status === 401) return { authenticated: false };
  if (!response.ok) throw new Error("Unable to read authentication session");
  return response.json();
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
