import { pool } from "../db/pool.js";
import type { AppLanguage } from "./momentText.js";
import { getSubscriptionOverview } from "./subscriptions.js";
import { consumeTelegramLinkCode, type TelegramLinkResult } from "./telegramLinking.js";
import { setTelegramClipNotifications } from "./telegramNotifications.js";

export type BotAccount = {
  userId: string;
  steamName: string | null;
  steamLinked: boolean;
  matchCodesSaved: boolean;
  notificationsEnabled: boolean;
  clipsUsed: number;
  clipLimit: number | null;
  matches: number;
  moments: number;
};

export type BotClip = {
  videoId: string;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  killCount: number;
  headshotCount: number;
  fileId: string | null;
};

export type TelegramBotStore = {
  language(telegramUserId: string, detected: AppLanguage): Promise<AppLanguage>;
  setLanguage(telegramUserId: string, language: AppLanguage): Promise<void>;
  link(telegramUserId: string, code: string, displayName: string | null): Promise<TelegramLinkResult>;
  account(telegramUserId: string): Promise<BotAccount | null>;
  clips(userId: string, limit: number): Promise<BotClip[]>;
  clip(userId: string, videoId: string): Promise<BotClip | null>;
  queueClip(userId: string, videoId: string): Promise<boolean>;
  setNotifications(userId: string, enabled: boolean): Promise<void>;
};

const clipColumns = `video.id AS "videoId", moment.moment_type AS "momentType",
  parsed.map_name AS "mapName", moment.round_number AS "roundNumber",
  moment.kill_count AS "killCount", moment.headshot_count AS "headshotCount",
  delivery.telegram_file_id AS "fileId"`;

export const telegramBotStore: TelegramBotStore = {
  async language(telegramUserId, detected) {
    const result = await pool.query<{ language: AppLanguage }>(
      `INSERT INTO telegram_bot_users (telegram_user_id, language)
       VALUES ($1, $2)
       ON CONFLICT (telegram_user_id) DO UPDATE
       SET updated_at = NOW()
       RETURNING language`,
      [telegramUserId, detected],
    );
    return result.rows[0].language;
  },

  async setLanguage(telegramUserId, language) {
    await pool.query(
      `INSERT INTO telegram_bot_users (telegram_user_id, language)
       VALUES ($1, $2)
       ON CONFLICT (telegram_user_id) DO UPDATE
       SET language = EXCLUDED.language, updated_at = NOW()`,
      [telegramUserId, language],
    );
  },

  link: (telegramUserId, code, displayName) =>
    consumeTelegramLinkCode(telegramUserId, code, displayName),

  async account(telegramUserId) {
    const result = await pool.query<{
      user_id: string;
      steam_name: string | null;
      steam_linked: boolean;
      codes_saved: boolean;
      notifications: boolean;
      matches: number;
      moments: number;
    }>(
      `SELECT telegram.user_id,
              steam.display_name AS steam_name,
              steam.user_id IS NOT NULL AS steam_linked,
              EXISTS (SELECT 1 FROM steam_match_credentials credentials
                WHERE credentials.provider_account_id = steam.id) AS codes_saved,
              COALESCE((SELECT clips_enabled FROM telegram_notification_preferences preference
                WHERE preference.user_id = telegram.user_id), FALSE) AS notifications,
              (SELECT COUNT(*) FROM faceit_demo_parses parsed
                WHERE parsed.user_id = telegram.user_id)::int AS matches,
              (SELECT COUNT(*) FROM faceit_demo_moments moment
                JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
                WHERE parsed.user_id = telegram.user_id
                  AND (steam.provider_user_id IS NULL
                    OR steam.provider_user_id = moment.player_steam_id))::int AS moments
       FROM provider_accounts telegram
       LEFT JOIN provider_accounts steam
         ON steam.user_id = telegram.user_id
        AND steam.provider = 'steam'
        AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
       WHERE telegram.provider = 'telegram'
         AND telegram.provider_user_id = $1
         AND telegram.verified_at IS NOT NULL
       LIMIT 1`,
      [telegramUserId],
    );
    const row = result.rows[0];
    if (!row) return null;
    const { usage } = await getSubscriptionOverview(row.user_id);
    return {
      userId: row.user_id,
      steamName: row.steam_name,
      steamLinked: row.steam_linked,
      matchCodesSaved: row.codes_saved,
      notificationsEnabled: row.notifications,
      clipsUsed: usage.reserved_highlights + usage.completed_highlights,
      clipLimit: usage.monthly_highlight_limit,
      matches: row.matches,
      moments: row.moments,
    };
  },

  async clips(userId, limit) {
    const result = await pool.query<BotClip>(
      `SELECT ${clipColumns}
       FROM highlight_videos video
       JOIN faceit_demo_moments moment ON moment.id = video.moment_id
       JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
       LEFT JOIN telegram_video_deliveries delivery
         ON delivery.video_id = video.id AND delivery.user_id = video.user_id
       WHERE video.user_id = $1
       ORDER BY video.created_at DESC
       LIMIT $2`,
      [userId, limit],
    );
    return result.rows;
  },

  async clip(userId, videoId) {
    const result = await pool.query<BotClip>(
      `SELECT ${clipColumns}
       FROM highlight_videos video
       JOIN faceit_demo_moments moment ON moment.id = video.moment_id
       JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
       LEFT JOIN telegram_video_deliveries delivery
         ON delivery.video_id = video.id AND delivery.user_id = video.user_id
       WHERE video.user_id = $1 AND video.id = $2`,
      [userId, videoId],
    );
    return result.rows[0] ?? null;
  },

  async queueClip(userId, videoId) {
    const result = await pool.query(
      `INSERT INTO telegram_video_deliveries (user_id, video_id)
       SELECT video.user_id, video.id FROM highlight_videos video
       WHERE video.user_id = $1 AND video.id = $2
       ON CONFLICT (user_id, video_id) DO UPDATE
       SET status = 'queued', attempts = 0, next_run_at = NOW(),
           error_code = NULL, updated_at = NOW()
       WHERE telegram_video_deliveries.status NOT IN ('queued', 'processing')`,
      [userId, videoId],
    );
    return (result.rowCount ?? 0) > 0;
  },

  async setNotifications(userId, enabled) {
    await setTelegramClipNotifications(userId, enabled);
  },
};
