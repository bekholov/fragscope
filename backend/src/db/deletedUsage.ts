import { createHmac } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { config } from "../config.js";

const accountHash = (provider: string, providerUserId: string) =>
  createHmac("sha256", config.SESSION_SECRET)
    .update(`deleted-account:${provider}:${providerUserId}`)
    .digest("hex");

/** Remembers this month's clips of an account that is being deleted. */
export async function keepDeletedUsage(
  client: PoolClient,
  userId: string,
  accounts: Array<{ provider: string; provider_user_id: string }>,
): Promise<void> {
  await client.query(
    "DELETE FROM deleted_account_usage WHERE period_start < date_trunc('month', NOW())::date",
  );
  for (const account of accounts) {
    await client.query(
      `INSERT INTO deleted_account_usage (account_hash, period_start, completed_highlights)
       SELECT $2, period_start, completed_highlights FROM user_monthly_usage
       WHERE user_id = $1 AND completed_highlights > 0
         AND period_start = date_trunc('month', NOW())::date
       ON CONFLICT (account_hash) DO UPDATE
       SET period_start = EXCLUDED.period_start,
           completed_highlights = EXCLUDED.completed_highlights`,
      [userId, accountHash(account.provider, account.provider_user_id)],
    );
  }
}

/** Gives the count back when the same Steam or Telegram account returns. */
export async function restoreDeletedUsage(
  database: Pool | PoolClient,
  userId: string,
  provider: string,
  providerUserId: string,
): Promise<void> {
  await database.query(
    "DELETE FROM deleted_account_usage WHERE period_start < date_trunc('month', NOW())::date",
  );
  await database.query(
    `INSERT INTO user_monthly_usage (user_id, period_start, completed_highlights)
     SELECT $1, period_start, completed_highlights
     FROM deleted_account_usage WHERE account_hash = $2
     ON CONFLICT (user_id, period_start) DO UPDATE
     SET completed_highlights = GREATEST(
           user_monthly_usage.completed_highlights, EXCLUDED.completed_highlights),
         updated_at = NOW()`,
    [userId, accountHash(provider, providerUserId)],
  );
}
