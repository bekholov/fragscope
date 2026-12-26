import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { withNishonEmoji } from "./telegramEmoji.js";

type TelegramApiResponse<T> = {
  ok?: unknown;
  result?: T;
  error_code?: unknown;
  description?: unknown;
  parameters?: { retry_after?: unknown };
};

// Form field name and the local file, or the bytes, uploaded in it.
export type TelegramUpload =
  & { field: string; type: string }
  & ({ path: string } | { data: Uint8Array; name: string });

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
  | "editMessageReplyMarkup"
  | "setMessageReaction"
  | "setMyName"
  | "setMyProfilePhoto"
  | "answerCallbackQuery"
  | "setMyCommands"
  | "setMyDescription"
  | "setMyShortDescription"
  | "setChatMenuButton"
  | "getMe"
  | "getChatMember"
  | "getChatAdministrators"
  | "getStickerSet"
  | "createNewStickerSet"
  | "addStickerToSet"
  | "replaceStickerInSet";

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

// Trying again would not help, for example when the person blocked the bot.
export function refusedByTelegram(error: unknown): boolean {
  return error instanceof TelegramBotApiError &&
    error.httpStatus >= 400 && error.httpStatus < 500 && error.httpStatus !== 429;
}

/** Whether a message refused with Nishon's emoji may be sent with ordinary ones. */
const mayBeTheEmoji = (error: unknown): boolean =>
  error instanceof TelegramBotApiError && error.httpStatus === 400 &&
  // These say nothing about the emoji, and a second try would undo the message.
  !/not modified|chat not found|message to edit|can't be edited/i.test(error.description ?? "");

export async function telegramApiRequest<T>(
  token: string,
  method: TelegramApiMethod,
  payload: Record<string, unknown>,
  fetcher: typeof fetch,
  signal?: AbortSignal,
  upload?: TelegramUpload,
): Promise<T> {
  const ours = withNishonEmoji(payload);
  if (ours) {
    try {
      return await request<T>(token, method, ours, fetcher, signal, upload);
    } catch (error) {
      if (!mayBeTheEmoji(error)) throw error;
    }
  }
  return request<T>(token, method, payload, fetcher, signal, upload);
}

async function request<T>(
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
      new Blob(
        [new Uint8Array("path" in upload ? await readFile(upload.path) : upload.data)],
        { type: upload.type },
      ),
      "path" in upload ? basename(upload.path) : upload.name,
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
