import { createHmac } from "node:crypto";
import type { PoolClient } from "pg";
import { config } from "../config.js";

/**
 * Takes the person's one gift clip and makes room for it on top of the monthly
 * limit. False when this Steam account has already had it.
 */
export async function takeWelcomeClip(client: PoolClient, userId: string): Promise<boolean> {
  const steam = await client.query<{ provider_user_id: string }>(
    `SELECT provider_user_id FROM provider_accounts
     WHERE user_id = $1 AND provider = 'steam'
       AND (linkage_status = 'verified' OR verified_at IS NOT NULL)`,
    [userId],
  );
  if (!steam.rows[0]) return false;
  const hash = createHmac("sha256", config.SESSION_SECRET)
    .update(`welcome-clip:${steam.rows[0].provider_user_id}`)
    .digest("hex");
  const taken = await client.query(
    "INSERT INTO welcome_clips (account_hash) VALUES ($1) ON CONFLICT DO NOTHING",
    [hash],
  );
  if (taken.rowCount !== 1) return false;
  await client.query(
    `INSERT INTO user_monthly_usage (user_id, period_start, bonus_highlights)
     VALUES ($1, date_trunc('month', NOW())::date, 1)
     ON CONFLICT (user_id, period_start) DO UPDATE
     SET bonus_highlights = user_monthly_usage.bonus_highlights + 1, updated_at = NOW()`,
    [userId],
  );
  return true;
}
