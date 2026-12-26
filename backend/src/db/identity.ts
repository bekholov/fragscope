import type { Pool, PoolClient } from "pg";
import { isSwitchedOn } from "../admin/siteSwitches.js";
import { restoreDeletedUsage } from "./deletedUsage.js";
import { pool } from "./pool.js";

export class SignInRefused extends Error {
  constructor(readonly reason: "blocked" | "closed") {
    super(`sign_in_${reason}`);
  }
}

// Does nothing when the user already has a current subscription.
async function ensureFreeSubscription(
  database: Pool | PoolClient,
  userId: string,
): Promise<void> {
  await database.query(
    `INSERT INTO user_subscriptions (user_id, plan_id, status, period_start)
     SELECT $1, id, 'active', NOW()
     FROM subscription_plans
     WHERE plan_code = 'free' AND is_active = TRUE
     ON CONFLICT DO NOTHING`,
    [userId],
  );
}

export async function findOrCreateProviderUser(
  provider: "telegram" | "steam",
  providerUserId: string,
  displayName: string | null,
  avatarUrl: string | null,
) {
  const account = await pool.query(
    `SELECT account.user_id, users.blocked_at
     FROM provider_accounts account
     JOIN users ON users.id = account.user_id
     WHERE account.provider = $1 AND account.provider_user_id = $2`,
    [provider, providerUserId],
  );

  if (account.rowCount) {
    if (account.rows[0].blocked_at) throw new SignInRefused("blocked");
    await pool.query(
      `UPDATE provider_accounts
       SET display_name = COALESCE($3, display_name),
           avatar_url = COALESCE($4, avatar_url),
           verified_at = COALESCE(verified_at, NOW()),
           updated_at = NOW()
       WHERE provider = $1 AND provider_user_id = $2`,
      [provider, providerUserId, displayName, avatarUrl],
    );
    const existingUserId = account.rows[0].user_id as string;
    await ensureFreeSubscription(pool, existingUserId);
    return existingUserId;
  }
  if (!(await isSwitchedOn("sign_ups"))) throw new SignInRefused("closed");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query(
      "INSERT INTO users DEFAULT VALUES RETURNING id",
    );
    const userId = user.rows[0].id as string;
    await client.query(
      `INSERT INTO provider_accounts
        (user_id, provider, provider_user_id, display_name, avatar_url, verified_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [userId, provider, providerUserId, displayName, avatarUrl],
    );
    await ensureFreeSubscription(client, userId);
    await restoreDeletedUsage(client, userId, provider, providerUserId);
    await client.query("COMMIT");
    return userId;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function linkProviderAccount(
  userId: string,
  provider: "telegram" | "steam",
  providerUserId: string,
  displayName: string | null,
  avatarUrl: string | null,
) {
  const existing = await pool.query(
    `SELECT user_id FROM provider_accounts
     WHERE provider = $1 AND provider_user_id = $2`,
    [provider, providerUserId],
  );
  if (existing.rowCount && existing.rows[0].user_id !== userId) {
    return { ok: false as const, reason: "provider_owned_by_another_account" };
  }
  if (existing.rowCount) {
    await pool.query(
      `UPDATE provider_accounts
       SET display_name = COALESCE($3, display_name),
           avatar_url = COALESCE($4, avatar_url),
           verified_at = COALESCE(verified_at, NOW()),
           updated_at = NOW()
       WHERE provider = $1 AND provider_user_id = $2`,
      [provider, providerUserId, displayName, avatarUrl],
    );
    return { ok: true as const };
  }

  try {
    await pool.query(
      `INSERT INTO provider_accounts
        (user_id, provider, provider_user_id, display_name, avatar_url, verified_at)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [userId, provider, providerUserId, displayName, avatarUrl],
    );
    await restoreDeletedUsage(pool, userId, provider, providerUserId);
    return { ok: true as const };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "23505"
    ) {
      return { ok: false as const, reason: "duplicate_provider_account" };
    }
    throw error;
  }
}
