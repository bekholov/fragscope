import { pool } from "../db/pool.js";
import { backupTime, listBackups } from "../background/databaseBackup.js";
import { services, type ServiceName } from "../background/heartbeat.js";
import { config } from "../config.js";
import { r2Bucket } from "../storage/r2.js";
import {
  addBonusClips,
  cancelQueuedClip,
  hideProblem,
  retryProblem,
  setUserBlocked,
  setUserPlan,
  type ProblemKind,
} from "./adminActions.js";
import { readSiteNotice, saveSiteNotice, type SiteNotice } from "./siteNotice.js";
import { siteSwitches, type SiteSwitch } from "./siteSwitches.js";
import { getSubscriptionOverview } from "../highlights/subscriptions.js";
import {
  adminStore,
  problemRows,
  type AdminOverview,
} from "../highlights/telegramAdmin.js";

export type AdminDay = { day: string; users: number; matches: number; clips: number };

export type AdminProblem = {
  kind: ProblemKind;
  id: string;
  code: string | null;
  at: Date;
  userId: string;
  userName: string | null;
  mapName: string | null;
  momentType: string | null;
  roundNumber: number | null;
};

export type AdminQueuedClip = {
  id: string;
  userName: string | null;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  recording: boolean;
  createdAt: Date;
  // Why the last attempt was put off, if there was one.
  errorCode: string | null;
};

export type AdminService = {
  name: ServiceName;
  startedAt: Date | null;
  lastSeenAt: Date | null;
  running: boolean;
};

export type AdminSystem = {
  databaseBytes: number;
  // Null when copies are not kept in R2 or R2 did not answer.
  lastBackupAt: Date | null;
  clipFiles: "r2" | "r2_unreachable" | "disk";
  configured: { telegramBot: boolean; steamKey: boolean; ai: boolean; dailyBackup: boolean };
};

export type AdminLogEntry = {
  id: string;
  adminId: string;
  action: string;
  subject: string | null;
  createdAt: Date;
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
  blocked: boolean;
  avatar: string | null;
  codesSaved: boolean;
};

/** Which people the list shows: all, those with a match, without one, blocked. */
export const userGroups = ["all", "played", "waiting", "blocked"] as const;
export type UserGroup = (typeof userGroups)[number];

export type AdminUserDetail = AdminUser & {
  lastSyncedAt: Date | null;
  syncError: string | null;
  plan: string | null;
  planCode: string | null;
  plans: Array<{ code: string; name: string; clips: number }>;
  clipsUsed: number;
  clipLimit: number | null;
  storageBytes: number;
  problems: AdminProblem[];
};

export type AdminPanelStore = {
  overview(): Promise<AdminOverview>;
  days(): Promise<AdminDay[]>;
  services(): Promise<AdminService[]>;
  system(): Promise<AdminSystem>;
  problems(userId: string | null): Promise<AdminProblem[]>;
  queue(): Promise<AdminQueuedClip[]>;
  // Actions return null when they worked, otherwise the reason they did not.
  retry(kind: ProblemKind, id: string): Promise<string | null>;
  hide(kind: ProblemKind, id: string): Promise<void>;
  cancelClip(id: string): Promise<string | null>;
  setBlocked(userId: string, blocked: boolean): Promise<string | null>;
  setPlan(userId: string, planCode: string): Promise<string | null>;
  addBonus(userId: string, count: number): Promise<string | null>;
  switches(): Promise<Record<SiteSwitch, boolean>>;
  setSwitch(name: SiteSwitch, enabled: boolean): Promise<void>;
  notice(): Promise<SiteNotice>;
  setNotice(notice: SiteNotice): Promise<void>;
  log(before: string | null, limit: number): Promise<AdminLogEntry[]>;
  record(adminId: string, action: string, subject: string | null): Promise<void>;
  userName(userId: string): Promise<string | null>;
  users(search: string, group: UserGroup, limit: number, offset: number): Promise<AdminUser[]>;
  countUsers(search: string): Promise<Record<UserGroup, number>>;
  user(userId: string): Promise<AdminUserDetail | null>;
};

const linkedAccounts = `
  LEFT JOIN LATERAL (
    SELECT id, display_name, provider_user_id, avatar_url FROM provider_accounts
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
  (SELECT MAX(parsed_at) FROM faceit_demo_parses parsed WHERE parsed.user_id = u.id) AS "lastMatchAt",
  u.blocked_at IS NOT NULL AS "blocked", steam.avatar_url AS "avatar",
  EXISTS (SELECT 1 FROM steam_match_credentials codes WHERE codes.provider_account_id = steam.id) AS "codesSaved"`;

const hasMatch = "EXISTS (SELECT 1 FROM faceit_demo_parses parsed WHERE parsed.user_id = u.id)";

// $1 is what was typed, $2 the same with the signs of LIKE escaped.
const foundUsers = `($1::text = ''
  OR steam.display_name ILIKE '%' || $2::text || '%'
  OR telegram.display_name ILIKE '%' || $2::text || '%'
  OR steam.provider_user_id = $1::text
  OR telegram.provider_user_id = $1::text)`;

const likeText = (search: string) => search.replace(/[\\%_]/g, "\\$&");

// R2 is asked at most once a minute.
let backupCheck: { at: number; result: Promise<Pick<AdminSystem, "lastBackupAt" | "clipFiles">> } | null = null;

async function checkR2(): Promise<Pick<AdminSystem, "lastBackupAt" | "clipFiles">> {
  if (!r2Bucket) return { lastBackupAt: null, clipFiles: "disk" };
  try {
    const newest = (await listBackups(r2Bucket))[0];
    return { lastBackupAt: newest ? new Date(backupTime(newest)) : null, clipFiles: "r2" };
  } catch {
    return { lastBackupAt: null, clipFiles: "r2_unreachable" };
  }
}

export const adminPanelStore: AdminPanelStore = {
  overview: () => adminStore.overview(),
  retry: retryProblem,
  hide: hideProblem,
  cancelClip: cancelQueuedClip,
  setBlocked: (userId, blocked) => setUserBlocked(userId, blocked, config.TELEGRAM_ADMIN_IDS),
  setPlan: setUserPlan,
  addBonus: addBonusClips,
  notice: readSiteNotice,
  setNotice: saveSiteNotice,

  async services() {
    const result = await pool.query<AdminService>(
      `SELECT name, started_at AS "startedAt", last_seen_at AS "lastSeenAt",
              last_seen_at > NOW() - INTERVAL '2 minutes' AS running
       FROM service_heartbeats`,
    );
    return services.map((name) => result.rows.find((row) => row.name === name) ??
      { name, startedAt: null, lastSeenAt: null, running: false });
  },

  async system() {
    if (!backupCheck || Date.now() - backupCheck.at > 60_000) {
      backupCheck = { at: Date.now(), result: checkR2() };
    }
    const [size, files] = await Promise.all([
      pool.query<{ bytes: number }>(
        "SELECT pg_database_size(current_database())::float8 AS bytes",
      ),
      backupCheck.result,
    ]);
    return {
      databaseBytes: size.rows[0].bytes,
      ...files,
      configured: {
        telegramBot: Boolean(config.TELEGRAM_BOT_TOKEN),
        steamKey: Boolean(config.STEAM_API_KEY),
        ai: Boolean(config.ANTHROPIC_API_KEY),
        dailyBackup: Boolean(config.RUN_DATABASE_BACKUP && r2Bucket),
      },
    };
  },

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

  async problems(userId) {
    const result = await pool.query<AdminProblem>(
      `SELECT found.kind, found.id, found.code, found.at, found.user_id AS "userId",
              COALESCE(steam.display_name, telegram.display_name) AS "userName",
              parsed.map_name AS "mapName", moment.moment_type AS "momentType",
              moment.round_number AS "roundNumber"
       FROM (${problemRows}) found
       JOIN users u ON u.id = found.user_id
       ${linkedAccounts}
       LEFT JOIN telegram_video_deliveries delivery
         ON found.kind = 'delivery' AND delivery.id = found.id
       LEFT JOIN highlight_videos video ON video.id = delivery.video_id
       LEFT JOIN highlight_render_jobs render
         ON render.id = CASE WHEN found.kind = 'clip' THEN found.id ELSE video.render_job_id END
       LEFT JOIN faceit_demo_moments moment ON moment.id = render.moment_id
       LEFT JOIN faceit_demo_parses parsed ON parsed.id = render.parse_id
       WHERE $1::uuid IS NULL OR found.user_id = $1::uuid
       ORDER BY found.at DESC
       LIMIT 50`,
      [userId],
    );
    return result.rows;
  },

  async queue() {
    const result = await pool.query<AdminQueuedClip>(
      `SELECT render.id, COALESCE(steam.display_name, telegram.display_name) AS "userName",
              moment.moment_type AS "momentType", parsed.map_name AS "mapName",
              moment.round_number AS "roundNumber", render.status = 'processing' AS "recording",
              render.created_at AS "createdAt", render.error_code AS "errorCode"
       FROM highlight_render_jobs render
       JOIN users u ON u.id = render.user_id
       JOIN faceit_demo_moments moment ON moment.id = render.moment_id
       JOIN faceit_demo_parses parsed ON parsed.id = render.parse_id
       ${linkedAccounts}
       WHERE render.status IN ('queued', 'processing')
       ORDER BY render.status = 'processing' DESC, render.created_at
       LIMIT 50`,
    );
    return result.rows;
  },

  async switches() {
    const result = await pool.query<{ name: string; enabled: boolean }>(
      "SELECT name, enabled FROM site_switches",
    );
    const saved = new Map(result.rows.map((row) => [row.name, row.enabled]));
    return Object.fromEntries(
      siteSwitches.map((name) => [name, saved.get(name) ?? true]),
    ) as Record<SiteSwitch, boolean>;
  },

  async setSwitch(name, enabled) {
    await pool.query(
      `INSERT INTO site_switches (name, enabled) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET enabled = $2, updated_at = NOW()`,
      [name, enabled],
    );
  },

  async log(before, limit) {
    const result = await pool.query<AdminLogEntry>(
      `SELECT id, admin_id AS "adminId", action, subject, created_at AS "createdAt"
       FROM admin_actions
       WHERE $1::bigint IS NULL OR id < $1::bigint
       ORDER BY id DESC
       LIMIT $2`,
      [before, limit],
    );
    return result.rows;
  },

  async record(adminId, action, subject) {
    await pool.query(
      "INSERT INTO admin_actions (admin_id, action, subject) VALUES ($1, $2, $3)",
      [adminId, action, subject?.slice(0, 200) ?? null],
    );
  },

  async userName(userId) {
    const result = await pool.query<{ name: string | null }>(
      `SELECT COALESCE(steam.display_name, telegram.display_name) AS name
       FROM users u ${linkedAccounts} WHERE u.id = $1`,
      [userId],
    );
    return result.rows[0]?.name ?? null;
  },

  async users(search, group, limit, offset) {
    const result = await pool.query<AdminUser>(
      `SELECT ${userColumns}
       FROM users u ${linkedAccounts}
       WHERE ${foundUsers}
         AND CASE $5::text
           WHEN 'played' THEN ${hasMatch}
           WHEN 'waiting' THEN NOT ${hasMatch}
           WHEN 'blocked' THEN u.blocked_at IS NOT NULL
           ELSE TRUE
         END
       ORDER BY u.created_at DESC, u.id
       LIMIT $3 OFFSET $4`,
      [search, likeText(search), limit, offset, group],
    );
    return result.rows;
  },

  async countUsers(search) {
    const result = await pool.query<Record<UserGroup, number>>(
      `SELECT COUNT(*)::int AS "all",
              (COUNT(*) FILTER (WHERE ${hasMatch}))::int AS "played",
              (COUNT(*) FILTER (WHERE NOT ${hasMatch}))::int AS "waiting",
              (COUNT(*) FILTER (WHERE u.blocked_at IS NOT NULL))::int AS "blocked"
       FROM users u ${linkedAccounts}
       WHERE ${foundUsers}`,
      [search, likeText(search)],
    );
    return result.rows[0];
  },

  async user(userId) {
    const result = await pool.query<AdminUser & {
      lastSyncedAt: Date | null;
      syncError: string | null;
    }>(
      `SELECT ${userColumns},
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
    const problems = await adminPanelStore.problems(userId);
    const { subscription, usage, clips, plans } = await getSubscriptionOverview(userId);
    return {
      ...row,
      plan: subscription?.display_name ?? null,
      planCode: subscription?.plan_code ?? null,
      plans: plans.map((plan) => ({
        code: plan.plan_code, name: plan.display_name, 
        clips: plan.window_clips ?? plan.monthly_highlight_limit, days: plan.window_days,
      })),
      clipsUsed: clips.used,
      clipLimit: clips.limit,
      clipDays: clips.window_days,
      storageBytes: usage.stored_video_bytes,
      problems,
    };
  },
};
