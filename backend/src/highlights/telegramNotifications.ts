import { withNishonEmoji } from "./telegramEmoji.js";
import { lstat, readFile } from "node:fs/promises";
import { config } from "../config.js";
import { pool } from "../db/pool.js";

export type TelegramNotificationSettings = {
  linked: boolean;
  enabled: boolean;
  botConfigured: boolean;
  maxVideoBytes: number;
};

export class TelegramDeliveryError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
  }
}

export async function getTelegramNotificationSettings(
  userId: string,
): Promise<TelegramNotificationSettings> {
  const result = await pool.query<{
    linked: boolean;
    clips_enabled: boolean | null;
  }>(
    `SELECT EXISTS (
       SELECT 1 FROM provider_accounts
       WHERE user_id = $1 AND provider = 'telegram' AND verified_at IS NOT NULL
     ) AS linked,
     preferences.clips_enabled
     FROM (SELECT $1::uuid AS user_id) requested_user
     LEFT JOIN telegram_notification_preferences preferences
       ON preferences.user_id = requested_user.user_id`,
    [userId],
  );
  return {
    linked: result.rows[0]?.linked ?? false,
    enabled: result.rows[0]?.clips_enabled ?? false,
    botConfigured: Boolean(config.TELEGRAM_BOT_TOKEN),
    maxVideoBytes: config.TELEGRAM_MAX_VIDEO_BYTES,
  };
}

export async function setTelegramClipNotifications(
  userId: string,
  enabled: boolean,
): Promise<TelegramNotificationSettings> {
  if (enabled && !config.TELEGRAM_BOT_TOKEN) {
    throw new TelegramDeliveryError("telegram_bot_not_configured", false);
  }
  if (enabled) {
    const linked = await pool.query(
      `SELECT 1 FROM provider_accounts
       WHERE user_id = $1 AND provider = 'telegram' AND verified_at IS NOT NULL`,
      [userId],
    );
    if (!linked.rowCount) {
      throw new TelegramDeliveryError("telegram_account_not_linked", false);
    }
  }

  await pool.query(
    `INSERT INTO telegram_notification_preferences (user_id, clips_enabled)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET
       clips_enabled = EXCLUDED.clips_enabled,
       updated_at = NOW()`,
    [userId, enabled],
  );
  if (!enabled) {
    await pool.query(
      `UPDATE telegram_video_deliveries
       SET status = 'blocked', error_code = 'notifications_disabled',
           updated_at = NOW()
       WHERE user_id = $1 AND status = 'queued'`,
      [userId],
    );
  }
  return getTelegramNotificationSettings(userId);
}

export type TelegramVideoDetails = {
  caption?: string;
  replyMarkup?: unknown;
  durationMs?: number;
  width?: number;
  height?: number;
};

// Returns Telegram's file id, which sends the same clip again without upload.
export async function sendTelegramVideo(
  token: string,
  chatId: string,
  videoPath: string,
  maxBytes: number,
  fetcher: typeof fetch = fetch,
  details: TelegramVideoDetails = {},
): Promise<string | null> {
  if (!/^\d{1,20}$/.test(chatId)) {
    throw new TelegramDeliveryError("telegram_chat_unavailable", false);
  }
  const fileInfo = await lstat(videoPath);
  if (fileInfo.isSymbolicLink() || !fileInfo.isFile()) {
    throw new TelegramDeliveryError("telegram_video_unavailable", false);
  }
  if (fileInfo.size <= 0 || fileInfo.size > maxBytes) {
    throw new TelegramDeliveryError("telegram_video_exceeds_limit", false);
  }

  let video: Buffer;
  try {
    video = await readFile(videoPath);
  } catch {
    throw new TelegramDeliveryError("telegram_video_unavailable", true);
  }
  if (video.length !== fileInfo.size || video.length > maxBytes) {
    throw new TelegramDeliveryError("telegram_video_integrity_failed", false);
  }

  const message = {
    caption: details.caption ?? "Nishon",
    parse_mode: "HTML",
    ...(details.replyMarkup ? { reply_markup: details.replyMarkup } : {}),
  };
  const body = new FormData();
  body.set("chat_id", chatId);
  body.set("supports_streaming", "true");
  const setMessage = (fields: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(fields)) {
      body.set(key, typeof value === "string" ? value : JSON.stringify(value));
    }
  };
  const withEmoji = withNishonEmoji(message);
  setMessage(withEmoji ?? message);
  // Without these, some Telegram apps show the clip square or with no length.
  if (details.width && details.height) {
    body.set("width", String(details.width));
    body.set("height", String(details.height));
  }
  if (details.durationMs) {
    body.set("duration", String(Math.max(1, Math.round(details.durationMs / 1000))));
  }
  body.set(
    "video",
    new Blob([new Uint8Array(video)], { type: "video/mp4" }),
    "nishon-klip.mp4",
  );

  const post = () => fetcher(`https://api.telegram.org/bot${token}/sendVideo`, {
    method: "POST",
    body,
    signal: AbortSignal.timeout(100_000),
  });
  let response: Response;
  try {
    response = await post();
    if (response.status === 400 && withEmoji) {
      // Without the owner's Premium the clip still goes, with ordinary emoji.
      setMessage(message);
      response = await post();
    }
  } catch {
    throw new TelegramDeliveryError("telegram_network_error", true);
  }
  if (response.status === 429 || response.status >= 500) {
    throw new TelegramDeliveryError("telegram_temporarily_unavailable", true);
  }
  if (!response.ok) {
    throw new TelegramDeliveryError("telegram_delivery_rejected", false);
  }

  let result: { ok?: unknown; result?: { video?: { file_id?: unknown } } };
  try {
    result = await response.json() as typeof result;
  } catch {
    throw new TelegramDeliveryError("telegram_invalid_response", true);
  }
  if (result.ok !== true) {
    throw new TelegramDeliveryError("telegram_delivery_rejected", false);
  }
  const fileId = result.result?.video?.file_id;
  return typeof fileId === "string" ? fileId : null;
}
