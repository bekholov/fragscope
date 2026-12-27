import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  lockActiveSubscriptionPlan,
  reserveMonthlyHighlight,
} from "../src/highlights/subscriptions.js";
import { pool } from "../src/db/pool.js";

test("PostgreSQL monthly reservations serialize and enforce the configured limit", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const userId = randomUUID();
  const planCode = `t-${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  let planId: string | null = null;
  const client = await pool.connect();
  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    const plan = await pool.query<{ id: string }>(
      `INSERT INTO subscription_plans (
         plan_code, display_name, monthly_highlight_limit,
         max_storage_bytes, max_concurrent_renders
       ) VALUES ($1, 'Test plan', 1, 1024, 1)
       RETURNING id`,
      [planCode],
    );
    planId = plan.rows[0].id;
    await pool.query(
      `INSERT INTO user_subscriptions (
         user_id, plan_id, status, period_start
       ) VALUES ($1, $2, 'active', NOW())`,
      [userId, planId],
    );

    await client.query("BEGIN");
    const activePlan = await lockActiveSubscriptionPlan(client, userId);
    assert.equal(activePlan?.monthlyHighlightLimit, 1);
    assert.ok("periodStart" in await reserveMonthlyHighlight(client, userId, 1));
    assert.deepEqual(await reserveMonthlyHighlight(client, userId, 1), { code: "monthly_highlight_limit_reached" });
    await client.query("ROLLBACK");
  } finally {
    client.release();
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    if (planId) await pool.query("DELETE FROM subscription_plans WHERE id = $1", [planId]);
    await pool.end();
  }
});
