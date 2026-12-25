import { config } from "../config.js";
import { pool } from "../db/pool.js";

/** The owner's Telegram id when this account is linked to it, otherwise null. */
export async function ownerTelegramId(
  userId: string,
  adminIds: readonly string[] = config.TELEGRAM_ADMIN_IDS,
): Promise<string | null> {
  if (adminIds.length === 0) return null;
  const result = await pool.query<{ provider_user_id: string }>(
    `SELECT provider_user_id FROM provider_accounts
     WHERE user_id = $1 AND provider = 'telegram' AND verified_at IS NOT NULL
       AND provider_user_id = ANY($2::text[])`,
    [userId, adminIds],
  );
  return result.rows[0]?.provider_user_id ?? null;
}
