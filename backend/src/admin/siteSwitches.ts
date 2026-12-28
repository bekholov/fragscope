import { pool } from "../db/pool.js";

export const siteSwitches = [
  "sign_ups", "clips", "auto_clips", "demo_uploads", "match_search", "plus",
] as const;
export type SiteSwitch = (typeof siteSwitches)[number];

/** Everything is on until the owner turns it off in the admin panel. */
export async function isSwitchedOn(name: SiteSwitch): Promise<boolean> {
  const result = await pool.query<{ enabled: boolean }>(
    "SELECT enabled FROM site_switches WHERE name = $1",
    [name],
  );
  return result.rows[0]?.enabled ?? true;
}

/** Why this person may not make clips now, or null. */
export async function clipRefusal(userId: string): Promise<"clips_paused" | "account_blocked" | null> {
  if (!(await isSwitchedOn("clips"))) return "clips_paused";
  const blocked = await pool.query(
    "SELECT 1 FROM users WHERE id = $1 AND blocked_at IS NOT NULL",
    [userId],
  );
  return blocked.rowCount ? "account_blocked" : null;
}
