import { releaseHeldClips } from "./channelMembership.js";
import { pool } from "../db/pool.js";
import { getCoach, startDrill } from "../statistics/coach.js";
import { getGrowth } from "../statistics/growth.js";
import type { Growth } from "../statistics/growthText.js";
import type { Coach, DrillKind } from "../statistics/coachText.js";
import { getSaves } from "../statistics/saves.js";
import type { Saves } from "../statistics/savesText.js";
import { getAchievements, type Achievements } from "../statistics/achievements.js";
import { listFriends, type FriendList } from "../statistics/friends.js";
import { getInvite, type Invite } from "../statistics/invites.js";
import { unlinkProviderAccount } from "../auth/providerAccounts.js";
import { listClipProgress, type ClipProgress } from "./clipProgress.js";
import type { AppLanguage } from "./momentText.js";
import { retryUserRenderJob, type ClipChoices } from "./renderRoutes.js";
import { faceitDemoPrefix } from "./steamDemoImport.js";
import { createUserMomentClip, createUserRoundClip } from "./roundClip.js";
import { keepClip } from "./clipStorage.js";
import { shareClip, unshareClip } from "./clipSharing.js";
import { deleteUserHighlightVideo } from "./videoDeletion.js";
import { getSubscriptionOverview } from "./subscriptions.js";
import { giveWelcomeClip } from "./welcomeClip.js";
import { consumeTelegramLinkCode, type TelegramLinkResult } from "./telegramLinking.js";
import { setTelegramClipNotifications } from "./telegramNotifications.js";

export type BotUser = {
  language: AppLanguage;
  languageChosen: boolean;
  newsEnabled: boolean;
  /** The weekly paper. */
  paperEnabled: boolean;
  /** What they write now goes to the admin. */
  asking: boolean;
};

export type BotAccount = {
  userId: string;
  steamName: string | null;
  steamLinked: boolean;
  matchCodesSaved: boolean;
  notificationsEnabled: boolean;
  clipsUsed: number;
  clipLimit: number | null;
  /** Null while the limit is a monthly one. */
  clipDays: number | null;
  /** The day the next clip comes, when none is left now. */
  nextClipDay: string | null;
  /** Null while a full storage simply takes no more clips. */
  storage: { graceUntil: string | null; nextVideoId: string | null; full: boolean; limitBytes: number } | null;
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
  hasVertical: boolean;
  verticalFileId: string | null;
};

export type ClipFacts = Omit<BotClip, "videoId" | "fileId" | "hasVertical" | "verticalFileId">;

export type BotMoment = ClipFacts & {
  momentId: string;
  renderStatus: string | null;
  progress: ClipProgress | null;
  renderError: string | null;
  /** The recording holds what the teammates said. */
  hasVoices: boolean;
};

export type TelegramBotStore = {
  user(telegramUserId: string, detected: AppLanguage): Promise<BotUser>;
  setLanguage(telegramUserId: string, language: AppLanguage): Promise<void>;
  link(telegramUserId: string, code: string, displayName: string | null): Promise<TelegramLinkResult>;
  account(telegramUserId: string): Promise<BotAccount | null>;
  setNews(telegramUserId: string, enabled: boolean): Promise<void>;
  setPaper(telegramUserId: string, enabled: boolean): Promise<void>;
  setBlocked(telegramUserId: string, blocked: boolean): Promise<void>;
  unlink(userId: string): Promise<boolean>;
  moments(userId: string, limit: number, offset: number): Promise<BotMoment[]>;
  moment(userId: string, momentId: string): Promise<BotMoment | null>;
  // Remembers a message that shows a clip being made, so it can be updated.
  watchProgress(message: {
    telegramUserId: string;
    messageId: number;
    isPhoto: boolean;
    userId: string;
    momentId: string;
    shownText: string;
  }): Promise<void>;
  stopProgress(telegramUserId: string, messageId: number): Promise<void>;
  // Returns null when the clip was queued, otherwise the reason it was not.
  createClip(userId: string, momentId: string, choices?: ClipChoices): Promise<string | null>;
  /** Every kill of one round; the same codes as above. */
  createRoundClip(
    userId: string, matchId: string, round: number, choices?: ClipChoices,
  ): Promise<string | null>;
  clips(userId: string, limit: number, offset: number): Promise<BotClip[]>;
  clip(userId: string, videoId: string): Promise<BotClip | null>;
  queueClip(userId: string, videoId: string, vertical: boolean): Promise<boolean>;
  deleteClip(userId: string, videoId: string): Promise<boolean>;
  keepClip(userId: string, videoId: string, keep: boolean): Promise<boolean>;
  shareClip(userId: string, videoId: string): Promise<string | null>;
  unshareClip(userId: string, videoId: string): Promise<boolean>;
  setNotifications(userId: string, enabled: boolean): Promise<void>;
  /** Sends the clips kept back while the person was not in the channel. */
  releaseHeldClips(telegramUserId: string): Promise<number>;
  /** Starts the one gift clip; false when it is not due. */
  giveWelcomeClip(userId: string): Promise<boolean>;
  achievements(userId: string): Promise<Achievements>;
  saves(userId: string): Promise<Saves>;
  coach(userId: string): Promise<Coach>;
  /** Puts the player on a drill; null stops the current one. */
  startDrill(userId: string, kind: DrillKind | null): Promise<Coach>;
  growth(userId: string): Promise<Growth>;
  friends(userId: string): Promise<FriendList>;
  invite(userId: string): Promise<Invite>;
};

const clipColumns = `video.id AS "videoId", moment.moment_type AS "momentType",
  parsed.map_name AS "mapName", moment.round_number AS "roundNumber",
  moment.kill_count AS "killCount", moment.headshot_count AS "headshotCount",
  delivery.telegram_file_id AS "fileId",
  video.vertical_storage_id IS NOT NULL AS "hasVertical",
  delivery.telegram_vertical_file_id AS "verticalFileId"`;

// The player's own moments that have no finished clip yet. Without a demo on
// disk a new clip cannot be recorded, so expired ones are left out.
const openMoments = `
  FROM faceit_demo_moments moment
  JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
  JOIN faceit_demo_acquisitions demo ON demo.id = parsed.acquisition_id
  LEFT JOIN highlight_render_jobs render
    ON render.moment_id = moment.id AND render.user_id = parsed.user_id
  LEFT JOIN LATERAL (
    SELECT moment_score.score FROM faceit_demo_moment_scores moment_score
    WHERE moment_score.moment_id = moment.id
      AND moment_score.user_id = parsed.user_id
    ORDER BY moment_score.created_at DESC LIMIT 1
  ) score ON TRUE
  WHERE parsed.user_id = $1
    AND render.status IS DISTINCT FROM 'completed'
    AND (render.status IN ('queued', 'processing')
      OR (demo.status = 'downloaded' AND demo.expires_at > NOW()))
    AND EXISTS (
      SELECT 1 FROM provider_accounts steam
      WHERE steam.user_id = parsed.user_id
        AND steam.provider = 'steam'
        AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
        AND steam.provider_user_id = moment.player_steam_id
    )`;

const momentColumns = `moment.id AS "momentId", moment.moment_type AS "momentType",
  parsed.map_name AS "mapName", moment.round_number AS "roundNumber",
  moment.kill_count AS "killCount", moment.headshot_count AS "headshotCount",
  render.status AS "renderStatus", NULL AS progress,
  render.error_code AS "renderError",
  demo.provider_match_id LIKE '${faceitDemoPrefix}%' AS "hasVoices"`;

export const telegramBotStore: TelegramBotStore = {
  async user(telegramUserId, detected) {
    const result = await pool.query<BotUser>(
      `INSERT INTO telegram_bot_users (telegram_user_id, language)
       VALUES ($1, $2)
       ON CONFLICT (telegram_user_id) DO UPDATE
       SET updated_at = NOW(), blocked_at = NULL
       RETURNING language, language_chosen AS "languageChosen",
         news_enabled AS "newsEnabled", paper_enabled AS "paperEnabled",
         COALESCE(asking_until > NOW(), FALSE) AS asking`,
      [telegramUserId, detected],
    );
    return result.rows[0];
  },

  async setLanguage(telegramUserId, language) {
    await pool.query(
      `INSERT INTO telegram_bot_users (telegram_user_id, language, language_chosen)
       VALUES ($1, $2, TRUE)
       ON CONFLICT (telegram_user_id) DO UPDATE
       SET language = EXCLUDED.language, language_chosen = TRUE, updated_at = NOW()`,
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
       JOIN users ON users.id = telegram.user_id AND users.blocked_at IS NULL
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
    const { clips, storage, usage } = await getSubscriptionOverview(row.user_id);
    return {
      userId: row.user_id,
      steamName: row.steam_name,
      steamLinked: row.steam_linked,
      matchCodesSaved: row.codes_saved,
      notificationsEnabled: row.notifications,
      clipsUsed: clips.used,
      clipLimit: clips.limit,
      clipDays: clips.window_days,
      nextClipDay: clips.next_day,
      storage: storage && {
        graceUntil: storage.grace_until?.toISOString() ?? null,
        nextVideoId: storage.next_video_id,
        full: storage.full,
        limitBytes: usage.max_storage_bytes ?? 0,
      },
      matches: row.matches,
      moments: row.moments,
    };
  },

  async setPaper(telegramUserId, enabled) {
    await pool.query(
      `UPDATE telegram_bot_users SET paper_enabled = $2, updated_at = NOW()
       WHERE telegram_user_id = $1`,
      [telegramUserId, enabled],
    );
  },

  async setNews(telegramUserId, enabled) {
    await pool.query(
      `UPDATE telegram_bot_users SET news_enabled = $2, updated_at = NOW()
       WHERE telegram_user_id = $1`,
      [telegramUserId, enabled],
    );
  },

  async setBlocked(telegramUserId, blocked) {
    await pool.query(
      `UPDATE telegram_bot_users
       SET blocked_at = CASE WHEN $2::boolean THEN NOW() END
       WHERE telegram_user_id = $1`,
      [telegramUserId, blocked],
    );
  },

  async unlink(userId) {
    return (await unlinkProviderAccount(userId, "telegram")).ok;
  },

  async moments(userId, limit, offset) {
    const result = await pool.query<BotMoment>(
      `SELECT ${momentColumns} ${openMoments}
       ORDER BY (render.status IN ('queued', 'processing')) DESC NULLS LAST,
         score.score DESC NULLS LAST, parsed.parsed_at DESC, moment.id
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );
    return result.rows;
  },

  async moment(userId, momentId) {
    const result = await pool.query<BotMoment>(
      `SELECT ${momentColumns} ${openMoments} AND moment.id = $2`,
      [userId, momentId],
    );
    const moment = result.rows[0];
    if (!moment) return null;
    const progress = await listClipProgress(userId, momentId);
    return { ...moment, progress: progress.get(momentId) ?? null };
  },

  async watchProgress(message) {
    await pool.query(
      `INSERT INTO telegram_progress_messages
         (telegram_user_id, message_id, is_photo, user_id, moment_id, shown_text)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (telegram_user_id, message_id) DO UPDATE
       SET is_photo = EXCLUDED.is_photo, user_id = EXCLUDED.user_id,
           moment_id = EXCLUDED.moment_id, shown_text = EXCLUDED.shown_text,
           created_at = NOW()`,
      [message.telegramUserId, message.messageId, message.isPhoto,
        message.userId, message.momentId, message.shownText],
    );
  },

  async stopProgress(telegramUserId, messageId) {
    await pool.query(
      `DELETE FROM telegram_progress_messages
       WHERE telegram_user_id = $1 AND message_id = $2`,
      [telegramUserId, messageId],
    );
  },

  async createRoundClip(userId, matchId, round, choices) {
    const result = await createUserRoundClip(userId, matchId, round, choices);
    return result.ok ? null : result.code;
  },

  async createClip(userId, momentId, choices) {
    const failed = await pool.query<{ id: string }>(
      `SELECT id FROM highlight_render_jobs
       WHERE moment_id = $1 AND user_id = $2 AND status IN ('failed', 'blocked')`,
      [momentId, userId],
    );
    const result = failed.rows[0]
      ? await retryUserRenderJob(userId, failed.rows[0].id)
      : await createUserMomentClip(userId, momentId, choices);
    return result.ok ? null : result.code;
  },

  async clips(userId, limit, offset) {
    const result = await pool.query<BotClip>(
      `SELECT ${clipColumns}
       FROM highlight_videos video
       JOIN faceit_demo_moments moment ON moment.id = video.moment_id
       JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
       LEFT JOIN telegram_video_deliveries delivery
         ON delivery.video_id = video.id AND delivery.user_id = video.user_id
       WHERE video.user_id = $1
       ORDER BY video.created_at DESC, video.id
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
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

  async queueClip(userId, videoId, vertical) {
    const result = await pool.query(
      `INSERT INTO telegram_video_deliveries (user_id, video_id, send_vertical)
       SELECT video.user_id, video.id, $3::boolean FROM highlight_videos video
       WHERE video.user_id = $1 AND video.id = $2
         AND (NOT $3::boolean OR video.vertical_storage_id IS NOT NULL)
       ON CONFLICT (user_id, video_id) DO UPDATE
       SET status = 'queued', attempts = 0, next_run_at = NOW(),
           send_vertical = EXCLUDED.send_vertical,
           error_code = NULL, updated_at = NOW()
       WHERE telegram_video_deliveries.status NOT IN ('queued', 'processing')`,
      [userId, videoId, vertical],
    );
    return (result.rowCount ?? 0) > 0;
  },

  deleteClip: (userId, videoId) => deleteUserHighlightVideo(userId, videoId),
  keepClip,
  shareClip,
  unshareClip,

  async setNotifications(userId, enabled) {
    await setTelegramClipNotifications(userId, enabled);
  },

  giveWelcomeClip,
  releaseHeldClips,
  achievements: getAchievements,
  saves: getSaves,
  coach: getCoach,
  startDrill,
  growth: getGrowth,
  friends: listFriends,
  invite: getInvite,
};
