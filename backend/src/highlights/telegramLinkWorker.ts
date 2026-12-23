import { config } from "../config.js";
import { pool } from "../db/pool.js";
import {
  consumeTelegramLinkCode,
  isTelegramLinkCode,
  type TelegramLinkResult,
} from "./telegramLinking.js";

type TelegramMessage = {
  text?: unknown;
  chat?: { id?: unknown; type?: unknown };
  from?: {
    id?: unknown;
    is_bot?: unknown;
    username?: unknown;
    first_name?: unknown;
    last_name?: unknown;
    language_code?: unknown;
  };
};

type TelegramUpdate = {
  update_id?: unknown;
  message?: TelegramMessage;
};

type TelegramApiResponse<T> = {
  ok?: unknown;
  result?: T;
  error_code?: unknown;
  description?: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

type TelegramLanguage = "uz" | "ru" | "en";

const botMessages: Record<TelegramLanguage, Record<TelegramLinkResult | "start_required" | "private_only", string>> = {
  uz: {
    linked: "FRAGSCOPE akkauntingiz Telegram'ga muvaffaqiyatli ulandi.",
    already_linked: "Bu Telegram akkaunti FRAGSCOPE akkauntingizga allaqachon ulangan.",
    invalid_code: "Kod yaroqsiz, muddati tugagan yoki ishlatilgan. FRAGSCOPE profilidan yangi kod oling.",
    rate_limited: "Urinishlar soni oshib ketdi. 15 daqiqadan so'ng yangi kod bilan urinib ko'ring.",
    telegram_account_already_linked: "Bu Telegram akkaunti boshqa FRAGSCOPE akkauntiga ulangan.",
    fragscope_telegram_already_linked: "FRAGSCOPE akkauntingizda boshqa Telegram akkaunti ulangan.",
    start_required: "FRAGSCOPE profilidan yangi ulash kodini oling va /start <kod> yuboring.",
    private_only: "Ulash uchun bot bilan shaxsiy chatdan foydalaning.",
  },
  ru: {
    linked: "Ваш аккаунт FRAGSCOPE успешно привязан к Telegram.",
    already_linked: "Этот аккаунт Telegram уже привязан к вашему FRAGSCOPE.",
    invalid_code: "Код недействителен, истёк или уже использован. Получите новый код в профиле FRAGSCOPE.",
    rate_limited: "Слишком много попыток. Попробуйте через 15 минут с новым кодом.",
    telegram_account_already_linked: "Этот аккаунт Telegram привязан к другому аккаунту FRAGSCOPE.",
    fragscope_telegram_already_linked: "К вашему FRAGSCOPE уже привязан другой аккаунт Telegram.",
    start_required: "Получите новый код в профиле FRAGSCOPE и отправьте /start <код>.",
    private_only: "Для привязки используйте личный чат с ботом.",
  },
  en: {
    linked: "Your FRAGSCOPE account is now linked to Telegram.",
    already_linked: "This Telegram account is already linked to your FRAGSCOPE account.",
    invalid_code: "The code is invalid, expired, or already used. Get a new code in your FRAGSCOPE profile.",
    rate_limited: "Too many attempts. Try again in 15 minutes with a new code.",
    telegram_account_already_linked: "This Telegram account is linked to another FRAGSCOPE account.",
    fragscope_telegram_already_linked: "A different Telegram account is already linked to your FRAGSCOPE account.",
    start_required: "Get a new linking code in your FRAGSCOPE profile and send /start <code>.",
    private_only: "Use a private chat with the bot to link your account.",
  },
};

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

function telegramLanguage(value: unknown): TelegramLanguage {
  if (typeof value !== "string") return "en";
  if (value.toLowerCase().startsWith("uz")) return "uz";
  if (value.toLowerCase().startsWith("ru")) return "ru";
  return "en";
}

function safeTelegramId(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) {
    return null;
  }
  return String(value);
}

function parseStartCommand(text: unknown): { code: string | null; isStart: boolean } {
  if (typeof text !== "string") return { code: null, isStart: false };
  const command = text.trim().match(/^\/start(?:@[A-Za-z0-9_]+)?(?:\s+(\S+))?$/);
  if (!command) return { code: null, isStart: false };
  const code = command[1] ?? null;
  return {
    code: code && isTelegramLinkCode(code) ? code : null,
    isStart: true,
  };
}

export async function telegramApiRequest<T>(
  token: string,
  method: "getUpdates" | "sendMessage",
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

async function processUpdate(
  update: TelegramUpdate,
  token: string,
  fetcher: typeof fetch,
): Promise<void> {
  const message = update.message;
  const start = parseStartCommand(message?.text);
  if (!start.isStart || !message?.from) return;

  const chatId = safeTelegramId(message?.chat?.id);
  const telegramUserId = safeTelegramId(message?.from?.id);
  const language = telegramLanguage(message?.from?.language_code);
  let responseKey: TelegramLinkResult | "start_required" | "private_only";

  if (message.from.is_bot === true || !chatId || !telegramUserId) return;
  if (message.chat?.type !== "private" || chatId !== telegramUserId) {
    responseKey = "private_only";
  } else if (!start.code) {
    responseKey = "start_required";
  } else {
    const username = typeof message.from.username === "string"
      ? message.from.username
      : null;
    const fullName = [
      message.from.first_name,
      message.from.last_name,
    ].filter((part): part is string => typeof part === "string" && part.trim().length > 0)
      .join(" ");
    const displayName = username ?? (fullName || null);
    responseKey = await consumeTelegramLinkCode(
      telegramUserId,
      start.code,
      displayName,
    );
  }

  try {
    await telegramApiRequest(
      token,
      "sendMessage",
      { chat_id: chatId, text: botMessages[language][responseKey] },
      fetcher,
      AbortSignal.timeout(15_000),
    );
  } catch (error) {
    logWorkerError("telegram_link_worker_send_message", error, token);
  }
}

function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", finish);
      resolve();
    }, milliseconds);
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
  });
}

export async function runTelegramLinkWorker(options: {
  token: string;
  pollMs: number;
  signal: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<void> {
  const fetcher = options.fetcher ?? fetch;
  const lockClient = await pool.connect();
  const lock = await lockClient.query<{ acquired: boolean }>(
    "SELECT pg_try_advisory_lock(68123, 1) AS acquired",
  );
  if (!lock.rows[0]?.acquired) {
    lockClient.release();
    throw new Error("telegram_link_worker_already_running");
  }

  try {
    const state = await pool.query<{ update_offset: string | number }>(
      "SELECT update_offset FROM telegram_bot_state WHERE id = 1",
    );
    let offset = Number(state.rows[0]?.update_offset ?? 0);
    let nextAttemptCleanupAt = Date.now();

    while (!options.signal.aborted) {
      if (Date.now() >= nextAttemptCleanupAt) {
        try {
          await pool.query(
            `DELETE FROM telegram_link_attempts
             WHERE window_started_at < NOW() - INTERVAL '1 day'
               AND (blocked_until IS NULL OR blocked_until <= NOW())`,
          );
        } catch (error) {
          logWorkerError("telegram_link_worker_attempt_cleanup", error, options.token);
        }
        nextAttemptCleanupAt = Date.now() + 6 * 60 * 60 * 1000;
      }

      let updates: TelegramUpdate[];
      try {
        updates = await telegramApiRequest<TelegramUpdate[]>(
          options.token,
          "getUpdates",
          {
            offset,
            timeout: 20,
            allowed_updates: ["message"],
          },
          fetcher,
          AbortSignal.any([options.signal, AbortSignal.timeout(30_000)]),
        );
      } catch (error) {
        if (options.signal.aborted) break;
        logWorkerError("telegram_link_worker_get_updates", error, options.token);
        if (
          error instanceof TelegramBotApiError &&
          (error.httpStatus === 409 || error.telegramErrorCode === 409)
        ) {
          throw error;
        }
        await delay(Math.max(options.pollMs, 10_000), options.signal);
        continue;
      }

      for (const update of updates) {
        if (options.signal.aborted) break;
        try {
          await processUpdate(update, options.token, fetcher);
        } catch (error) {
          logWorkerError("telegram_link_worker_process_update", error, options.token);
          await delay(Math.max(options.pollMs, 10_000), options.signal);
          break;
        }
        const updateId = Number(update.update_id);
        if (Number.isSafeInteger(updateId) && updateId >= 0) {
          const nextOffset = Math.max(offset, updateId + 1);
          try {
            await pool.query(
              `UPDATE telegram_bot_state
               SET update_offset = GREATEST(update_offset, $1)
               WHERE id = 1`,
              [nextOffset],
            );
            offset = nextOffset;
          } catch (error) {
            logWorkerError("telegram_link_worker_persist_offset", error, options.token);
            await delay(Math.max(options.pollMs, 10_000), options.signal);
            break;
          }
        }
      }
    }
  } finally {
    await lockClient.query("SELECT pg_advisory_unlock(68123, 1)");
    lockClient.release();
  }
}

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

if (process.argv[1]?.endsWith("telegramLinkWorker.ts") || process.argv[1]?.endsWith("telegramLinkWorker.js")) {
  if (!config.TELEGRAM_BOT_TOKEN) {
    console.error(JSON.stringify({
      stage: "telegram_link_worker_startup",
      code: "telegram_bot_not_configured",
    }));
    process.exitCode = 1;
  } else {
    try {
      await runTelegramLinkWorker({
        token: config.TELEGRAM_BOT_TOKEN,
        pollMs: 2000,
        signal: controller.signal,
      });
    } catch {
      console.error(JSON.stringify({
        stage: "telegram_link_worker_startup",
        code: "worker_startup_failed",
      }));
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  }
}
