type TelegramApiResponse<T> = {
  ok?: unknown;
  result?: T;
  error_code?: unknown;
  description?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export type TelegramApiMethod =
  | "getUpdates"
  | "sendMessage"
  | "editMessageText"
  | "sendVideo"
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
): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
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
