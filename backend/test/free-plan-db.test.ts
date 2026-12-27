import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { findOrCreateProviderUser } from "../src/db/identity.js";
import { pool } from "../src/db/pool.js";
import {
  getSubscriptionOverview,
  lockActiveSubscriptionPlan,
  reserveMonthlyHighlight,
} from "../src/highlights/subscriptions.js";

after(() => pool.end());

test("PostgreSQL sign-in gives each user one free plan with five clips a month", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const steamId = `free-plan-test-${randomUUID()}`;
  const signIn = () => findOrCreateProviderUser("steam", steamId, null, null);
  const userId = await signIn();
  const client = await pool.connect();
  let paidPlanId: string | null = null;
  try {
    assert.equal(await signIn(), userId);
    const overview = await getSubscriptionOverview(userId);
    assert.equal(overview.subscription?.plan_code, "free");
    assert.equal(overview.subscription?.period_end, null);
    assert.equal(overview.usage.monthly_highlight_limit, 5);

    await client.query("BEGIN");
    const plan = await lockActiveSubscriptionPlan(client, userId);
    assert.equal(plan?.maxConcurrentRenders, 1);
    for (let clip = 0; clip < 5; clip += 1) {
      assert.ok("periodStart" in await reserveMonthlyHighlight(client, userId, plan!.monthlyHighlightLimit));
    }
    assert.deepEqual(
      await reserveMonthlyHighlight(client, userId, plan!.monthlyHighlightLimit),
      { code: "monthly_highlight_limit_reached" },
    );
    await client.query("ROLLBACK");

    // Signing in must never replace or duplicate a plan the user already has.
    const paid = await pool.query<{ id: string }>(
      `INSERT INTO subscription_plans (
         plan_code, display_name, monthly_highlight_limit,
         max_storage_bytes, max_concurrent_renders
       ) VALUES ($1, 'Paid test', 50, 1024, 1) RETURNING id`,
      [`p-${randomUUID().slice(0, 20)}`],
    );
    paidPlanId = paid.rows[0].id;
    await pool.query(
      "UPDATE user_subscriptions SET plan_id = $2 WHERE user_id = $1",
      [userId, paidPlanId],
    );
    await signIn();
    const subscriptions = await pool.query(
      "SELECT plan_id FROM user_subscriptions WHERE user_id = $1",
      [userId],
    );
    assert.deepEqual(subscriptions.rows, [{ plan_id: paidPlanId }]);
  } finally {
    client.release();
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    if (paidPlanId) {
      await pool.query("DELETE FROM subscription_plans WHERE id = $1", [paidPlanId]);
    }
  }
});
