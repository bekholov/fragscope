import { isSwitchedOn } from "../admin/siteSwitches.js";
import { pool } from "../db/pool.js";
import { bestMomentOrder, type ReportedClipState } from "./matchReport.js";
import { createUserMomentClip } from "./roundClip.js";
import { getSubscriptionOverview } from "./subscriptions.js";

/**
 * Records the best moment of a parsed match as a gift, once, for people who
 * finished signing up: Steam, match codes and Telegram with clips on. Everyone
 * else picks moments by hand. Returns what the match report should say.
 */
export async function queueWelcomeClip(highlightJobId: string): Promise<ReportedClipState> {
  const best = await pool.query<{ moment_id: string; user_id: string; signed_up: boolean }>(
    `SELECT moment.id AS moment_id, parsed.user_id,
       (telegram.user_id IS NOT NULL
        AND COALESCE(preference.clips_enabled, FALSE)
        AND EXISTS (SELECT 1 FROM steam_match_credentials credentials
          WHERE credentials.provider_account_id = steam.id)
        -- Before the gift existed, the bot recorded clips by itself.
        AND NOT EXISTS (SELECT 1 FROM highlight_render_jobs earlier
          WHERE earlier.user_id = parsed.user_id AND earlier.is_automatic
            AND earlier.moment_id <> moment.id)
       ) AS signed_up
     FROM faceit_demo_parses parsed
     JOIN faceit_demo_moments moment ON moment.parse_id = parsed.id
     JOIN faceit_demo_moment_scores score ON score.moment_id = moment.id
     JOIN provider_accounts steam
       ON steam.user_id = parsed.user_id
      AND steam.provider = 'steam'
      AND (steam.linkage_status = 'verified' OR steam.verified_at IS NOT NULL)
      AND steam.provider_user_id = moment.player_steam_id
     LEFT JOIN provider_accounts telegram
       ON telegram.user_id = parsed.user_id
      AND telegram.provider = 'telegram'
      AND telegram.verified_at IS NOT NULL
     LEFT JOIN telegram_notification_preferences preference
       ON preference.user_id = parsed.user_id
     WHERE parsed.highlight_job_id = $1
       AND moment.clip_end_tick > moment.clip_start_tick
     ORDER BY ${bestMomentOrder}
     LIMIT 1`,
    [highlightJobId],
  );
  const moment = best.rows[0];
  if (!moment) return "none";
  if (moment.signed_up && await isSwitchedOn("auto_clips")) {
    const result = await createUserMomentClip(moment.user_id, moment.moment_id, { gift: true });
    if (result.ok || result.code === "clip_already_requested") return "recording";
  }
  const { clips } = await getSubscriptionOverview(moment.user_id);
  // "limit" speaks of the month; a limit of days is over before the demo is.
  return clips.window_days === null && clips.limit !== null && clips.used >= clips.limit
    ? "limit"
    : "pick";
}

/**
 * For people who connect Telegram after their match was parsed: looks for the
 * gift in their latest matches whose demo is still there.
 */
export async function giveWelcomeClip(userId: string): Promise<boolean> {
  const matches = await pool.query<{ highlight_job_id: string }>(
    `SELECT parsed.highlight_job_id
     FROM faceit_demo_parses parsed
     JOIN faceit_demo_acquisitions demo ON demo.id = parsed.acquisition_id
     WHERE parsed.user_id = $1 AND demo.status = 'downloaded' AND demo.expires_at > NOW()
     ORDER BY demo.expires_at DESC
     LIMIT 5`,
    [userId],
  );
  for (const match of matches.rows) {
    if (await queueWelcomeClip(match.highlight_job_id) === "recording") return true;
  }
  return false;
}
