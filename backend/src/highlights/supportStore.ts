import { pool } from "../db/pool.js";
import type { AppLanguage } from "./momentText.js";

/** What the bot checks before it sends someone to the admin. */
export type SupportFacts = {
  lastMatchAt: Date | null;
  syncError: string | null;
  clip: {
    momentId: string;
    status: string;
    error: string | null;
  } | null;
  // The programs on the clip computer.
  finding: boolean;
  recording: boolean;
};

export type SupportThread = {
  telegramUserId: string;
  userMessageId: number;
  language: AppLanguage;
};

export type SupportStore = {
  group(): Promise<string | null>;
  setGroup(chatId: string): Promise<void>;
  facts(userId: string): Promise<SupportFacts>;
  /** What the person writes in the next minutes goes to the admin; 0 ends it. */
  listen(telegramUserId: string, minutes: number): Promise<void>;
  sentLastHour(telegramUserId: string): Promise<number>;
  save(message: {
    chatId: string;
    groupMessageIds: number[];
    telegramUserId: string;
    userMessageId: number;
  }): Promise<void>;
  thread(chatId: string, groupMessageId: number): Promise<SupportThread | null>;
  setAnswered(telegramUserId: string): Promise<void>;
};

export const supportStore: SupportStore = {
  async group() {
    const result = await pool.query<{ chat_id: string }>(
      "SELECT chat_id::text FROM support_group WHERE id = 1",
    );
    return result.rows[0]?.chat_id ?? null;
  },

  async setGroup(chatId) {
    await pool.query(
      `INSERT INTO support_group (id, chat_id) VALUES (1, $1)
       ON CONFLICT (id) DO UPDATE SET chat_id = EXCLUDED.chat_id, set_at = NOW()`,
      [chatId],
    );
  },

  async facts(userId) {
    const result = await pool.query<{
      last_match_at: Date | null;
      sync_error: string | null;
      moment_id: string | null;
      status: string | null;
      error_code: string | null;
      running: string[];
    }>(
      `SELECT
         (SELECT MAX(parsed_at) FROM faceit_demo_parses WHERE user_id = $1) AS last_match_at,
         (SELECT credentials.sync_error_code FROM steam_match_credentials credentials
           JOIN provider_accounts account ON account.id = credentials.provider_account_id
           WHERE account.user_id = $1 LIMIT 1) AS sync_error,
         clip.moment_id, clip.status, clip.error_code,
         ARRAY(SELECT name::text FROM service_heartbeats
           WHERE last_seen_at > NOW() - INTERVAL '5 minutes') AS running
       FROM (SELECT 1) one
       LEFT JOIN LATERAL (
         SELECT render.moment_id, render.status, render.error_code
         FROM highlight_render_jobs render
         WHERE render.user_id = $1
         ORDER BY render.updated_at DESC LIMIT 1
       ) clip ON TRUE`,
      [userId],
    );
    const row = result.rows[0];
    const runs = (...names: string[]) => names.every((name) => row.running.includes(name));
    return {
      lastMatchAt: row.last_match_at,
      syncError: row.sync_error,
      clip: row.moment_id && row.status
        ? { momentId: row.moment_id, status: row.status, error: row.error_code }
        : null,
      finding: runs("finder", "parser"),
      recording: runs("recorder", "steam"),
    };
  },

  async listen(telegramUserId, minutes) {
    await pool.query(
      `UPDATE telegram_bot_users
       SET asking_until = CASE WHEN $2::int > 0 THEN NOW() + $2::int * INTERVAL '1 minute' END
       WHERE telegram_user_id = $1`,
      [telegramUserId, minutes],
    );
  },

  async sentLastHour(telegramUserId) {
    const result = await pool.query<{ count: number }>(
      `SELECT COUNT(DISTINCT user_message_id)::int AS count FROM support_messages
       WHERE telegram_user_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
      [telegramUserId],
    );
    return result.rows[0].count;
  },

  async save({ chatId, groupMessageIds, telegramUserId, userMessageId }) {
    await pool.query(
      `INSERT INTO support_messages (chat_id, group_message_id, telegram_user_id, user_message_id)
       SELECT $1::bigint, id, $3, $4 FROM unnest($2::bigint[]) AS id
       ON CONFLICT DO NOTHING`,
      [chatId, groupMessageIds, telegramUserId, userMessageId],
    );
  },

  async thread(chatId, groupMessageId) {
    const result = await pool.query<SupportThread>(
      `SELECT message.telegram_user_id AS "telegramUserId",
              message.user_message_id::int AS "userMessageId",
              COALESCE(person.language, 'uz') AS language
       FROM support_messages message
       LEFT JOIN telegram_bot_users person USING (telegram_user_id)
       WHERE message.chat_id = $1 AND message.group_message_id = $2`,
      [chatId, groupMessageId],
    );
    return result.rows[0] ?? null;
  },

  async setAnswered(telegramUserId) {
    await pool.query(
      `UPDATE support_messages SET answered_at = NOW()
       WHERE telegram_user_id = $1 AND answered_at IS NULL`,
      [telegramUserId],
    );
  },
};

/** After this an old question can no longer be answered from the group. */
export async function forgetOldSupport(): Promise<void> {
  await pool.query(
    "DELETE FROM support_messages WHERE created_at < NOW() - INTERVAL '90 days'",
  );
}
