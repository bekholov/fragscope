import { randomUUID } from "node:crypto";
import { pool } from "../db/pool.js";
import { config } from "../config.js";
import { R2Error } from "../storage/r2.js";
import { createVideoStorage } from "./r2VideoStorage.js";
import { escapeTelegramHtml, mapTitle, type AppLanguage } from "./momentText.js";
import { logWorkerError, telegramApiRequest, TelegramBotApiError } from "./telegramApi.js";
import {
  clipCaption,
  clipFailureScreen,
  clipKeyboard,
  telegramSiteUrl,
} from "./telegramBot.js";
import { botCopy } from "./telegramBotCopy.js";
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
       video.storage_id, video.file_size_bytes, video.sha256,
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
  }>(
    `SELECT video.id AS video_id, video.duration_ms, video.width, video.height,
            moment.moment_type, moment.round_number, moment.kill_count,
            moment.headshot_count, parsed.map_name,
            COALESCE(bot_user.language, 'uz') AS language,
            commentary.title AS ai_title, render.is_automatic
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
    caption: row.is_automatic
      ? `${botCopy[row.language].autoCaption}\n${caption}`
      : caption,
    replyMarkup: clipKeyboard(row.language, telegramSiteUrl(config), row.video_id),
    durationMs: row.duration_ms,
    width: row.width,
    height: row.height,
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

// Takes one clip that the person asked for and that failed for good. Clips the
// bot started by itself fail quietly: nobody is waiting for them.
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
         AND render.is_automatic = FALSE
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

// Trying again would not help, for example when the person blocked the bot.
function refusedByTelegram(error: unknown): boolean {
  return error instanceof TelegramBotApiError &&
    error.httpStatus >= 400 && error.httpStatus < 500 && error.httpStatus !== 429;
}

// Returns false when Telegram could not be reached and the notice should wait.
export async function sendFailedClipNotice(
  clip: FailedClip,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const screen = clipFailureScreen(clip, clip.language);
  try {
    await telegramApiRequest(token, "sendMessage", {
      chat_id: clip.chat_id,
      text: screen.text,
      parse_mode: "HTML",
      reply_markup: { inline_keyboard: screen.buttons },
    }, fetcher, AbortSignal.timeout(15_000));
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

type EmptyMatch = {
  job_id: string;
  chat_id: string;
  language: AppLanguage;
  map_name: string | null;
};

// Takes one match in which the person had no moment (processingWorker.ts marks
// it), for people who expect a clip after every match.
export async function claimEmptyMatch(): Promise<EmptyMatch | null> {
  const result = await pool.query<EmptyMatch>(
    `WITH candidate AS (
       SELECT job.id, account.provider_user_id AS chat_id
       FROM highlight_jobs job
       JOIN telegram_notification_preferences preference
         ON preference.user_id = job.user_id
        AND preference.clips_enabled AND preference.auto_clips_enabled
       JOIN provider_accounts account
         ON account.user_id = job.user_id
        AND account.provider = 'telegram'
        AND account.verified_at IS NOT NULL
       WHERE job.status IN ('completed', 'blocked')
         AND job.error_code = 'no_own_moments'
         AND job.updated_at > NOW() - INTERVAL '1 day'
       ORDER BY job.updated_at
       FOR UPDATE OF job SKIP LOCKED
       LIMIT 1
     )
     UPDATE highlight_jobs job
     SET error_code = CASE WHEN job.status = 'blocked' THEN 'no_highlights_detected' END
     FROM candidate, faceit_demo_parses parsed
     WHERE job.id = candidate.id AND parsed.highlight_job_id = job.id
     RETURNING job.id AS job_id, candidate.chat_id, parsed.map_name,
       COALESCE((SELECT bot_user.language FROM telegram_bot_users bot_user
         WHERE bot_user.telegram_user_id = candidate.chat_id), 'uz') AS language`,
  );
  return result.rows[0] ?? null;
}

// Returns false when Telegram could not be reached and the notice should wait.
export async function sendEmptyMatchNotice(
  match: EmptyMatch,
  token: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const t = botCopy[match.language];
  const map = mapTitle(match.map_name);
  try {
    await telegramApiRequest(token, "sendMessage", {
      chat_id: match.chat_id,
      text: t.noMoments(map && escapeTelegramHtml(map)),
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [[
          { text: t.buttonMoments, callback_data: "moments" },
          { text: t.buttonMenu, callback_data: "home" },
        ]],
      },
    }, fetcher, AbortSignal.timeout(15_000));
    return true;
  } catch (error) {
    logWorkerError("telegram_empty_match_notice", error, token);
    if (refusedByTelegram(error)) return true;
    await pool.query(
      `UPDATE highlight_jobs SET error_code = 'no_own_moments'
       WHERE id = $1 AND status IN ('completed', 'blocked')`,
      [match.job_id],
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
         telegram_file_id = COALESCE($4, telegram_file_id),
         locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2
       AND locked_by = $3 AND status = 'processing'`,
    [job.id, job.user_id, workerId, fileId],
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
    const token = config.TELEGRAM_BOT_TOKEN;
    if (!token) {
      throw new TelegramDeliveryError("telegram_bot_not_configured", false);
    }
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
    // Longer than the upload timeout, or another worker sends the clip twice.
    leaseSeconds: Math.max(120, config.DEMO_JOB_LEASE_SECONDS),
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
      const emptyMatch = await claimEmptyMatch();
      if (emptyMatch && await sendEmptyMatchNotice(emptyMatch, config.TELEGRAM_BOT_TOKEN)) continue;
      await new Promise((resolve) => setTimeout(resolve, options.pollMs));
      continue;
    }
    await processTelegramDelivery(job, workerId, options.retryBaseSeconds);
  }
}
