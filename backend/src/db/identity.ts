import { pool } from "./pool.js";

export async function findOrCreateProviderUser(
  provider: "telegram" | "steam",
  providerUserId: string,
  displayName: string | null,
  avatarUrl: string | null,
) {
  const account = await pool.query(
    `SELECT user_id
     FROM provider_accounts
     WHERE provider = $1 AND provider_user_id = $2`,
    [provider, providerUserId],
  );

  if (account.rowCount) {
    await pool.query(
      `UPDATE provider_accounts
       SET display_name = COALESCE($3, display_name),
           avatar_url = COALESCE($4, avatar_url),
           verified_at = COALESCE(verified_at, NOW()),
           updated_at = NOW()
       WHERE provider = $1 AND provider_user_id = $2`,
      [provider, providerUserId, displayName, avatarUrl],
    );
    return account.rows[0].user_id as string;
  }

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
