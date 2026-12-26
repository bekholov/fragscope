import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { config } from "../src/config.js";
import { pool } from "../src/db/pool.js";
import {
  claimNextRenderJob,
  processRenderJob,
  recordRenderFailure,
  RenderError,
} from "../src/highlights/renderWorker.js";

type Fixture = {
  userId: string;
  matchId: string;
  planId: string;
  acquisitionId: string;
  renderJobId: string;
};

async function createQueuedRender(fixtures: Fixture[]): Promise<Fixture> {
  const userId = randomUUID();
  const faceitId = `render-test-faceit-${randomUUID()}`;
  const matchId = `render-test-match-${randomUUID()}`;
  const planCode = `r-${randomUUID().replace(/-/g, "").slice(0, 20)}`;
  const acquisitionId = randomUUID();
  const storageId = randomUUID();
  const highlightJobId = randomUUID();
  const parseId = randomUUID();
  const momentId = randomUUID();
  const renderJobId = randomUUID();
  const playerSteamId = "76561198000000002";

  await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
  const plan = await pool.query<{ id: string }>(
    `INSERT INTO subscription_plans (
       plan_code, display_name, monthly_highlight_limit,
       max_storage_bytes, max_concurrent_renders
     ) VALUES ($1, 'Render test', 3, 1048576, 1)
     RETURNING id`,
    [planCode],
  );
  const planId = plan.rows[0].id;
  await pool.query(
    `INSERT INTO user_subscriptions (user_id, plan_id, status, period_start)
     VALUES ($1, $2, 'active', NOW())`,
    [userId, planId],
  );
  await pool.query(
    `INSERT INTO provider_accounts
       (user_id, provider, provider_user_id, linkage_status, verified_at)
     VALUES ($1, 'faceit', $2, 'verified', NOW())`,
    [userId, faceitId],
  );
  const match = await pool.query<{ id: string }>(
    `INSERT INTO matches (provider, provider_match_id, map)
     VALUES ('faceit', $1, 'de_mirage') RETURNING id`,
    [matchId],
  );
  await pool.query(
    `INSERT INTO match_players (match_id, provider, provider_player_id)
     VALUES ($1, 'faceit', $2)`,
    [match.rows[0].id, faceitId],
  );
  await pool.query(
    `INSERT INTO highlight_jobs (
       id, user_id, match_id, source_provider, provider_match_id,
       status, stage, progress
     ) VALUES ($1, $2, $3, 'faceit', $4, 'queued', 'rendering', 0)`,
    [highlightJobId, userId, match.rows[0].id, matchId],
  );
  await pool.query(
    `INSERT INTO faceit_demo_acquisitions (
       id, user_id, match_id, provider_match_id, status, storage_id,
       file_size_bytes, sha256, downloaded_at, expires_at
     ) VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
    [acquisitionId, userId, match.rows[0].id, matchId, storageId, "a".repeat(64)],
  );
  await pool.query(
    `INSERT INTO faceit_demo_parses (
       id, highlight_job_id, acquisition_id, user_id, demo_sha256,
       file_size_bytes, parser_name, parser_version, map_name,
       tick_rate, round_count, kill_count
     ) VALUES ($1, $2, $3, $4, $5, 1024, 'test', '1', 'de_mirage', 64, 1, 0)`,
    [parseId, highlightJobId, acquisitionId, userId, "a".repeat(64)],
  );
  await pool.query(
    `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name)
     VALUES ($1, $2, 'Render test player')`,
    [parseId, playerSteamId],
  );
  await pool.query(
    `INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick)
     VALUES ($1, 1, 100, 1000)`,
    [parseId],
  );
  await pool.query(
    `INSERT INTO faceit_demo_moments (
       id, parse_id, round_number, moment_key, moment_type,
       player_steam_id, kill_count, headshot_count, tick, timestamp_ms,
       clip_start_tick, clip_end_tick, clip_start_ms, clip_end_ms
     ) VALUES ($1, $2, 1, 'double:1:player:500', 'double_kill',
               $3, 2, 1, 500, 7813, 372, 692, 5813, 10813)`,
    [momentId, parseId, playerSteamId],
  );
  const usagePeriod = await pool.query<{ period_start: string }>(
    `INSERT INTO user_monthly_usage (user_id, period_start, reserved_highlights)
     VALUES ($1, date_trunc('month', NOW())::date, 1)
     RETURNING period_start::text`,
    [userId],
  );
  await pool.query(
    `INSERT INTO highlight_render_jobs (
       id, highlight_job_id, moment_id, parse_id, user_id, status,
       entitlement_reserved, quota_period_start
     ) VALUES ($1, $2, $3, $4, $5, 'queued', TRUE, $6)`,
    [renderJobId, highlightJobId, momentId, parseId, userId, usagePeriod.rows[0].period_start],
  );

  const fixture = { userId, matchId, planId, acquisitionId, renderJobId };
  fixtures.push(fixture);
  return fixture;
}

async function removeFixtures(fixtures: Fixture[]): Promise<void> {
  for (const { userId, matchId, planId } of fixtures) {
    await pool.query(
      "DELETE FROM matches WHERE provider = 'faceit' AND provider_match_id = $1",
      [matchId],
    );
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.query("DELETE FROM subscription_plans WHERE id = $1", [planId]);
  }
}

after(() => pool.end());

test("PostgreSQL render claims enforce ownership, concurrency and lease recovery", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const fixtures: Fixture[] = [];
  try {
    const { userId, renderJobId } = await createQueuedRender(fixtures);

    const claimed = await claimNextRenderJob("render-worker-one", 60);
    assert.equal(claimed?.id, renderJobId);
    assert.equal(claimed?.user_id, userId);
    assert.equal(claimed?.attempts, 1);
    assert.equal(await claimNextRenderJob("render-worker-two", 60), null);

    await pool.query(
      `UPDATE highlight_render_jobs
       SET lease_expires_at = NOW() - INTERVAL '1 second'
       WHERE id = $1`,
      [renderJobId],
    );
    const recovered = await claimNextRenderJob("render-worker-two", 60);
    assert.equal(recovered?.id, renderJobId);
    assert.equal(recovered?.attempts, 2);
  } finally {
    await removeFixtures(fixtures);
  }
});

test("PostgreSQL render queue serves whoever has waited longest", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const fixtures: Fixture[] = [];
  try {
    const older = await createQueuedRender(fixtures);
    const newer = await createQueuedRender(fixtures);
    await pool.query(
      "UPDATE highlight_render_jobs SET next_run_at = NOW() - INTERVAL '10 minutes' WHERE id = $1",
      [older.renderJobId],
    );
    // A fresher subscription must not jump the queue.
    await pool.query(
      `UPDATE user_subscriptions SET period_start = period_start - INTERVAL '5 days'
       WHERE user_id = $1`,
      [older.userId],
    );
    assert.equal((await claimNextRenderJob("render-worker-one", 60))?.id, older.renderJobId);
    assert.equal((await claimNextRenderJob("render-worker-one", 60))?.id, newer.renderJobId);
  } finally {
    await removeFixtures(fixtures);
  }
});

test("PostgreSQL render queue skips users whose jobs cannot run", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const fixtures: Fixture[] = [];
  try {
    // The newest subscription is considered first, so these two go ahead of the
    // runnable job.
    const runnable = await createQueuedRender(fixtures);
    const unlinked = await createQueuedRender(fixtures);
    const expired = await createQueuedRender(fixtures);
    await pool.query(
      `UPDATE provider_accounts SET linkage_status = 'unverified'
       WHERE user_id = $1 AND provider = 'faceit'`,
      [unlinked.userId],
    );
    await pool.query(
      "UPDATE faceit_demo_acquisitions SET expires_at = NOW() - INTERVAL '1 second' WHERE id = $1",
      [expired.acquisitionId],
    );

    const claimed = await claimNextRenderJob("render-worker-one", 60);
    assert.equal(claimed?.id, runnable.renderJobId);
    assert.equal(await claimNextRenderJob("render-worker-two", 60), null);

    const jobs = await pool.query(
      `SELECT render.id, render.status, render.error_code, usage.reserved_highlights
       FROM highlight_render_jobs render
       JOIN user_monthly_usage usage ON usage.user_id = render.user_id
       WHERE render.id = ANY($1::uuid[])`,
      [[unlinked.renderJobId, expired.renderJobId]],
    );
    const byId = new Map(jobs.rows.map((row) => [row.id, row]));
    assert.equal(byId.get(unlinked.renderJobId).status, "queued");
    assert.equal(byId.get(expired.renderJobId).status, "blocked");
    assert.equal(byId.get(expired.renderJobId).error_code, "demo_expired");
    assert.equal(byId.get(expired.renderJobId).reserved_highlights, 0);
  } finally {
    await removeFixtures(fixtures);
  }
});

test("PostgreSQL render failures are recorded and return reserved quota", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true" || config.CS2_CAPTURE_ADAPTER) {
    context.skip("Requires RUN_DATABASE_TESTS=true and no capture adapter");
    return;
  }

  const fixtures: Fixture[] = [];
  try {
    const { renderJobId } = await createQueuedRender(fixtures);
    const job = await claimNextRenderJob("render-worker-one", 60);
    assert.equal(job?.id, renderJobId);
    await processRenderJob(job!, {
      workerId: "render-worker-one",
      retryBaseSeconds: 1,
      signal: new AbortController().signal,
    });
    const result = await pool.query(
      `SELECT render.status, render.error_code, usage.reserved_highlights,
              highlight.status AS parent_status
       FROM highlight_render_jobs render
       JOIN highlight_jobs highlight ON highlight.id = render.highlight_job_id
       JOIN user_monthly_usage usage ON usage.user_id = render.user_id
       WHERE render.id = $1`,
      [renderJobId],
    );
    assert.deepEqual(result.rows[0], {
      status: "blocked",
      error_code: "capture_adapter_not_configured",
      reserved_highlights: 0,
      parent_status: "blocked",
    });
  } finally {
    await removeFixtures(fixtures);
  }
});

test("PostgreSQL clips wait until the recording computer is ready", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const fixtures: Fixture[] = [];
  try {
    const { renderJobId } = await createQueuedRender(fixtures);
    const state = async () => (await pool.query(
      `SELECT status, attempts, entitlement_reserved, next_run_at > NOW() + INTERVAL '1 minute' AS waits
       FROM highlight_render_jobs WHERE id = $1`,
      [renderJobId],
    )).rows[0];
    // More rounds than the job has attempts.
    for (const code of [
      "capture_game_already_running", "capture_steam_not_running",
      "capture_steam_not_signed_in", "capture_steam_check_failed",
    ]) {
      const job = await claimNextRenderJob("render-worker-one", 60);
      assert.equal(job?.id, renderJobId);
      await recordRenderFailure(
        job!, "render-worker-one", new RenderError(code, true), 1,
      );
      assert.deepEqual(await state(), {
        status: "queued", attempts: 0, entitlement_reserved: true, waits: true,
      });
      await pool.query("UPDATE highlight_render_jobs SET next_run_at = NOW() WHERE id = $1", [renderJobId]);
    }
  } finally {
    await removeFixtures(fixtures);
  }
});
