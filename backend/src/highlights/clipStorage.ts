import type { PoolClient } from "pg";
import { pool } from "../db/pool.js";
import {
  lockActiveSubscriptionPlan,
  usualClipBytes,
  type ActiveSubscriptionPlan,
} from "./subscriptions.js";
import { limitText } from "./limitText.js";
import { mapTitle, momentTitle, type AppLanguage } from "./momentText.js";
import { refusedByTelegram, type TelegramApiMethod } from "./telegramApi.js";
import { removeClip, removeClipFiles, type RemovedClip } from "./videoDeletion.js";

/** Marks a clip so that it is never deleted to make room, or takes the mark off. */
export async function keepClip(userId: string, videoId: string, keep: boolean): Promise<boolean> {
  const changed = await pool.query(
    "UPDATE highlight_videos SET is_kept = $3 WHERE id = $1 AND user_id = $2",
    [videoId, userId, keep],
  );
  return Boolean(changed.rowCount);
}

async function lockStoredBytes(client: PoolClient, userId: string): Promise<number> {
  await client.query(
    `INSERT INTO user_video_storage_usage (user_id)
     VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
  const stored = await client.query<{ bytes: string }>(
    `SELECT stored_video_bytes AS bytes
     FROM user_video_storage_usage WHERE user_id = $1 FOR UPDATE`,
    [userId],
  );
  return Number(stored.rows[0]?.bytes ?? 0);
}

// Clips that may go, the oldest first.
async function spareClips(client: PoolClient, userId: string) {
  const { rows } = await client.query<{ id: string; bytes: string }>(
    `SELECT id, file_size_bytes + COALESCE(thumbnail_file_size_bytes, 0)
              + COALESCE(vertical_file_size_bytes, 0) AS bytes
     FROM highlight_videos WHERE user_id = $1 AND NOT is_kept
     ORDER BY created_at, id FOR UPDATE`,
    [userId],
  );
  return rows.map((row) => ({ id: row.id, bytes: Number(row.bytes) }));
}

/** False when every clip is marked and a new one would not fit. */
export async function hasRoomForClips(
  client: PoolClient,
  userId: string,
  plan: ActiveSubscriptionPlan,
  count: number,
): Promise<boolean> {
  if (!plan.window || plan.storageGraceUntil) return true;
  const kept = await client.query<{ bytes: string }>(
    `SELECT COALESCE(SUM(file_size_bytes + COALESCE(thumbnail_file_size_bytes, 0)
              + COALESCE(vertical_file_size_bytes, 0)), 0) AS bytes
     FROM highlight_videos WHERE user_id = $1 AND is_kept`,
    [userId],
  );
  return Number(kept.rows[0].bytes) + usualClipBytes * count <= plan.maxStorageBytes;
}

/**
 * Finds room for the first of `sizes` that fits, deleting the oldest unmarked
 * clips when the plan does that. Returns which one fits and the clips whose
 * files have to go after the commit, or null when none fits.
 */
export async function makeRoom(
  client: PoolClient,
  userId: string,
  plan: ActiveSubscriptionPlan,
  sizes: number[],
): Promise<{ size: number; removed: RemovedClip[] } | null> {
  const stored = await lockStoredBytes(client, userId);
  if (plan.window && plan.storageGraceUntil) return { size: sizes[0], removed: [] };
  const spare = plan.window ? await spareClips(client, userId) : [];
  const fixed = stored - spare.reduce((sum, clip) => sum + clip.bytes, 0);
  const size = sizes.find((bytes) => fixed + bytes <= plan.maxStorageBytes);
  if (size === undefined) return null;
  const removed: RemovedClip[] = [];
  let left = stored;
  for (const clip of spare) {
    if (left + size <= plan.maxStorageBytes) break;
    const gone = await removeClip(client, userId, clip.id);
    if (gone) removed.push(gone);
    left -= clip.bytes;
  }
  // Without spare clips this is the plain limit check of the old rules.
  return left + size <= plan.maxStorageBytes ? { size, removed } : null;
}

// Everyone whose plan deletes old clips, with what they keep now.
const windowedStorage = `
  FROM user_video_storage_usage storage
  JOIN user_subscriptions subscription
    ON subscription.user_id = storage.user_id
   AND subscription.status IN ('active', 'trialing')
   AND subscription.period_start <= NOW()
   AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
  JOIN subscription_plans plan ON plan.id = subscription.plan_id AND plan.window_days IS NOT NULL
  JOIN site_switches sale ON sale.name = 'plus' AND sale.enabled`;

/** Brings people back under their storage once their extra month is over. */
export async function trimStorage(
  removeFiles: (userId: string, clip: RemovedClip) => Promise<void> = removeClipFiles,
): Promise<number> {
  const over = await pool.query<{ user_id: string }>(
    `SELECT storage.user_id ${windowedStorage}
     WHERE storage.stored_video_bytes > plan.window_storage_bytes`,
  );
  let count = 0;
  for (const { user_id: userId } of over.rows) {
    const client = await pool.connect();
    const removed: RemovedClip[] = [];
    try {
      await client.query("BEGIN");
      const plan = await lockActiveSubscriptionPlan(client, userId);
      if (plan?.window && !plan.storageGraceUntil) {
        let left = await lockStoredBytes(client, userId);
        for (const clip of await spareClips(client, userId)) {
          if (left <= plan.maxStorageBytes) break;
          const gone = await removeClip(client, userId, clip.id);
          if (gone) removed.push(gone);
          left -= clip.bytes;
        }
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    for (const clip of removed) await removeFiles(userId, clip);
    count += removed.length;
  }
  return count;
}

/** Tells people in Telegram before their oldest clips start to go. */
export async function warnAboutStorage(
  call: (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<unknown>,
  onError: (error: unknown) => void,
  siteUrl: string | null,
): Promise<void> {
  const { rows } = await pool.query<{
    user_id: string; chat: string | null; language: AppLanguage; warned: string | null;
    about: "grace" | "full" | "kept" | null; limit_bytes: string; grace_until: Date | null;
    moment_type: string | null; map_name: string | null;
  }>(
    `SELECT state.*, telegram.provider_user_id AS chat,
            COALESCE(bot_user.language, 'uz') AS language,
            oldest.moment_type, oldest.map_name
     FROM (
       SELECT person.*, CASE
         WHEN stored > limit_bytes AND grace_until > NOW() THEN 'grace'
         WHEN grace_until > NOW() OR stored + $1::bigint <= limit_bytes THEN NULL
         WHEN has_spare THEN 'full'
         ELSE 'kept' END AS about
       FROM (
         SELECT storage.user_id, storage.stored_video_bytes AS stored,
                storage.warned_about AS warned, plan.window_storage_bytes AS limit_bytes,
                GREATEST(subscription.storage_grace_until,
                  CASE WHEN subscription.period_start < sale.updated_at
                    THEN sale.updated_at + INTERVAL '30 days' END) AS grace_until,
                EXISTS (SELECT 1 FROM highlight_videos video
                  WHERE video.user_id = storage.user_id AND NOT video.is_kept) AS has_spare
         ${windowedStorage}
       ) person
     ) state
     LEFT JOIN provider_accounts telegram
       ON telegram.user_id = state.user_id AND telegram.provider = 'telegram'
      AND telegram.verified_at IS NOT NULL
     LEFT JOIN telegram_bot_users bot_user ON bot_user.telegram_user_id = telegram.provider_user_id
     LEFT JOIN LATERAL (
       SELECT moment.moment_type, parsed.map_name
       FROM highlight_videos video
       JOIN faceit_demo_moments moment ON moment.id = video.moment_id
       JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
       WHERE video.user_id = state.user_id AND NOT video.is_kept
       ORDER BY video.created_at, video.id LIMIT 1
     ) oldest ON TRUE
     WHERE state.about IS DISTINCT FROM state.warned`,
    [usualClipBytes],
  );
  for (const row of rows) {
    if (row.about && row.chat) {
      const t = limitText[row.language];
      const clip = row.moment_type === null ? "" : [
        momentTitle(row.moment_type, row.language), mapTitle(row.map_name),
      ].filter(Boolean).join(", ");
      const size = t.size(Number(row.limit_bytes));
      const text = row.about === "grace" && row.grace_until
        ? t.botGrace(size, t.date(row.grace_until.toISOString()))
        : row.about === "full" ? t.botFull(size, clip) : t.botKept(size);
      try {
        await call("sendMessage", {
          chat_id: row.chat,
          text,
          ...(siteUrl ? {
            reply_markup: {
              inline_keyboard: [[{ text: t.openApp, web_app: { url: `${siteUrl}/app.html` } }]],
            },
          } : {}),
        });
      } catch (error) {
        onError(error);
        if (!refusedByTelegram(error)) continue;
      }
    }
    await pool.query(
      "UPDATE user_video_storage_usage SET warned_about = $2 WHERE user_id = $1",
      [row.user_id, row.about],
    );
  }
}
