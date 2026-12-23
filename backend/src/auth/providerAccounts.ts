import { pool } from "../db/pool.js";

type QueryResult = {
  rows: Array<Record<string, unknown>>;
  rowCount: number | null;
};

type ProviderAccountClient = {
  query: (text: string, values?: unknown[]) => Promise<QueryResult>;
  release: () => void;
};

type ProviderAccountDatabase = {
  connect: () => Promise<ProviderAccountClient>;
};

type ProviderName = "telegram" | "steam" | "faceit";

type UnlinkResult =
  | { ok: true }
  | { ok: false; statusCode: 404 | 409; code: string };

const defaultDatabase: ProviderAccountDatabase = {
  async connect() {
    const client = await pool.connect();
    return {
      query: (text, values) => client.query(text, values),
      release: () => client.release(),
    };
  },
};

export async function unlinkProviderAccount(
  userId: string,
  provider: ProviderName,
  database: ProviderAccountDatabase = defaultDatabase,
): Promise<UnlinkResult> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const user = await client.query(
      "SELECT id FROM users WHERE id = $1 FOR UPDATE",
      [userId],
    );
    if (!user.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 404, code: "account_not_found" };
    }

    const account = await client.query(
      `SELECT provider_user_id
       FROM provider_accounts
       WHERE user_id = $1 AND provider = $2
       FOR UPDATE`,
      [userId, provider],
    );
    if (!account.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 404, code: "provider_not_linked" };
    }

    const remaining = await client.query(
      `SELECT COUNT(*)::int AS count
       FROM provider_accounts
       WHERE user_id = $1`,
      [userId],
    );
    if (Number(remaining.rows[0]?.count) <= 1) {
      await client.query("ROLLBACK");
      return {
        ok: false,
        statusCode: 409,
        code: "cannot_unlink_final_auth_provider",
      };
    }

    const deleted = await client.query(
      `DELETE FROM provider_accounts
       WHERE user_id = $1 AND provider = $2
       RETURNING provider_user_id`,
      [userId, provider],
    );
    if (!deleted.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, statusCode: 404, code: "provider_not_linked" };
    }

    if (provider === "steam") {
      const steamId = String(deleted.rows[0].provider_user_id);
      await client.query(
        "DELETE FROM steam_cs2_statistics WHERE steam_id = $1",
        [steamId],
      );
      await client.query(
        "DELETE FROM steam_profiles WHERE steam_id = $1",
        [steamId],
      );
      await client.query(
        "DELETE FROM provider_sync_state WHERE user_id = $1 AND provider = 'steam'",
        [userId],
      );
    }

    if (provider === "telegram") {
      await client.query(
        `UPDATE telegram_link_codes
         SET consumed_at = NOW()
         WHERE user_id = $1 AND consumed_at IS NULL`,
        [userId],
      );
      await client.query(
        `INSERT INTO telegram_notification_preferences (user_id, clips_enabled)
         VALUES ($1, FALSE)
         ON CONFLICT (user_id) DO UPDATE SET
           clips_enabled = FALSE,
           updated_at = NOW()`,
        [userId],
      );
      await client.query(
        `UPDATE telegram_video_deliveries
         SET status = 'blocked', error_code = 'telegram_account_unlinked',
             updated_at = NOW()
         WHERE user_id = $1 AND status = 'queued'`,
        [userId],
      );
    }

    await client.query("COMMIT");
    return { ok: true };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
