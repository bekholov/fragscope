import { randomUUID } from "node:crypto";
import { pool } from "../db/pool.js";
import { config } from "../config.js";
import { LocalPrivateVideoStorage } from "./videoStorage.js";
import {
  sendTelegramVideo,
  TelegramDeliveryError,
} from "./telegramNotifications.js";

type TelegramDeliveryJob = {
  id: string;
  user_id: string;
  chat_id: string;
  storage_id: string;
  file_size_bytes: string | number;
  sha256: string;
  attempts: number;
  max_attempts: number;
};

const storage = new LocalPrivateVideoStorage(
  config.VIDEO_STORAGE_DIR || undefined,
);

export async function claimNextTelegramDelivery(
  workerId: string,
  leaseSeconds: number,
): Promise<TelegramDeliveryJob | null> {
  await pool.query(
    `UPDATE telegram_video_deliveries
     SET status = 'failed', error_code = 'retry_limit_exceeded',
         locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
         updated_at = NOW()
     WHERE status = 'processing'
       AND (lease_expires_at IS NULL OR lease_expires_at <= NOW())
       AND attempts >= max_attempts`,
  );
  await pool.query(
    `UPDATE telegram_video_deliveries delivery
     SET status = 'blocked',
         error_code = CASE
           WHEN NOT EXISTS (
             SELECT 1 FROM telegram_notification_preferences preference
             WHERE preference.user_id = delivery.user_id
               AND preference.clips_enabled = TRUE
           ) THEN 'notifications_disabled'
           ELSE 'telegram_account_unlinked'
         END,
         updated_at = NOW()
     WHERE delivery.status = 'queued'
       AND (
         NOT EXISTS (
           SELECT 1 FROM telegram_notification_preferences preference
           WHERE preference.user_id = delivery.user_id
             AND preference.clips_enabled = TRUE
         )
         OR NOT EXISTS (
           SELECT 1 FROM provider_accounts account
           WHERE account.user_id = delivery.user_id
             AND account.provider = 'telegram'
             AND account.verified_at IS NOT NULL
         )
       )`,
  );

  const result = await pool.query<TelegramDeliveryJob>(
    `WITH candidate AS (
       SELECT delivery.id
       FROM telegram_video_deliveries delivery
       JOIN telegram_notification_preferences preference
         ON preference.user_id = delivery.user_id
        AND preference.clips_enabled = TRUE
       JOIN provider_accounts account
         ON account.user_id = delivery.user_id
        AND account.provider = 'telegram'
        AND account.verified_at IS NOT NULL
       JOIN highlight_videos video
         ON video.id = delivery.video_id
        AND video.user_id = delivery.user_id
       JOIN highlight_render_jobs render
         ON render.id = video.render_job_id
        AND render.user_id = delivery.user_id
        AND render.status = 'completed'
       WHERE delivery.attempts < delivery.max_attempts
         AND delivery.next_run_at <= NOW()
         AND (
           delivery.status = 'queued'
           OR (
             delivery.status = 'processing'
             AND (delivery.lease_expires_at IS NULL OR delivery.lease_expires_at <= NOW())
           )
         )
       ORDER BY delivery.next_run_at, delivery.created_at
       FOR UPDATE OF delivery SKIP LOCKED
       LIMIT 1
     )
     UPDATE telegram_video_deliveries delivery
     SET status = 'processing',
         attempts = delivery.attempts + 1,
         locked_at = NOW(),
         lease_expires_at = NOW() + ($2::int * INTERVAL '1 second'),
         locked_by = $1,
         error_code = NULL,
         updated_at = NOW()
     FROM candidate, highlight_videos video, provider_accounts account
     WHERE delivery.id = candidate.id
       AND video.id = delivery.video_id
       AND video.user_id = delivery.user_id
       AND account.user_id = delivery.user_id
       AND account.provider = 'telegram'
       AND account.verified_at IS NOT NULL
     RETURNING delivery.id, delivery.user_id,
       account.provider_user_id AS chat_id,
       video.storage_id, video.file_size_bytes, video.sha256,
       delivery.attempts, delivery.max_attempts`,
    [workerId, leaseSeconds],
  );
  return result.rows[0] ?? null;
}

async function completeTelegramDelivery(
  job: TelegramDeliveryJob,
  workerId: string,
): Promise<void> {
  await pool.query(
    `UPDATE telegram_video_deliveries
     SET status = 'sent', error_code = NULL, sent_at = NOW(),
         locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
       AND locked_by = $3 AND status = 'processing'`,
    [job.id, job.user_id, workerId],
  );
}

async function failTelegramDelivery(
  job: TelegramDeliveryJob,
  workerId: string,
  error: TelegramDeliveryError,
  retryBaseSeconds: number,
): Promise<void> {
  const retry = error.retryable && job.attempts < job.max_attempts;
  await pool.query(
    `UPDATE telegram_video_deliveries
     SET status = $4::varchar,
         error_code = $5,
         next_run_at = CASE WHEN $4::varchar = 'queued'
           THEN NOW() + ($6::int * INTERVAL '1 second')
           ELSE next_run_at END,
         locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
       AND locked_by = $3 AND status = 'processing'`,
    [
      job.id,
      job.user_id,
      workerId,
      error.code === "telegram_video_exceeds_limit" ? "blocked" : retry ? "queued" : "failed",
      error.code,
      Math.min(300, retryBaseSeconds * 2 ** Math.max(0, job.attempts - 1)),
    ],
  );
}

async function processTelegramDelivery(
  job: TelegramDeliveryJob,
  workerId: string,
  retryBaseSeconds: number,
): Promise<void> {
  try {
    const path = await storage.resolveVerifiedFile(
      job.user_id,
      job.storage_id,
      Number(job.file_size_bytes),
      job.sha256,
    );
    if (!config.TELEGRAM_BOT_TOKEN) {
      throw new TelegramDeliveryError("telegram_bot_not_configured", false);
    }
    await sendTelegramVideo(
      config.TELEGRAM_BOT_TOKEN,
      job.chat_id,
      path,
      config.TELEGRAM_MAX_VIDEO_BYTES,
    );
    await completeTelegramDelivery(job, workerId);
  } catch (error) {
    const deliveryError = error instanceof TelegramDeliveryError
      ? error
      : new TelegramDeliveryError("telegram_video_integrity_failed", false);
    await failTelegramDelivery(job, workerId, deliveryError, retryBaseSeconds);
    console.error(JSON.stringify({
      stage: "telegram_delivery",
      code: deliveryError.code,
    }));
  }
}

export async function runTelegramDeliveryWorker(options: {
  pollMs: number;
  leaseSeconds: number;
  retryBaseSeconds: number;
  signal: AbortSignal;
}): Promise<void> {
  if (!config.TELEGRAM_BOT_TOKEN) {
    throw new Error("TELEGRAM_BOT_TOKEN is required to run the delivery worker");
  }
  const workerId = `telegram-${process.pid}-${randomUUID()}`;
  while (!options.signal.aborted) {
    const job = await claimNextTelegramDelivery(
      workerId,
      options.leaseSeconds,
    );
    if (!job) {
      await new Promise((resolve) => setTimeout(resolve, options.pollMs));
      continue;
    }
    await processTelegramDelivery(job, workerId, options.retryBaseSeconds);
  }
}
