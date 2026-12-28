import type { PoolClient } from "pg";
import { pool } from "../db/pool.js";
import { retryUserRenderJob } from "../highlights/renderRoutes.js";
import { settleClips, storageGraceDays, type ClipQuota } from "../highlights/subscriptions.js";
import { refreshParentJobState } from "../highlights/renderWorker.js";

export const problemKinds = ["clip", "analysis", "download", "delivery", "sync", "upload"] as const;
export type ProblemKind = (typeof problemKinds)[number];

async function inTransaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

const reasonUnless = (changed: number | null, code: string) => changed ? null : code;

/** Starts the failed work again. Returns null, or the reason it cannot start. */
export async function retryProblem(kind: ProblemKind, id: string): Promise<string | null> {
  switch (kind) {
    case "clip": {
      const owner = await pool.query<{ user_id: string }>(
        "SELECT user_id FROM highlight_render_jobs WHERE id = $1",
        [id],
      );
      if (!owner.rows[0]) return "problem_not_found";
      const result = await retryUserRenderJob(owner.rows[0].user_id, id);
      return result.ok ? null : result.code;
    }
    case "analysis": {
      const changed = await pool.query(
        `UPDATE highlight_jobs job
         SET status = 'queued', stage = 'parsing', progress = 0, attempts = 0,
             next_run_at = NOW(), error_code = NULL, locked_at = NULL,
             lease_expires_at = NULL, locked_by = NULL, updated_at = NOW()
         WHERE job.id = $1 AND job.status IN ('failed', 'blocked') AND job.stage <> 'rendering'
           AND EXISTS (
             SELECT 1 FROM faceit_demo_acquisitions demo
             WHERE demo.user_id = job.user_id AND demo.match_id = job.match_id
               AND demo.status = 'downloaded' AND demo.expires_at > NOW()
           )`,
        [id],
      );
      return reasonUnless(changed.rowCount, "demo_expired");
    }
    case "download": {
      const changed = await pool.query(
        `UPDATE faceit_demo_acquisitions
         SET status = 'queued', attempts = 0, next_run_at = NOW(), error_code = NULL,
             locked_at = NULL, lease_expires_at = NULL, locked_by = NULL, updated_at = NOW()
         WHERE id = $1 AND status = 'failed'`,
        [id],
      );
      return reasonUnless(changed.rowCount, "problem_not_found");
    }
    case "delivery": {
      const changed = await pool.query(
        `UPDATE telegram_video_deliveries
         SET status = 'queued', attempts = 0, next_run_at = NOW(), error_code = NULL,
             locked_at = NULL, lease_expires_at = NULL, locked_by = NULL, updated_at = NOW()
         WHERE id = $1 AND status IN ('failed', 'blocked')`,
        [id],
      );
      return reasonUnless(changed.rowCount, "problem_not_found");
    }
    case "sync": {
      const changed = await pool.query(
        `UPDATE steam_match_credentials
         SET next_sync_at = NOW(), sync_failures = 0, sync_error_code = NULL
         WHERE provider_account_id = $1 AND sync_error_code IS NOT NULL`,
        [id],
      );
      return reasonUnless(changed.rowCount, "problem_not_found");
    }
    case "upload":
      // Its parts are gone; only the person can send the file again.
      return "upload_needs_sender";
  }
}

export async function hideProblem(kind: ProblemKind, id: string): Promise<void> {
  await pool.query(
    `INSERT INTO admin_hidden_problems (kind, target_id) VALUES ($1, $2)
     ON CONFLICT (kind, target_id) DO UPDATE SET hidden_at = NOW()`,
    [kind, id],
  );
}

/** Takes a clip nobody has started recording out of the queue and gives its place in the month back. */
export async function cancelQueuedClip(id: string): Promise<string | null> {
  const parentId = await inTransaction(async (client) => {
    const removed = await client.query<{
      highlight_job_id: string;
      entitlement_reserved: boolean;
    } & ClipQuota>(
      `DELETE FROM highlight_render_jobs WHERE id = $1 AND status = 'queued'
       RETURNING highlight_job_id, user_id, quota_period_start::text,
                 quota_day::text, bonus_clips, entitlement_reserved, clip_cost`,
      [id],
    );
    const clip = removed.rows[0];
    if (!clip) return null;
    if (clip.entitlement_reserved) await settleClips(client, clip);
    return clip.highlight_job_id;
  });
  if (!parentId) return "clip_already_started";
  await refreshParentJobState(parentId);
  return null;
}

export async function setUserBlocked(
  userId: string,
  blocked: boolean,
  adminIds: readonly string[],
): Promise<string | null> {
  return inTransaction(async (client) => {
    if (blocked) {
      const owner = await client.query(
        `SELECT 1 FROM provider_accounts
         WHERE user_id = $1 AND provider = 'telegram' AND verified_at IS NOT NULL
           AND provider_user_id = ANY($2::text[])`,
        [userId, adminIds],
      );
      if (owner.rowCount) return "cannot_block_owner";
      await client.query(
        "UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL",
        [userId],
      );
    }
    const changed = await client.query(
      `UPDATE users SET blocked_at = CASE WHEN $2::boolean THEN COALESCE(blocked_at, NOW()) END
       WHERE id = $1`,
      [userId, blocked],
    );
    return reasonUnless(changed.rowCount, "user_not_found");
  });
}

/** The new plan starts now. Plus lasts a month, others until they are changed again. */
export async function setUserPlan(userId: string, planCode: string): Promise<string | null> {
  return inTransaction(async (client) => {
    const user = await client.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    if (!user.rowCount) return "user_not_found";
    const plan = await client.query<{ id: string }>(
      `SELECT id FROM subscription_plans
       WHERE plan_code = $1 AND is_active = TRUE
         AND (plan_code <> 'plus' OR EXISTS (
           SELECT 1 FROM site_switches WHERE name = 'plus' AND enabled))`,
      [planCode],
    );
    if (!plan.rows[0]) return "plan_not_found";
    const before = await client.query<{ plan_code: string }>(
      `UPDATE user_subscriptions subscription SET status = 'expired', updated_at = NOW()
       FROM subscription_plans plan
       WHERE subscription.user_id = $1 AND subscription.status IN ('active', 'trialing')
         AND plan.id = subscription.plan_id
       RETURNING plan.plan_code`,
      [userId],
    );
    await client.query(
      `INSERT INTO user_subscriptions
         (user_id, plan_id, status, period_start, period_end, storage_grace_until)
       VALUES ($1, $2, 'active', NOW(),
         CASE WHEN $3::boolean THEN NOW() + INTERVAL '30 days' END,
         CASE WHEN $4::boolean THEN NOW() + ($5::int * INTERVAL '1 day') END)`,
      // Clips above the free storage stay for a while, as when Plus ends by itself.
      [
        userId, plan.rows[0].id, planCode === "plus",
        planCode !== "plus" && before.rows.some((row) => row.plan_code === "plus"),
        storageGraceDays,
      ],
    );
    return null;
  });
}

/** Extra clips for the current month only. */
export async function addBonusClips(userId: string, count: number): Promise<string | null> {
  const changed = await pool.query(
    `INSERT INTO user_monthly_usage (user_id, period_start, bonus_highlights)
     SELECT id, date_trunc('month', NOW())::date, $2::int FROM users WHERE id = $1
     ON CONFLICT (user_id, period_start) DO UPDATE
     SET bonus_highlights = user_monthly_usage.bonus_highlights + EXCLUDED.bonus_highlights,
         updated_at = NOW()`,
    [userId, count],
  );
  return reasonUnless(changed.rowCount, "user_not_found");
}
