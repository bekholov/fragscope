import { resolveApiBaseUrl } from "./apiBaseUrl";
import { WebApp } from "./telegramWebApp";

export const apiBaseUrl = resolveApiBaseUrl(
  import.meta.env.VITE_FRAGSCOPE_API_URL,
  import.meta.env.DEV,
);

export class TelegramRequestError extends Error {
  readonly code: string;
  // Words from the server for the person, in their language.
  readonly text: string | null;

  constructor(code: string, text: string | null = null) {
    super(code);
    this.code = code;
    this.text = text;
  }
}

// Requests of the mini apps carry the data Telegram signed instead of a cookie.
// With "siteHeaders" the page also works outside Telegram, by the site's session.
export function telegramRequest(prefix: string, siteHeaders?: () => Record<string, string>) {
  return async function request<T>(
    path: string,
    { method = "GET", signal, body }: {
      method?: "GET" | "POST";
      signal?: AbortSignal;
      body?: unknown;
    } = {},
  ): Promise<T> {
    const bySession = siteHeaders !== undefined && !WebApp.initData;
    let response: Response;
    try {
      response = await fetch(`${apiBaseUrl}${prefix}${path}`, {
        method,
        signal,
        ...(bySession ? { credentials: "include" as const } : {}),
        headers: {
          ...(bySession ? siteHeaders() : { authorization: `tma ${WebApp.initData}` }),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new TelegramRequestError("network");
    }
    const result = await response.json().catch(() => null) as
      { code?: unknown; message?: unknown } | null;
    if (!response.ok || !result) {
      throw new TelegramRequestError(
        typeof result?.code === "string" ? result.code : "unknown",
        typeof result?.message === "string" ? result.message : null,
      );
    }
    return result as T;
  };
}
