// The owner's panel inside the bot. Its texts are in Uzbek only.
import { pool } from "../db/pool.js";
import { TelegramBotApiError, type TelegramApiMethod } from "./telegramApi.js";
import type { Button, Screen } from "./telegramBot.js";
import { appLanguages, escapeTelegramHtml, type AppLanguage } from "./momentText.js";

export type AdminOverview = {
  users: number;
  usersToday: number;
  usersWeek: number;
  botUsers: number;
  botLinked: number;
  botBlocked: number;
  matchesToday: number;
  matches: number;
  clipsToday: number;
  clips: number;
  storageBytes: number;
  demosWaiting: number;
  rendersWaiting: number;
  oldestRenderMinutes: number | null;
  deliveriesWaiting: number;
  errorsToday: number;
  // People whose question to the admin has no answer yet.
  supportWaiting: number;
};

export type AdminError = { stage: string; code: string; count: number; minutesAgo: number };
export type Audience = AppLanguage | "all";

export type Broadcast = {
  adminId: string;
  messageId: number;
  audience: Audience;
};

export type BroadcastProgress = Broadcast & {
  id: string;
  lastUserId: string | null;
  sent: number;
  blocked: number;
  failed: number;
};

export type AdminStore = {
  overview(): Promise<AdminOverview>;
  errors(): Promise<AdminError[]>;
  audience(): Promise<Record<Audience, number>>;
  recipients(audience: Audience, afterUserId: string | null): Promise<string[]>;
  createBroadcast(broadcast: Broadcast): Promise<BroadcastProgress>;
  saveBroadcast(progress: BroadcastProgress, finished: boolean): Promise<void>;
  unfinishedBroadcast(): Promise<BroadcastProgress | null>;
};

type Draft = { audience: Audience; messageId: number | null };

export type AdminDependencies = {
  ids: ReadonlySet<string>;
  store: AdminStore;
  // Public address of the mini app; without one its button is hidden.
  panelUrl: string | null;
  drafts: Map<string, Draft>;
  // Returns false while another broadcast is still being sent.
  startBroadcast: (broadcast: Broadcast) => Promise<boolean>;
};

// Every failure with the row it came from. What the owner has put away stays
// out until it fails again.
export const problemRows = `
  SELECT problem.* FROM (
    SELECT 'sync' AS kind, 'Match topish' AS stage, credentials.provider_account_id AS id,
           account.user_id, credentials.sync_error_code AS code,
           COALESCE(credentials.last_synced_at, credentials.created_at) AS at
      FROM steam_match_credentials credentials
      JOIN provider_accounts account ON account.id = credentials.provider_account_id
      WHERE credentials.sync_error_code IS NOT NULL
    UNION ALL
    SELECT 'download', 'Demo yuklash', id, user_id, error_code, updated_at
      FROM faceit_demo_acquisitions WHERE status = 'failed'
    UNION ALL
    SELECT 'analysis', 'Demo tahlili', id, user_id, error_code, updated_at
      FROM highlight_jobs WHERE status IN ('failed', 'blocked') AND stage <> 'rendering'
    UNION ALL
    SELECT 'clip', 'Klip yozish', id, user_id, error_code, updated_at
      FROM highlight_render_jobs WHERE status IN ('failed', 'blocked')
    UNION ALL
    SELECT 'delivery', 'Telegram', id, user_id, error_code, updated_at
      FROM telegram_video_deliveries
      WHERE status = 'failed'
        OR (status = 'blocked' AND error_code NOT IN (
          'notifications_disabled', 'telegram_account_unlinked', 'channel_not_joined'))
    UNION ALL
    SELECT 'upload', 'Demo qabul qilish', id, user_id, error_code, updated_at
      FROM demo_uploads
      WHERE status = 'failed' AND error_code NOT IN (
        'upload_cancelled', 'upload_abandoned', 'player_not_in_demo', 'unsupported_demo_file',
        'invalid_demo_format', 'demo_archive_broken', 'file_too_large', 'steam_account_not_linked',
        'demo_link_expired')
  ) problem
  WHERE NOT EXISTS (
    SELECT 1 FROM admin_hidden_problems hidden
    WHERE hidden.kind = problem.kind AND hidden.target_id = problem.id
      AND hidden.hidden_at >= problem.at
  )`;

export const adminStore: AdminStore = {
  async overview() {
    const result = await pool.query<AdminOverview>(
      `SELECT
         (SELECT COUNT(*) FROM users)::int AS "users",
         (SELECT COUNT(*) FROM users WHERE created_at > NOW() - INTERVAL '1 day')::int AS "usersToday",
         (SELECT COUNT(*) FROM users WHERE created_at > NOW() - INTERVAL '7 days')::int AS "usersWeek",
         (SELECT COUNT(*) FROM telegram_bot_users)::int AS "botUsers",
         (SELECT COUNT(*) FROM provider_accounts
           WHERE provider = 'telegram' AND verified_at IS NOT NULL)::int AS "botLinked",
         (SELECT COUNT(*) FROM telegram_bot_users WHERE blocked_at IS NOT NULL)::int AS "botBlocked",
         (SELECT COUNT(*) FROM faceit_demo_parses)::int AS "matches",
         (SELECT COUNT(*) FROM faceit_demo_parses
           WHERE parsed_at > NOW() - INTERVAL '1 day')::int AS "matchesToday",
         (SELECT COUNT(*) FROM highlight_videos)::int AS "clips",
         (SELECT COUNT(*) FROM highlight_videos
           WHERE created_at > NOW() - INTERVAL '1 day')::int AS "clipsToday",
         (SELECT COALESCE(SUM(stored_video_bytes), 0)
           FROM user_video_storage_usage)::float8 AS "storageBytes",
         (SELECT COUNT(*) FROM highlight_jobs
           WHERE status IN ('queued', 'processing') AND stage <> 'rendering')::int AS "demosWaiting",
         (SELECT COUNT(*) FROM highlight_render_jobs
           WHERE status IN ('queued', 'processing'))::int AS "rendersWaiting",
         (SELECT FLOOR(EXTRACT(EPOCH FROM NOW() - MIN(updated_at)) / 60)
           FROM highlight_render_jobs WHERE status = 'queued')::int AS "oldestRenderMinutes",
         (SELECT COUNT(*) FROM telegram_video_deliveries
           WHERE status IN ('queued', 'processing'))::int AS "deliveriesWaiting",
         (SELECT COUNT(*) FROM (${problemRows}) problem
           WHERE problem.at > NOW() - INTERVAL '1 day')::int AS "errorsToday",
         (SELECT COUNT(DISTINCT telegram_user_id) FROM support_messages
           WHERE answered_at IS NULL)::int AS "supportWaiting"`,
    );
    return result.rows[0];
  },

  async errors() {
    const result = await pool.query<AdminError>(
      `SELECT problem.stage, COALESCE(problem.code, 'unknown') AS code,
              COUNT(*)::int AS count,
              FLOOR(EXTRACT(EPOCH FROM NOW() - MAX(problem.at)) / 60)::int AS "minutesAgo"
       FROM (${problemRows}) problem
       WHERE problem.at > NOW() - INTERVAL '7 days'
       GROUP BY problem.stage, problem.code
       ORDER BY MAX(problem.at) DESC
       LIMIT 12`,
    );
    return result.rows;
  },

  async audience() {
    const result = await pool.query<{ language: AppLanguage; count: number }>(
      `SELECT language, COUNT(*)::int AS count FROM telegram_bot_users
       WHERE blocked_at IS NULL AND news_enabled
       GROUP BY language`,
    );
    const counts: Record<Audience, number> = { all: 0, uz: 0, ru: 0, en: 0 };
    for (const { language, count } of result.rows) {
      counts[language] = count;
      counts.all += count;
    }
    return counts;
  },

  async recipients(audience, afterUserId) {
    const result = await pool.query<{ telegram_user_id: string }>(
      `SELECT telegram_user_id FROM telegram_bot_users
       WHERE blocked_at IS NULL AND news_enabled
         AND ($1::text = 'all' OR language = $1::text)
         AND ($2::text IS NULL OR telegram_user_id > $2::text)
       ORDER BY telegram_user_id`,
      [audience, afterUserId],
    );
    return result.rows.map((row) => row.telegram_user_id);
  },

  async createBroadcast({ adminId, messageId, audience }) {
    const result = await pool.query<{ id: string }>(
      `INSERT INTO telegram_broadcasts (admin_id, message_id, audience)
       VALUES ($1, $2, $3) RETURNING id`,
      [adminId, messageId, audience],
    );
    return {
      id: result.rows[0].id, adminId, messageId, audience,
      lastUserId: null, sent: 0, blocked: 0, failed: 0,
    };
  },

  async saveBroadcast({ id, lastUserId, sent, blocked, failed }, finished) {
    await pool.query(
      `UPDATE telegram_broadcasts
       SET last_user_id = $2, sent = $3, blocked = $4, failed = $5,
           finished_at = CASE WHEN $6::boolean THEN NOW() END
       WHERE id = $1`,
      [id, lastUserId, sent, blocked, failed, finished],
    );
  },

  async unfinishedBroadcast() {
    // Older news is stale; it is better left unsent.
    const result = await pool.query<BroadcastProgress>(
      `SELECT id, admin_id AS "adminId", message_id::int AS "messageId", audience,
              last_user_id AS "lastUserId", sent, blocked, failed
       FROM telegram_broadcasts
       WHERE finished_at IS NULL AND created_at > NOW() - INTERVAL '1 day'
       ORDER BY created_at LIMIT 1`,
    );
    return result.rows[0] ?? null;
  },
};

const audienceNames: Record<Audience, string> = {
  all: "Hammaga", uz: "O‘zbekcha", ru: "Ruscha", en: "Inglizcha",
};

function since(minutes: number): string {
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)} soat oldin`;
  return `${Math.floor(minutes / (60 * 24))} kun oldin`;
}

const panelButton: Button = { text: "‹ Boshqaruv", callback_data: "adm:home" };

function overviewScreen(data: AdminOverview, panelUrl: string | null): Screen {
  const waiting = data.oldestRenderMinutes;
  return {
    text: [
      "<b>Boshqaruv paneli</b>",
      "",
      "<b>Odamlar</b>",
      `Saytda: ${data.users} (bugun +${data.usersToday}, 7 kunda +${data.usersWeek})`,
      `Botda: ${data.botUsers}, ulangan ${data.botLinked}, bloklagan ${data.botBlocked}`,
      "",
      "<b>Ish</b>",
      `Matchlar: ${data.matches} (bugun +${data.matchesToday})`,
      `Kliplar: ${data.clips} (bugun +${data.clipsToday})`,
      `Videolar hajmi: ${(data.storageBytes / 1024 ** 3).toFixed(2)} GB`,
      "",
      "<b>Navbat</b>",
      `Demo: ${data.demosWaiting}, klip: ${data.rendersWaiting}, Telegram: ${data.deliveriesWaiting}`,
      ...(waiting !== null && waiting >= 15
        ? [`⚠️ Klip ${waiting} daqiqadan beri kutmoqda. Render worker ishlayaptimi?`]
        : []),
      "",
      data.errorsToday > 0
        ? `⚠️ Xatolar, 24 soatda: ${data.errorsToday}`
        : "✅ 24 soatda xato yo‘q",
      ...(data.supportWaiting > 0 ? [`📤 Javob kutayotgan odamlar: ${data.supportWaiting}`] : []),
    ].join("\n"),
    buttons: [
      panelUrl
        ? [{ text: "Panelni ochish", web_app: { url: panelUrl }, style: "success" }]
        : [],
      [{ text: "Yangilash", callback_data: "adm:home" }, {
        text: "Xatolar",
        callback_data: "adm:errors",
        ...(data.errorsToday > 0 ? { style: "danger" as const } : {}),
      }],
      [{ text: "📣 Hammaga xabar", callback_data: "adm:cast", style: "primary" }],
      [{ text: "‹ Menyu", callback_data: "home" }],
    ],
  };
}

// Answers only the owner. For everyone else it returns false, so the panel
// looks like any other unknown command.
export async function handleAdminInput(
  input: {
    telegramUserId: string;
    command: string | null;
    data: string | null;
    messageId: number | null;
    show: (screen: Screen) => Promise<void>;
    send: (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<boolean>;
    onError: (error: unknown) => void;
  },
  { ids, store, drafts, panelUrl, startBroadcast }: AdminDependencies,
): Promise<boolean> {
  const { telegramUserId: adminId, command, data, messageId, show, send } = input;
  if (!ids.has(adminId)) return false;
  const [scope, action, value] = data?.split(":") ?? [];

  if (command === "admin" || (scope === "adm" && action === "home")) {
    drafts.delete(adminId);
    await show(overviewScreen(await store.overview(), panelUrl));
    return true;
  }

  const draft = drafts.get(adminId);
  if (messageId !== null && draft) {
    if (command) {
      // Any command, /cancel included, leaves the broadcast.
      drafts.delete(adminId);
      if (command !== "cancel") return false;
      await show({ text: "Bekor qilindi.", buttons: [[panelButton]] });
      return true;
    }
    drafts.set(adminId, { ...draft, messageId });
    const count = (await store.audience())[draft.audience];
    await send("copyMessage", {
      chat_id: adminId, from_chat_id: adminId, message_id: messageId,
    });
    await show({
      text: `Odamlar xabarni xuddi yuqoridagidek ko‘radi.\n\n<b>${count}</b> kishiga yuborilsinmi? (${audienceNames[draft.audience]})`,
      buttons: [[
        { text: "Yuborish", callback_data: `adm:send:${messageId}`, style: "success" },
        { text: "Bekor qilish", callback_data: "adm:home", style: "danger" },
      ]],
    });
    return true;
  }
  if (scope !== "adm") return false;

  if (action === "errors") {
    const errors = await store.errors();
    await show({
      text: [
        "<b>Xatolar, oxirgi 7 kun</b>",
        "",
        ...(errors.length > 0
          ? errors.map((item) =>
              `${item.stage}: <code>${escapeTelegramHtml(item.code)}</code>\n${item.count} marta, oxirgisi ${since(item.minutesAgo)}`)
          : ["Xato yo‘q."]),
      ].join("\n"),
      buttons: [[{ text: "Yangilash", callback_data: "adm:errors" }, panelButton]],
    });
  } else if (action === "cast") {
    const audience = (["all", ...appLanguages] as Audience[]).find((item) => item === value);
    if (audience) {
      drafts.set(adminId, { audience, messageId: null });
      await show({
        text: `<b>${audienceNames[audience]}</b>\n\nEndi xabarni shu yerga yuboring: matn, rasm yoki video. Yuborishdan oldin sizga ko‘rsataman.\n\nBekor qilish: /cancel`,
        buttons: [[panelButton]],
      });
    } else {
      const counts = await store.audience();
      const button = (item: Audience): Button => ({
        text: `${audienceNames[item]} (${counts[item]})`,
        callback_data: `adm:cast:${item}`,
      });
      await show({
        text: "<b>Xabar kimga boradi?</b>\nYangiliklarni o‘chirgan va botni bloklagan odamlarga yuborilmaydi.",
        buttons: [
          [{ ...button("all"), style: "primary" }],
          appLanguages.map(button),
          [panelButton],
        ],
      });
    }
  } else if (action === "send") {
    // Only the message shown last can be sent, and only once.
    if (!draft?.messageId || String(draft.messageId) !== value) {
      await show({ text: "Bu xabar eskirgan.", buttons: [[panelButton]] });
      return true;
    }
    drafts.delete(adminId);
    const started = await startBroadcast({
      adminId, messageId: draft.messageId, audience: draft.audience,
    });
    await show({
      text: started
        ? "Yuborilmoqda. Tugagach, natijasini yozaman."
        : "Oldingi xabar hali yuborilmoqda. U tugagach qayta urinib ko‘ring.",
      buttons: [[panelButton]],
    });
  }
  return true;
}

// Sends to everyone after the last person reached and saves each step, so a
// restarted bot neither repeats the message nor leaves people out.
export async function runBroadcast(
  broadcast: BroadcastProgress,
  options: {
    store: AdminStore;
    call: (method: TelegramApiMethod, payload: Record<string, unknown>) => Promise<unknown>;
    setBlocked: (telegramUserId: string) => Promise<void>;
    onError: (error: unknown) => void;
    signal: AbortSignal;
    // Telegram allows about 30 messages a second; clips need room too.
    pauseMs?: number;
  },
): Promise<BroadcastProgress> {
  const progress = { ...broadcast };
  const { adminId, messageId } = broadcast;
  const recipients = await options.store.recipients(broadcast.audience, broadcast.lastUserId);
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  for (const chatId of recipients) {
    for (let attempt = 1; ; attempt += 1) {
      // The bot is stopping: this person is first in line after the restart.
      if (options.signal.aborted) return progress;
      try {
        await options.call("copyMessage", {
          chat_id: chatId, from_chat_id: adminId, message_id: messageId,
        });
        progress.sent += 1;
      } catch (error) {
        const code = error instanceof TelegramBotApiError ? error.telegramErrorCode : null;
        if (code === 429 && attempt < 4) {
          const seconds = (error as TelegramBotApiError).retryAfterSeconds ?? 5;
          await wait(Math.min(seconds, 60) * 1000);
          continue;
        }
        if (code === 403) {
          progress.blocked += 1;
          await options.setBlocked(chatId);
        } else {
          progress.failed += 1;
          options.onError(error);
        }
      }
      break;
    }
    progress.lastUserId = chatId;
    await options.store.saveBroadcast(progress, false);
    await wait(options.pauseMs ?? 50);
  }
  await options.store.saveBroadcast(progress, true);
  await options.call("sendMessage", {
    chat_id: adminId,
    text: [
      "Xabar yuborildi.",
      `Yetib bordi: ${progress.sent}`,
      `Botni bloklagan: ${progress.blocked}`,
      `Xato: ${progress.failed}`,
    ].join("\n"),
  });
  return progress;
}
