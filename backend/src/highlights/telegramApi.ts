import { readFile } from "node:fs/promises";
import { basename } from "node:path";

type TelegramApiResponse<T> = {
  ok?: unknown;
  result?: T;
  error_code?: unknown;
  description?: unknown;
  parameters?: { retry_after?: unknown };
};

// Form field name and the local file uploaded in it.
export type TelegramUpload = { field: string; path: string; type: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export type TelegramApiMethod =
  | "getUpdates"
  | "sendMessage"
  | "editMessageText"
  | "sendVideo"
  | "sendPhoto"
  | "editMessageCaption"
  | "editMessageMedia"
  | "copyMessage"
  | "setMyProfilePhoto"
  | "answerCallbackQuery"
  | "setMyCommands"
  | "setMyDescription"
  | "setMyShortDescription"
  | "setChatMenuButton";

function safeTelegramDiagnostic(value: string, token: string): string {
  const withoutToken = token ? value.replaceAll(token, "[redacted]") : value;
  return withoutToken
    .replace(/https?:\/\/api\.telegram\.org\/bot[^\s]+/gi, "[Telegram Bot API URL]")
    .replace(/[\r\n]/g, " ")
    .slice(0, 500);
}

export class TelegramBotApiError extends Error {
  readonly description: string | null;

  constructor(
    readonly httpStatus: number,
    readonly telegramErrorCode: number | null,
    description: string | null,
    token: string,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super("telegram_api_error");
    this.description = description
      ? safeTelegramDiagnostic(description, token)
      : null;
  }
}

export async function telegramApiRequest<T>(
  token: string,
  method: TelegramApiMethod,
  payload: Record<string, unknown>,
  fetcher: typeof fetch,
  signal?: AbortSignal,
  upload?: TelegramUpload,
): Promise<T> {
  let body: string | FormData = JSON.stringify(payload);
  if (upload) {
    body = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      body.set(key, typeof value === "string" ? value : JSON.stringify(value));
    }
    body.set(
      upload.field,
      new Blob([new Uint8Array(await readFile(upload.path))], { type: upload.type }),
      basename(upload.path),
    );
  }
  let response: Response;
  try {
    response = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      ...(upload ? {} : { headers: { "content-type": "application/json" } }),
      body,
      signal,
    });
  } catch (error) {
    const detail = error instanceof Error
      ? safeTelegramDiagnostic(error.message, token)
      : "Unknown network failure";
    throw new Error(`telegram_network_error: ${detail}`, { cause: error });
  }

  let decoded: unknown;
  try {
    decoded = await response.json();
  } catch {
    throw new TelegramBotApiError(
      response.status,
      null,
      "Telegram returned a non-JSON response",
      token,
    );
  }
  if (!isRecord(decoded)) {
    throw new TelegramBotApiError(
      response.status,
      null,
      "Telegram returned an invalid response body",
      token,
    );
  }
  const result = decoded as TelegramApiResponse<T>;
  if (!response.ok || result.ok !== true) {
    throw new TelegramBotApiError(
      response.status,
      typeof result.error_code === "number" ? result.error_code : null,
      typeof result.description === "string" ? result.description : null,
      token,
      typeof result.parameters?.retry_after === "number"
        ? result.parameters.retry_after
        : null,
    );
  }
  if (result.result === undefined) {
    throw new TelegramBotApiError(
      response.status,
      null,
      "Telegram returned no result",
      token,
    );
  }
  return result.result;
}

export function logWorkerError(stage: string, error: unknown, token: string): void {
  if (error instanceof TelegramBotApiError) {
    console.error(JSON.stringify({
      stage,
      code: "telegram_api_error",
      http_status: error.httpStatus,
      telegram_error_code: error.telegramErrorCode,
      telegram_description: error.description,
    }));
    return;
  }

  const message = error instanceof Error
    ? safeTelegramDiagnostic(error.message, token)
    : "Unknown failure";
  console.error(JSON.stringify({
    stage,
    code: message || "operation_failed",
  }));
}
