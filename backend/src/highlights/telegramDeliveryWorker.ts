import { randomUUID } from "node:crypto";
import { pool } from "../db/pool.js";
import { config } from "../config.js";
import { R2Error } from "../storage/r2.js";
import { channelScreen, holdClip, isChannelMember } from "./channelMembership.js";
import { createVideoStorage } from "./r2VideoStorage.js";
import { botCopy } from "./telegramBotCopy.js";
import { claimMatchReport, sendMatchReport } from "./matchReport.js";
import type { AppLanguage } from "./momentText.js";
import {
  logWorkerError,
  refusedByTelegram,
  telegramApiRequest,
  type TelegramApiMethod,
} from "./telegramApi.js";
import { telegramBotStore } from "./telegramBotStore.js";
import {
  clipCaption,
  clipFailureScreen,
  clipKeyboard,
  failurePicture,
  telegramSiteUrl,
} from "./telegramBot.js";
import {
  sendTelegramVideo,
  TelegramDeliveryError,
  type TelegramVideoDetails,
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
  send_vertical: boolean;
};

const storage = createVideoStorage();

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
       CASE WHEN delivery.send_vertical THEN video.vertical_storage_id
         ELSE video.storage_id END AS storage_id,
       CASE WHEN delivery.send_vertical THEN video.vertical_file_size_bytes
         ELSE video.file_size_bytes END AS file_size_bytes,
       CASE WHEN delivery.send_vertical THEN video.vertical_sha256
         ELSE video.sha256 END AS sha256,
       delivery.send_vertical,
       delivery.attempts, delivery.max_attempts`,
    [workerId, leaseSeconds],
  );
  return result.rows[0] ?? null;
}

export async function loadDeliveryDetails(
  job: Pick<TelegramDeliveryJob, "id" | "user_id" | "chat_id">,
): Promise<TelegramVideoDetails> {
  const result = await pool.query<{
    duration_ms: number;
    width: number;
    height: number;
    moment_type: string;
    round_number: number;
    kill_count: number;
    headshot_count: number;
    map_name: string | null;
    language: AppLanguage;
    ai_title: string | null;
    is_automatic: boolean;
    video_id: string;
    send_vertical: boolean;
    has_vertical: boolean;
  }>(
    `SELECT video.id AS video_id, video.duration_ms, video.width, video.height,
            moment.moment_type, moment.round_number, moment.kill_count,
            moment.headshot_count, parsed.map_name,
            COALESCE(bot_user.language, 'uz') AS language,
            commentary.title AS ai_title, render.is_automatic,
            delivery.send_vertical, video.vertical_storage_id IS NOT NULL AS has_vertical
     FROM telegram_video_deliveries delivery
     JOIN highlight_videos video
       ON video.id = delivery.video_id AND video.user_id = delivery.user_id
     JOIN highlight_render_jobs render ON render.id = video.render_job_id
     JOIN faceit_demo_moments moment ON moment.id = video.moment_id
     JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
     LEFT JOIN telegram_bot_users bot_user ON bot_user.telegram_user_id = $3
     LEFT JOIN moment_commentaries commentary
       ON commentary.moment_id = moment.id
      AND commentary.user_id = delivery.user_id
      AND commentary.language = COALESCE(bot_user.language, 'uz')
     WHERE delivery.id = $1 AND delivery.user_id = $2`,
    [job.id, job.user_id, job.chat_id],
  );
  const row = result.rows[0];
  if (!row) return {};
  const caption = clipCaption({
    momentType: row.moment_type,
    mapName: row.map_name,
    roundNumber: row.round_number,
    killCount: row.kill_count,
    headshotCount: row.headshot_count,
  }, row.language, row.ai_title);
  return {
    caption: row.is_automatic && !row.send_vertical
      ? `${botCopy[row.language].autoCaption}\n${caption}`
      : caption,
    replyMarkup: clipKeyboard(
      row.language,
      telegramSiteUrl(config),
      row.video_id,
      row.send_vertical ? "wide" : row.has_vertical ? "vertical" : null,
    ),
    durationMs: row.duration_ms,
    // The vertical copy has the same sides, turned.
    width: row.send_vertical ? row.height : row.width,
    height: row.send_vertical ? row.width : row.height,
  };
}

type FailedClip = {
  render_id: string;
  chat_id: string;
  language: AppLanguage;
  momentId: string;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  killCount: number;
  headshotCount: number;
  errorCode: string | null;
};

// Takes one clip that failed for good, the gift clip too: it was promised.
export async function claimFailedClip(): Promise<FailedClip | null> {
  const result = await pool.query<FailedClip>(
    `WITH candidate AS (
       SELECT render.id, account.provider_user_id AS chat_id
       FROM highlight_render_jobs render
       JOIN telegram_notification_preferences preference
         ON preference.user_id = render.user_id AND preference.clips_enabled
       JOIN provider_accounts account
         ON account.user_id = render.user_id
        AND account.provider = 'telegram'
        AND account.verified_at IS NOT NULL
       WHERE render.status IN ('failed', 'blocked')
         AND render.failure_notified_at IS NULL
         AND render.entitlement_reserved = FALSE
         AND render.updated_at > NOW() - INTERVAL '1 day'
       ORDER BY render.updated_at
       FOR UPDATE OF render SKIP LOCKED
       LIMIT 1
     )
     UPDATE highlight_render_jobs render
     SET failure_notified_at = NOW()
     FROM candidate, faceit_demo_moments moment, faceit_demo_parses parsed
     WHERE render.id = candidate.id
       AND moment.id = render.moment_id
       AND parsed.id = render.parse_id
     RETURNING render.id AS render_id, candidate.chat_id,
       COALESCE((SELECT bot_user.language FROM telegram_bot_users bot_user
         WHERE bot_user.telegram_user_id = candidate.chat_id), 'uz') AS language,
       moment.id AS "momentId", moment.moment_type AS "momentType",
       parsed.map_name AS "mapName", moment.round_number AS "roundNumber",
       moment.kill_count AS "killCount", moment.headshot_count AS "headshotCount",
       render.error_code AS "errorCode"`,
  );
  return result.rows[0] ?? null;
}

// Returns false when Telegram could not be reached and the notice should wait.
export async function sendFailedClipNotice(
  clip: FailedClip,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const screen = clipFailureScreen(clip, clip.language);
  try {
    await telegramApiRequest(token, "sendPhoto", {
      chat_id: clip.chat_id,
      caption: screen.text,
      parse_mode: "HTML",
      // The next step opens a new message: Qoplon looks sad in this one.
      reply_markup: {
        inline_keyboard: screen.buttons.map((row) => row.map((button) =>
          button.callback_data
            ? { ...button, callback_data: `new:${button.callback_data}` }
            : button)),
      },
    }, fetcher, AbortSignal.timeout(30_000), {
      field: "photo", path: failurePicture(clip.errorCode), type: "image/jpeg",
    });
    return true;
  } catch (error) {
    logWorkerError("telegram_failure_notice", error, token);
    if (refusedByTelegram(error)) return true;
    await pool.query(
      `UPDATE highlight_render_jobs SET failure_notified_at = NULL
       WHERE id = $1 AND status IN ('failed', 'blocked')`,
      [clip.render_id],
    );
    return false;
  }
}

async function completeTelegramDelivery(
  job: TelegramDeliveryJob,
  workerId: string,
  fileId: string | null,
): Promise<void> {
  await pool.query(
    `UPDATE telegram_video_deliveries
     SET status = 'sent', error_code = NULL, sent_at = NOW(),
         telegram_file_id = CASE WHEN $5::boolean THEN telegram_file_id
           ELSE COALESCE($4, telegram_file_id) END,
         telegram_vertical_file_id = CASE WHEN $5::boolean
           THEN COALESCE($4, telegram_vertical_file_id)
           ELSE telegram_vertical_file_id END,
         locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
       AND locked_by = $3 AND status = 'processing'`,
    [job.id, job.user_id, workerId, fileId, job.send_vertical],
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

/** A person outside the channel gets the reason instead of the clip. */
export async function keptBack(
  job: Pick<TelegramDeliveryJob, "id" | "user_id" | "chat_id">,
  workerId: string,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const call = (method: TelegramApiMethod, payload: Record<string, unknown>) =>
    telegramApiRequest(token, method, payload, fetcher, AbortSignal.timeout(15_000));
  const report = (error: unknown) => logWorkerError("telegram_channel_check", error, token);
  if (await isChannelMember(call, job.chat_id, report)) return false;
  if (await holdClip(job, workerId)) {
    const { language } = await telegramBotStore.user(job.chat_id, "uz");
    const screen = channelScreen("held", language);
    await call("sendMessage", {
      chat_id: job.chat_id, text: screen.text, parse_mode: "HTML",
      reply_markup: { inline_keyboard: screen.buttons },
    }).catch(report);
  }
  return true;
}

async function processTelegramDelivery(
  job: TelegramDeliveryJob,
  workerId: string,
  retryBaseSeconds: number,
): Promise<void> {
  try {
    const token = config.TELEGRAM_BOT_TOKEN;
    if (!token) {
      throw new TelegramDeliveryError("telegram_bot_not_configured", false);
    }
    if (await keptBack(job, workerId, token)) return;
    const details = await loadDeliveryDetails(job);
    const fileId = await storage.withVerifiedFile(
      job.user_id,
      job.storage_id,
      Number(job.file_size_bytes),
      job.sha256,
      (path) => sendTelegramVideo(
        token,
        job.chat_id,
        path,
        config.TELEGRAM_MAX_VIDEO_BYTES,
        fetch,
        details,
      ),
    );
    await completeTelegramDelivery(job, workerId, fileId);
  } catch (error) {
    const deliveryError = error instanceof TelegramDeliveryError
      ? error
      : error instanceof R2Error && error.status !== 404
        ? new TelegramDeliveryError("video_storage_unavailable", true)
        : new TelegramDeliveryError("telegram_video_integrity_failed", false);
    await failTelegramDelivery(job, workerId, deliveryError, retryBaseSeconds);
    console.error(JSON.stringify({
      stage: "telegram_delivery",
      code: deliveryError.code,
    }));
  }
}

export function telegramDeliveryOptions() {
  return {
    pollMs: config.VIDEO_WORKER_POLL_MS,
    // Longer than fetching the clip from the storage and uploading it together,
    // or another worker sends it twice. On a slow line that took 140 seconds.
    leaseSeconds: Math.max(300, config.DEMO_JOB_LEASE_SECONDS),
    retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
  };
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
      const failedClip = await claimFailedClip();
      if (failedClip && await sendFailedClipNotice(failedClip, config.TELEGRAM_BOT_TOKEN)) continue;
      const report = await claimMatchReport();
      if (report && await sendMatchReport(report, config.TELEGRAM_BOT_TOKEN)) continue;
      await new Promise((resolve) => setTimeout(resolve, options.pollMs));
      continue;
    }
    await processTelegramDelivery(job, workerId, options.retryBaseSeconds);
  }
}
