import type { PoolClient } from "pg";
import { pool } from "../db/pool.js";

export type ActiveSubscriptionPlan = {
  id: string;
  planCode: string;
  displayName: string;
  monthlyHighlightLimit: number;
  maxStorageBytes: number;
  maxConcurrentRenders: number;
};

export async function lockActiveSubscriptionPlan(
  client: PoolClient,
  userId: string,
): Promise<ActiveSubscriptionPlan | null> {
  const result = await client.query(
    `SELECT plan.id, plan.plan_code, plan.display_name,
            plan.monthly_highlight_limit, plan.max_storage_bytes,
            plan.max_concurrent_renders
     FROM user_subscriptions subscription
     JOIN subscription_plans plan
       ON plan.id = subscription.plan_id
      AND plan.is_active = TRUE
     WHERE subscription.user_id = $1
       AND subscription.status IN ('active', 'trialing')
       AND subscription.period_start <= NOW()
       AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
     ORDER BY subscription.period_start DESC, subscription.created_at DESC
     LIMIT 1
     FOR UPDATE OF subscription, plan`,
    [userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    id: String(row.id),
    planCode: String(row.plan_code),
    displayName: String(row.display_name),
    monthlyHighlightLimit: Number(row.monthly_highlight_limit),
    maxStorageBytes: Number(row.max_storage_bytes),
    maxConcurrentRenders: Number(row.max_concurrent_renders),
  };
}

/** Takes `count` clips of the month, or none when that many are not left. */
export async function reserveMonthlyHighlight(
  client: PoolClient,
  userId: string,
  monthlyLimit: number,
  count = 1,
): Promise<
  | { periodStart: string }
  | { code: "monthly_highlight_limit_reached" | "monthly_highlight_limit_short" }
> {
  await client.query(
    `INSERT INTO user_monthly_usage (user_id, period_start)
     VALUES ($1, date_trunc('month', NOW())::date)
     ON CONFLICT (user_id, period_start) DO NOTHING`,
    [userId],
  );
  const usage = await client.query<{
    period_start: string;
    reserved_highlights: number;
    completed_highlights: number;
    bonus_highlights: number;
  }>(
    `SELECT period_start::text, reserved_highlights, completed_highlights, bonus_highlights
     FROM user_monthly_usage
     WHERE user_id = $1
       AND period_start = date_trunc('month', NOW())::date
     FOR UPDATE`,
    [userId],
  );
  const row = usage.rows[0];
  const left = row
    ? monthlyLimit + Number(row.bonus_highlights) -
      Number(row.reserved_highlights) - Number(row.completed_highlights)
    : 0;
  if (!row || left < 1) return { code: "monthly_highlight_limit_reached" };
  if (left < count) return { code: "monthly_highlight_limit_short" };
  await client.query(
    `UPDATE user_monthly_usage
     SET reserved_highlights = reserved_highlights + $2,
         updated_at = NOW()
     WHERE user_id = $1
       AND period_start = date_trunc('month', NOW())::date`,
    [userId, count],
  );
  return { periodStart: row.period_start };
}

/** A plan with this many clips a month has no limit in practice. */
export const unlimitedClips = 1_000_000;

export async function getSubscriptionOverview(userId: string) {
  const plans = await pool.query(
    `SELECT plan_code, display_name, monthly_highlight_limit,
            max_storage_bytes, max_concurrent_renders
     FROM subscription_plans
     WHERE is_active = TRUE
     ORDER BY display_name`,
  );
  const subscription = await pool.query(
    `SELECT plan.plan_code, plan.display_name,
            plan.monthly_highlight_limit, plan.max_storage_bytes,
            plan.max_concurrent_renders, subscription.status,
            subscription.period_start, subscription.period_end
     FROM user_subscriptions subscription
     JOIN subscription_plans plan ON plan.id = subscription.plan_id
     WHERE subscription.user_id = $1
       AND subscription.status IN ('active', 'trialing')
       AND subscription.period_start <= NOW()
       AND (subscription.period_end IS NULL OR subscription.period_end > NOW())
     ORDER BY subscription.period_start DESC, subscription.created_at DESC
     LIMIT 1`,
    [userId],
  );
  const period = await pool.query(
    `SELECT COALESCE(SUM(reserved_highlights), 0)::int AS reserved_highlights,
            COALESCE(SUM(completed_highlights), 0)::int AS completed_highlights,
            COALESCE(SUM(bonus_highlights), 0)::int AS bonus_highlights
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
  return {
    billingConfigured: false,
    subscription: active
      ? {
          plan_code: active.plan_code as string,
          display_name: active.display_name as string,
          status: active.status as string,
          period_start: active.period_start,
          period_end: active.period_end,
        }
      : null,
    plans: plans.rows.map((plan) => ({
      plan_code: plan.plan_code as string,
      display_name: plan.display_name as string,
      monthly_highlight_limit: Number(plan.monthly_highlight_limit),
      max_storage_bytes: Number(plan.max_storage_bytes),
      max_concurrent_renders: Number(plan.max_concurrent_renders),
    })),
    usage: {
      reserved_highlights: Number(period.rows[0]?.reserved_highlights ?? 0),
      completed_highlights: Number(period.rows[0]?.completed_highlights ?? 0),
      stored_video_bytes: Number(storage.rows[0]?.stored_video_bytes ?? 0),
      monthly_highlight_limit: active
        ? Number(active.monthly_highlight_limit) + Number(period.rows[0]?.bonus_highlights ?? 0)
        : null,
      max_storage_bytes: active ? Number(active.max_storage_bytes) : null,
    },
  };
}
