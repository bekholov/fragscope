import { pool } from "../db/pool.js";
import { retryUserRenderJob } from "../highlights/renderRoutes.js";
import { getSubscriptionOverview } from "../highlights/subscriptions.js";
import {
  adminStore,
  type AdminError,
  type AdminOverview,
} from "../highlights/telegramAdmin.js";

export type AdminDay = { day: string; users: number; matches: number; clips: number };

export type AdminFailedClip = {
  id: string;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  userName: string | null;
  errorCode: string | null;
  failedAt: Date;
};

export type AdminUser = {
  id: string;
  createdAt: Date;
  steamName: string | null;
  steamId: string | null;
  telegramName: string | null;
  telegramLinked: boolean;
  matches: number;
  clips: number;
  lastMatchAt: Date | null;
};

export type AdminUserDetail = AdminUser & {
  codesSaved: boolean;
  lastSyncedAt: Date | null;
  syncError: string | null;
  plan: string | null;
  clipsUsed: number;
  clipLimit: number | null;
  storageBytes: number;
  failedClips: AdminFailedClip[];
};

export type AdminPanelStore = {
  overview(): Promise<AdminOverview>;
  days(): Promise<AdminDay[]>;
  errors(): Promise<AdminError[]>;
  failedClips(): Promise<AdminFailedClip[]>;
  // Returns null when the clip was queued again, otherwise the reason.
  retryClip(renderId: string): Promise<string | null>;
  users(search: string, limit: number, offset: number): Promise<AdminUser[]>;
  user(userId: string): Promise<AdminUserDetail | null>;
};

const linkedAccounts = `
  LEFT JOIN LATERAL (
    SELECT id, display_name, provider_user_id FROM provider_accounts
    WHERE user_id = u.id AND provider = 'steam'
      AND (linkage_status = 'verified' OR verified_at IS NOT NULL)
    LIMIT 1
  ) steam ON TRUE
  LEFT JOIN LATERAL (
    SELECT id, display_name, provider_user_id FROM provider_accounts
    WHERE user_id = u.id AND provider = 'telegram' AND verified_at IS NOT NULL
    LIMIT 1
  ) telegram ON TRUE`;

const userColumns = `u.id, u.created_at AS "createdAt",
  steam.display_name AS "steamName", steam.provider_user_id AS "steamId",
  telegram.display_name AS "telegramName", telegram.id IS NOT NULL AS "telegramLinked",
  (SELECT COUNT(*) FROM faceit_demo_parses parsed WHERE parsed.user_id = u.id)::int AS "matches",
  (SELECT COUNT(*) FROM highlight_videos video WHERE video.user_id = u.id)::int AS "clips",
  (SELECT MAX(parsed_at) FROM faceit_demo_parses parsed WHERE parsed.user_id = u.id) AS "lastMatchAt"`;

const failedClipColumns = `render.id, moment.moment_type AS "momentType",
  parsed.map_name AS "mapName", moment.round_number AS "roundNumber",
  steam.display_name AS "userName", render.error_code AS "errorCode",
  render.updated_at AS "failedAt"
  FROM highlight_render_jobs render
  JOIN users u ON u.id = render.user_id
  JOIN faceit_demo_moments moment ON moment.id = render.moment_id
  JOIN faceit_demo_parses parsed ON parsed.id = render.parse_id`;

export const adminPanelStore: AdminPanelStore = {
  overview: () => adminStore.overview(),
  errors: () => adminStore.errors(),

  async days() {
    // Days start at midnight in Tashkent, where the owner reads them.
    const result = await pool.query<AdminDay>(
      `SELECT to_char(days.day, 'YYYY-MM-DD') AS day,
         (SELECT COUNT(*) FROM users
           WHERE (created_at AT TIME ZONE 'Asia/Tashkent')::date = days.day::date)::int AS users,
         (SELECT COUNT(*) FROM faceit_demo_parses
           WHERE (parsed_at AT TIME ZONE 'Asia/Tashkent')::date = days.day::date)::int AS matches,
         (SELECT COUNT(*) FROM highlight_videos
           WHERE (created_at AT TIME ZONE 'Asia/Tashkent')::date = days.day::date)::int AS clips
       FROM generate_series(
         (NOW() AT TIME ZONE 'Asia/Tashkent')::date - 13,
         (NOW() AT TIME ZONE 'Asia/Tashkent')::date,
         INTERVAL '1 day'
       ) AS days(day)
       ORDER BY days.day`,
    );
    return result.rows;
  },

  async failedClips() {
    const result = await pool.query<AdminFailedClip>(
      `SELECT ${failedClipColumns} ${linkedAccounts}
       WHERE render.status IN ('failed', 'blocked')
       ORDER BY render.updated_at DESC
       LIMIT 20`,
    );
    return result.rows;
  },

  async retryClip(renderId) {
    const owner = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM highlight_render_jobs WHERE id = $1",
      [renderId],
    );
    if (!owner.rows[0]) return "render_job_not_found";
    const result = await retryUserRenderJob(owner.rows[0].user_id, renderId);
    return result.ok ? null : result.code;
  },

  async users(search, limit, offset) {
    const result = await pool.query<AdminUser>(
      `SELECT ${userColumns}
       FROM users u ${linkedAccounts}
       WHERE $1::text = ''
          OR steam.display_name ILIKE '%' || $2::text || '%'
          OR telegram.display_name ILIKE '%' || $2::text || '%'
          OR steam.provider_user_id = $1::text
          OR telegram.provider_user_id = $1::text
       ORDER BY u.created_at DESC, u.id
       LIMIT $3 OFFSET $4`,
      [search, search.replace(/[\\%_]/g, "\\$&"), limit, offset],
    );
    return result.rows;
  },

  async user(userId) {
    const result = await pool.query<AdminUser & {
      codesSaved: boolean;
      lastSyncedAt: Date | null;
      syncError: string | null;
    }>(
      `SELECT ${userColumns},
              credentials.provider_account_id IS NOT NULL AS "codesSaved",
              credentials.last_synced_at AS "lastSyncedAt",
              credentials.sync_error_code AS "syncError"
       FROM users u ${linkedAccounts}
       LEFT JOIN steam_match_credentials credentials
         ON credentials.provider_account_id = steam.id
       WHERE u.id = $1`,
      [userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    const failed = await pool.query<AdminFailedClip>(
      `SELECT ${failedClipColumns} ${linkedAccounts}
       WHERE render.user_id = $1 AND render.status IN ('failed', 'blocked')
       ORDER BY render.updated_at DESC
       LIMIT 5`,
      [userId],
    );
    const { subscription, usage } = await getSubscriptionOverview(userId);
    return {
      ...row,
      plan: subscription?.display_name ?? null,
      clipsUsed: usage.reserved_highlights + usage.completed_highlights,
      clipLimit: usage.monthly_highlight_limit,
      storageBytes: usage.stored_video_bytes,
      failedClips: failed.rows,
    };
  },
};
