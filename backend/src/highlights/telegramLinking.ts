import { createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";
import { pool } from "../db/pool.js";

type QueryResult = {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
};

type LinkClient = {
  query: (sql: string, values?: unknown[]) => Promise<QueryResult>;
  release: () => void;
};

type LinkDatabase = {
  connect: () => Promise<LinkClient>;
};

const defaultDatabase: LinkDatabase = {
  async connect() {
    const client = await pool.connect();
    return {
      query: (sql, values) => client.query(sql, values),
      release: () => client.release(),
    };
  },
};

const codePattern = /^[A-Za-z0-9_-]{43}$/;
const codeTtlSeconds = 600;
const attemptWindowSeconds = 900;
const maxCodeAttempts = 5;

export type TelegramLinkCode = {
  code: string;
  expiresAt: string;
  botUrl: string;
};

export type TelegramLinkResult =
  | "linked"
  | "already_linked"
  | "invalid_code"
  | "rate_limited"
  | "telegram_account_already_linked"
  | "fragscope_telegram_already_linked";

function hashCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

export async function createTelegramLinkCode(
  userId: string,
  database: LinkDatabase = defaultDatabase,
): Promise<TelegramLinkCode> {
  if (!config.TELEGRAM_BOT_TOKEN) {
    throw new Error("telegram_bot_not_configured");
  }

  const code = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + codeTtlSeconds * 1000).toISOString();
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    if (!user.rowCount) throw new Error("account_not_found");

    await client.query(
      `UPDATE telegram_link_codes
       SET consumed_at = NOW()
       WHERE user_id = $1 AND consumed_at IS NULL`,
      [userId],
    );
    await client.query(
      `INSERT INTO telegram_link_codes (user_id, code_hash, expires_at)
       VALUES ($1, $2, $3)`,
      [userId, hashCode(code), expiresAt],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  return {
    code,
    expiresAt,
    botUrl: `https://t.me/FRAGSCOPE_bot?start=${code}`,
  };
}

export async function consumeTelegramLinkCode(
  telegramUserId: string,
  code: string,
  displayName: string | null,
  database: LinkDatabase = defaultDatabase,
): Promise<TelegramLinkResult> {
  if (!/^\d{1,20}$/.test(telegramUserId) || !codePattern.test(code)) {
    return "invalid_code";
  }

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO telegram_link_attempts (telegram_user_id)
       VALUES ($1)
       ON CONFLICT (telegram_user_id) DO NOTHING`,
      [telegramUserId],
    );
    const attempts = await client.query(
      `SELECT window_started_at, attempt_count, blocked_until
       FROM telegram_link_attempts
       WHERE telegram_user_id = $1
       FOR UPDATE`,
      [telegramUserId],
    );
    const attempt = attempts.rows[0];
    if (!attempt) throw new Error("telegram_link_attempt_state_missing");

    const blockedUntil = attempt.blocked_until
      ? new Date(String(attempt.blocked_until)).getTime()
      : 0;
    if (blockedUntil > Date.now()) {
      await client.query("COMMIT");
      return "rate_limited";
    }

    const windowStartedAt = new Date(String(attempt.window_started_at)).getTime();
    const expiredWindow = Date.now() - windowStartedAt >= attemptWindowSeconds * 1000;
    const attemptCount = expiredWindow
      ? 1
      : Number(attempt.attempt_count) + 1;
    await client.query(
      `UPDATE telegram_link_attempts
       SET window_started_at = CASE WHEN $2::boolean THEN NOW() ELSE window_started_at END,
           attempt_count = $3::integer,
           blocked_until = CASE
             WHEN $3::integer >= $4::integer
               THEN NOW() + ($5::integer * INTERVAL '1 second')
             ELSE NULL
           END
       WHERE telegram_user_id = $1`,
      [
        telegramUserId,
        expiredWindow,
        attemptCount,
        maxCodeAttempts,
        attemptWindowSeconds,
      ],
    );
    if (attemptCount >= maxCodeAttempts) {
      await client.query("COMMIT");
      return "rate_limited";
    }

    const codePreviewResult = await client.query(
      `SELECT id, user_id
       FROM telegram_link_codes
       WHERE code_hash = $1
         AND consumed_at IS NULL
         AND expires_at > NOW()`,
      [hashCode(code)],
    );
    const codePreview = codePreviewResult.rows[0];
    if (!codePreview) {
      await client.query("COMMIT");
      return "invalid_code";
    }

    const userId = String(codePreview.user_id);
    const user = await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    if (!user.rowCount) {
      await client.query("COMMIT");
      return "invalid_code";
    }

    const codeResult = await client.query(
      `SELECT id
       FROM telegram_link_codes
       WHERE id = $1
         AND code_hash = $2
         AND consumed_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [String(codePreview.id), hashCode(code)],
    );
    if (!codeResult.rowCount) {
      await client.query("COMMIT");
      return "invalid_code";
    }

    await client.query(
      `UPDATE telegram_link_codes
       SET consumed_at = NOW()
       WHERE id = $1`,
      [String(codePreview.id)],
    );

    const existing = await client.query(
      `SELECT user_id, provider_user_id
       FROM provider_accounts
       WHERE provider = 'telegram'
         AND (provider_user_id = $1 OR user_id = $2)
       FOR UPDATE`,
      [telegramUserId, userId],
    );
    const identityOwner = existing.rows.find(
      (row) => String(row.provider_user_id) === telegramUserId,
    );
    if (identityOwner && String(identityOwner.user_id) !== userId) {
      await client.query("COMMIT");
      return "telegram_account_already_linked";
    }

    const userIdentity = existing.rows.find(
      (row) => String(row.user_id) === userId,
    );
    if (userIdentity) {
      const result = String(userIdentity.provider_user_id) === telegramUserId
        ? "already_linked"
        : "fragscope_telegram_already_linked";
      await client.query("COMMIT");
      return result;
    }

    const inserted = await client.query(
      `INSERT INTO provider_accounts
         (user_id, provider, provider_user_id, display_name, verified_at)
       VALUES ($1, 'telegram', $2, $3, NOW())
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [userId, telegramUserId, displayName?.slice(0, 255) ?? null],
    );
    if (!inserted.rowCount) {
      const conflicting = await client.query(
        `SELECT user_id, provider_user_id
         FROM provider_accounts
         WHERE provider = 'telegram'
           AND (provider_user_id = $1 OR user_id = $2)
         FOR UPDATE`,
        [telegramUserId, userId],
      );
      const conflictingIdentity = conflicting.rows.find(
        (row) => String(row.provider_user_id) === telegramUserId,
      );
      const result = conflictingIdentity &&
          String(conflictingIdentity.user_id) !== userId
        ? "telegram_account_already_linked"
        : "fragscope_telegram_already_linked";
      await client.query("COMMIT");
      return result;
    }

    await client.query(
      "DELETE FROM telegram_link_attempts WHERE telegram_user_id = $1",
      [telegramUserId],
    );
    await client.query("COMMIT");
    return "linked";
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function isTelegramLinkCode(value: string): boolean {
  return codePattern.test(value);
}
