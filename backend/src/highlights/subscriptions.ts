import type { PoolClient } from "pg";
import { pool } from "../db/pool.js";

export type ActiveSubscriptionPlan = {
  id: string;
  planCode: string;
  displayName: string;
  monthlyHighlightLimit: number;
  maxStorageBytes: number;
  maxConcurrentRenders: number;
  /** Clips every so many days; null while the plan counts by the month. */
  window: { days: number; clips: number } | null;
  /** Until then nothing is deleted for lack of room. */
  storageGraceUntil: Date | null;
};

/** How long clips above the new storage stay after it has shrunk. */
export const storageGraceDays = 30;
/** Room a new clip usually needs. */
export const usualClipBytes = 25_000_000;

// The new limits count only while the "plus" switch is on.
const planRules = `
  plan.id, plan.plan_code, plan.display_name,
  plan.monthly_highlight_limit, plan.max_concurrent_renders,
  CASE WHEN sale.enabled THEN plan.window_days END AS window_days,
  CASE WHEN sale.enabled THEN plan.window_clips END AS window_clips,
  CASE WHEN sale.enabled AND plan.window_days IS NOT NULL
    THEN plan.window_storage_bytes ELSE plan.max_storage_bytes END AS storage_bytes,
  CASE WHEN sale.enabled THEN GREATEST(
    subscription.storage_grace_until,
    -- People who were here before the limits changed get the same time.
    CASE WHEN subscription.period_start < sale.updated_at
      THEN sale.updated_at + INTERVAL '${storageGraceDays} days' END
  ) END AS storage_grace_until`;

const activePlan = `
  FROM user_subscriptions subscription
  JOIN subscription_plans plan ON plan.id = subscription.plan_id
  LEFT JOIN site_switches sale ON sale.name = 'plus' AND sale.enabled
  WHERE subscription.user_id = $1
    AND subscription.status IN ('active', 'trialing')
    AND subscription.period_start <= NOW()
    AND (subscription.period_end IS NULL OR subscription.period_end > NOW())`;

type PlanRow = {
  id: string;
  plan_code: string;
  display_name: string;
  monthly_highlight_limit: number;
  max_concurrent_renders: number;
  window_days: number | null;
  window_clips: number | null;
  storage_bytes: string;
  storage_grace_until: Date | null;
};

const readPlan = (row: PlanRow): ActiveSubscriptionPlan => ({
  id: row.id,
  planCode: row.plan_code,
  displayName: row.display_name,
  monthlyHighlightLimit: Number(row.monthly_highlight_limit),
  maxStorageBytes: Number(row.storage_bytes),
  maxConcurrentRenders: Number(row.max_concurrent_renders),
  window: row.window_days === null || row.window_clips === null
    ? null
    : { days: Number(row.window_days), clips: Number(row.window_clips) },
  storageGraceUntil: row.storage_grace_until && row.storage_grace_until.getTime() > Date.now()
    ? row.storage_grace_until
    : null,
});

export async function lockActiveSubscriptionPlan(
  client: PoolClient,
  userId: string,
): Promise<ActiveSubscriptionPlan | null> {
  const result = await client.query<PlanRow>(
    `SELECT ${planRules} ${activePlan} AND plan.is_active = TRUE
     ORDER BY subscription.period_start DESC, subscription.created_at DESC
     LIMIT 1
     FOR UPDATE OF subscription, plan`,
    [userId],
  );
  return result.rows[0] ? readPlan(result.rows[0]) : null;
}

export type ClipLimitCode =
  | "monthly_highlight_limit_reached"
  | "monthly_highlight_limit_short"
  | "clip_day_limit_reached"
  | "clip_two_day_limit_reached";

export type ReservedClips = {
  periodStart: string;
  day: string;
  /** How many of them came from the bonus clips. */
  bonus: number;
};

/** Takes `count` clips, or none when that many are not left. The plan's own go first. */
export async function reserveClips(
  client: PoolClient,
  userId: string,
  plan: Pick<ActiveSubscriptionPlan, "monthlyHighlightLimit" | "window">,
  count = 1,
): Promise<ReservedClips | { code: ClipLimitCode }> {
  await client.query(
    `INSERT INTO user_monthly_usage (user_id, period_start)
     VALUES ($1, date_trunc('month', NOW())::date)
     ON CONFLICT (user_id, period_start) DO NOTHING`,
    [userId],
  );
  // The lock on this row makes everyone else asking for this person wait.
  const month = (await client.query<{
    period_start: string; day: string; used: number; bonus: number; bonus_used: number;
  }>(
    `SELECT period_start::text, (NOW() AT TIME ZONE 'Asia/Tashkent')::date::text AS day,
            reserved_highlights + completed_highlights AS used,
            bonus_highlights AS bonus, bonus_used
     FROM user_monthly_usage
     WHERE user_id = $1 AND period_start = date_trunc('month', NOW())::date
     FOR UPDATE`,
    [userId],
  )).rows[0];
  if (!month) return { code: "monthly_highlight_limit_reached" };

  let own: number;
  let bonusLeft: number;
  if (plan.window) {
    const taken = await client.query<{ clips: number }>(
      `SELECT COALESCE(SUM(clips), 0)::int AS clips FROM user_clip_days
       WHERE user_id = $1 AND day > $2::date - $3::int`,
      [userId, month.day, plan.window.days],
    );
    own = Math.max(0, plan.window.clips - taken.rows[0].clips);
    bonusLeft = Math.max(0, month.bonus - month.bonus_used);
  } else {
    own = Math.max(0, plan.monthlyHighlightLimit - month.used);
    bonusLeft = Math.max(0, plan.monthlyHighlightLimit + month.bonus - month.used - own);
  }
  if (own + bonusLeft < 1) {
    return {
      code: !plan.window
        ? "monthly_highlight_limit_reached"
        : plan.window.days === 1 ? "clip_day_limit_reached" : "clip_two_day_limit_reached",
    };
  }
  if (own + bonusLeft < count) return { code: "monthly_highlight_limit_short" };
  const bonus = Math.max(0, count - own);
  await client.query(
    `UPDATE user_monthly_usage
     SET reserved_highlights = reserved_highlights + $3,
         bonus_used = bonus_used + $4, updated_at = NOW()
     WHERE user_id = $1 AND period_start = $2`,
    [userId, month.period_start, count, bonus],
  );
  await client.query(
    `INSERT INTO user_clip_days (user_id, day, clips) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, day) DO UPDATE
     SET clips = user_clip_days.clips + EXCLUDED.clips`,
    [userId, month.day, count - bonus],
  );
  return { periodStart: month.period_start, day: month.day, bonus };
}

/** Columns of a render job that `settleClips` needs. */
export type ClipQuota = {
  user_id: string;
  quota_period_start: string;
  /** Null for clips asked for before days were counted. */
  quota_day: string | null;
  clip_cost: number;
  bonus_clips: number;
};

/** Ends a reservation: `made` of its clips count, the rest go back to where they came from. */
export async function settleClips(client: PoolClient, job: ClipQuota, made = 0): Promise<void> {
  const back = Math.max(0, job.clip_cost - made);
  const bonus = Math.min(back, job.bonus_clips);
  await client.query(
    `UPDATE user_monthly_usage
     SET reserved_highlights = GREATEST(0, reserved_highlights - $3),
         completed_highlights = completed_highlights + $4,
         bonus_used = GREATEST(0, bonus_used - $5), updated_at = NOW()
     WHERE user_id = $1 AND period_start = $2`,
    [job.user_id, job.quota_period_start, job.clip_cost, made, bonus],
  );
  if (job.quota_day === null || back === bonus) return;
  await client.query(
    `UPDATE user_clip_days SET clips = GREATEST(0, clips - $3)
     WHERE user_id = $1 AND day = $2`,
    [job.user_id, job.quota_day, back - bonus],
  );
}

/**
 * Closes paid plans whose time is over and brings the free one back. Clips
 * above the free storage stay for another month.
 */
export async function closeEndedPlans(): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ended = await client.query<{ user_id: string; period_end: Date }>(
      `UPDATE user_subscriptions SET status = 'expired', updated_at = NOW()
       WHERE status IN ('active', 'trialing') AND period_end <= NOW()
       RETURNING user_id, period_end`,
    );
    for (const { user_id: userId, period_end: end } of ended.rows) {
      await client.query(
        `INSERT INTO user_subscriptions (user_id, plan_id, status, period_start, storage_grace_until)
         SELECT $1, id, 'active', NOW(), $2::timestamptz + INTERVAL '${storageGraceDays} days'
         FROM subscription_plans WHERE plan_code = 'free' AND is_active = TRUE
         ON CONFLICT DO NOTHING`,
        [userId, end],
      );
    }
    await client.query("COMMIT");
    return ended.rows.length;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** A plan with this many clips a month has no limit in practice. */
export const unlimitedClips = 1_000_000;

/** The first day in Tashkent with a clip left, when the plan has none today. */
export function nextClipDay(
  today: string,
  window: { days: number; clips: number },
  taken: Array<{ day: string; clips: number }>,
): string | null {
  const dayMs = 24 * 60 * 60 * 1000;
  for (let ahead = 0; ahead <= window.days; ahead += 1) {
    const day = Date.parse(today) + ahead * dayMs;
    const used = taken
      .filter((item) => Date.parse(item.day) > day - window.days * dayMs)
      .reduce((sum, item) => sum + item.clips, 0);
    if (used < window.clips) return ahead ? new Date(day).toISOString().slice(0, 10) : null;
  }
  return null;
}

export async function getSubscriptionOverview(userId: string) {
  const plans = await pool.query(
    `SELECT plan.plan_code, plan.display_name, plan.monthly_highlight_limit,
            plan.max_concurrent_renders,
            CASE WHEN sale.enabled THEN plan.window_days END AS window_days,
            CASE WHEN sale.enabled THEN plan.window_clips END AS window_clips,
            CASE WHEN sale.enabled AND plan.window_days IS NOT NULL
              THEN plan.window_storage_bytes ELSE plan.max_storage_bytes END AS storage_bytes
     FROM subscription_plans plan
     LEFT JOIN site_switches sale ON sale.name = 'plus' AND sale.enabled
     WHERE plan.is_active = TRUE AND (sale.enabled OR plan.plan_code <> 'plus')
     ORDER BY plan.display_name`,
  );
  const subscription = await pool.query<PlanRow & {
    status: string; period_start: Date; period_end: Date | null;
  }>(
    `SELECT ${planRules}, subscription.status, subscription.period_start, subscription.period_end
     ${activePlan}
     ORDER BY subscription.period_start DESC, subscription.created_at DESC
     LIMIT 1`,
    [userId],
  );
  const period = await pool.query(
    `SELECT COALESCE(SUM(reserved_highlights), 0)::int AS reserved_highlights,
            COALESCE(SUM(completed_highlights), 0)::int AS completed_highlights,
            COALESCE(SUM(bonus_highlights), 0)::int AS bonus_highlights,
            COALESCE(SUM(bonus_used), 0)::int AS bonus_used
     FROM user_monthly_usage
     WHERE user_id = $1
       AND period_start = date_trunc('month', NOW())::date`,
    [userId],
  );
  const storage = await pool.query(
    `SELECT stored_video_bytes
     FROM user_video_storage_usage
     WHERE user_id = $1`,
    [userId],
  );
  const active = subscription.rows[0] ?? null;
  const plan = active && readPlan(active);
  const month = period.rows[0];
  const storedBytes = Number(storage.rows[0]?.stored_video_bytes ?? 0);
  const monthlyLimit = plan ? plan.monthlyHighlightLimit + month.bonus_highlights : null;
  const monthlyUsed = month.reserved_highlights + month.completed_highlights;

  let clips = {
    used: monthlyUsed as number,
    limit: monthlyLimit,
    window_days: null as number | null,
    next_day: null as string | null,
  };
  let nextToGo: string | null = null;
  if (plan?.window) {
    const days = await pool.query<{ today: string; day: string | null; clips: number }>(
      `SELECT now.today::text, taken.day::text, COALESCE(taken.clips, 0)::int AS clips
       FROM (SELECT (NOW() AT TIME ZONE 'Asia/Tashkent')::date AS today) now
       LEFT JOIN user_clip_days taken
         ON taken.user_id = $1 AND taken.day > now.today - $2::int`,
      [userId, plan.window.days],
    );
    const taken = days.rows.flatMap((row) => row.day ? [{ day: row.day, clips: row.clips }] : []);
    const used = taken.reduce((sum, item) => sum + item.clips, 0);
    const bonusLeft = Math.max(0, month.bonus_highlights - month.bonus_used);
    clips = {
      used,
      limit: Math.max(plan.window.clips, used) + bonusLeft,
      window_days: plan.window.days,
      next_day: bonusLeft ? null : nextClipDay(days.rows[0].today, plan.window, taken),
    };
    const oldest = await pool.query<{ id: string }>(
      `SELECT id FROM highlight_videos WHERE user_id = $1 AND NOT is_kept
       ORDER BY created_at, id LIMIT 1`,
      [userId],
    );
    nextToGo = oldest.rows[0]?.id ?? null;
  }
  return {
    billingConfigured: false,
    subscription: active
      ? {
          plan_code: active.plan_code,
          display_name: active.display_name,
          status: active.status,
          period_start: active.period_start,
          period_end: active.period_end,
        }
      : null,
    plans: plans.rows.map((item) => ({
      plan_code: item.plan_code as string,
      display_name: item.display_name as string,
      monthly_highlight_limit: Number(item.monthly_highlight_limit),
      window_days: item.window_days === null ? null : Number(item.window_days),
      window_clips: item.window_clips === null ? null : Number(item.window_clips),
      max_storage_bytes: Number(item.storage_bytes),
      max_concurrent_renders: Number(item.max_concurrent_renders),
    })),
    clips,
    usage: {
      reserved_highlights: Number(month.reserved_highlights),
      completed_highlights: Number(month.completed_highlights),
      stored_video_bytes: storedBytes,
      monthly_highlight_limit: monthlyLimit,
      max_storage_bytes: plan ? plan.maxStorageBytes : null,
    },
    // Null while a full storage simply takes no more clips.
    storage: plan?.window
      ? {
          grace_until: storedBytes > plan.maxStorageBytes ? plan.storageGraceUntil : null,
          // The clip that goes first once there is no room for a new one.
          next_video_id: nextToGo,
          full: !plan.storageGraceUntil && storedBytes + usualClipBytes > plan.maxStorageBytes,
        }
      : null,
  };
}
