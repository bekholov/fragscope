import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { DemoApiError, getFaceitDemoAcquisitionStatus, requestFaceitDemoAcquisition } from "../src/highlights/demoAcquisitions.js";
import { claimNextDemoAcquisition } from "../src/highlights/acquisitionWorker.js";
import { parseAllowedDemoHosts } from "../src/highlights/demoUrl.js";
import {
  claimNextDemoParseJob,
  enqueueDownloadedDemos,
} from "../src/highlights/processingWorker.js";
import { listUserFaceitDemoMoments } from "../src/highlights/momentService.js";

test("PostgreSQL acquisition ownership, deduplication and lease recovery", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const { pool } = await import("../src/db/pool.js");
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const faceitId = `test-faceit-${randomUUID()}`;
  const providerMatchId = `test-match-${randomUUID()}`;
  const unavailableMatchId = `test-no-demo-${randomUUID()}`;
  const allowedHosts = parseAllowedDemoHosts("demos.faceit.example");

  try {
    await pool.query("INSERT INTO users (id) VALUES ($1), ($2)", [
      userId,
      otherUserId,
    ]);
    await pool.query(
      `INSERT INTO provider_accounts
         (user_id, provider, provider_user_id, linkage_status, verified_at)
       VALUES ($1, 'faceit', $2, 'verified', NOW())`,
      [userId, faceitId],
    );
    const match = await pool.query<{ id: string }>(
      `INSERT INTO matches
         (provider, provider_match_id, demo_status, demo_urls)
       VALUES ('faceit', $1, 'available', $2::jsonb)
       RETURNING id`,
      [providerMatchId, JSON.stringify(["https://demos.faceit.example/demo.dem"])],
    );
    await pool.query(
      `INSERT INTO match_players (match_id, provider, provider_player_id)
       VALUES ($1, 'faceit', $2)`,
      [match.rows[0].id, faceitId],
    );
    const unavailableMatch = await pool.query<{ id: string }>(
      `INSERT INTO matches
         (provider, provider_match_id, demo_status, demo_urls)
       VALUES ('faceit', $1, 'pending', '[]'::jsonb)
       RETURNING id`,
      [unavailableMatchId],
    );
    await pool.query(
      `INSERT INTO match_players (match_id, provider, provider_player_id)
       VALUES ($1, 'faceit', $2)`,
      [unavailableMatch.rows[0].id, faceitId],
    );

    assert.equal(
      await requestFaceitDemoAcquisition(
        userId,
        providerMatchId,
        allowedHosts,
        4,
      ),
      "waiting_for_download",
    );
    assert.equal(
      await requestFaceitDemoAcquisition(
        userId,
        providerMatchId,
        allowedHosts,
        4,
      ),
      "waiting_for_download",
    );

    const count = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM faceit_demo_acquisitions
       WHERE user_id = $1 AND match_id = $2`,
      [userId, match.rows[0].id],
    );
    assert.equal(count.rows[0].count, 1);
    await assert.rejects(
      requestFaceitDemoAcquisition(
        userId,
        unavailableMatchId,
        allowedHosts,
        4,
      ),
      (error: unknown) =>
        error instanceof DemoApiError &&
        error.code === "FACEIT_DEMO_UNAVAILABLE",
    );
    const unavailableCount = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM faceit_demo_acquisitions d
       JOIN matches m ON m.id = d.match_id
       WHERE d.user_id = $1 AND m.provider_match_id = $2`,
      [userId, unavailableMatchId],
    );
    assert.equal(unavailableCount.rows[0].count, 0);
    await assert.rejects(
      getFaceitDemoAcquisitionStatus(
        otherUserId,
        providerMatchId,
        allowedHosts,
      ),
      (error: unknown) =>
        error instanceof DemoApiError && error.statusCode === 404,
    );

    const first = await claimNextDemoAcquisition("test-worker-1", 60);
    assert.ok(first);
    assert.equal(first.user_id, userId);
    assert.equal(first.attempts, 1);
    assert.equal(await claimNextDemoAcquisition("test-worker-2", 60), null);

    await pool.query(
      `UPDATE faceit_demo_acquisitions
       SET lease_expires_at = NOW() - INTERVAL '1 second',
           next_run_at = NOW() - INTERVAL '1 second'
       WHERE id = $1`,
      [first.id],
    );
    const recovered = await claimNextDemoAcquisition("test-worker-2", 60);
    assert.ok(recovered);
    assert.equal(recovered.id, first.id);
    assert.equal(recovered.attempts, 2);
    assert.notEqual(recovered.storage_id, first.storage_id);

    const storageId = randomUUID();
    const sha256 = "a".repeat(64);
    await pool.query(
      `UPDATE faceit_demo_acquisitions
       SET status = 'downloaded',
           storage_id = $2,
           file_size_bytes = 1024,
           sha256 = $3,
           downloaded_at = NOW(),
           expires_at = NOW() + INTERVAL '1 day',
           lease_expires_at = NULL,
           locked_at = NULL,
           locked_by = NULL
       WHERE id = $1`,
      [recovered.id, storageId, sha256],
    );
    await enqueueDownloadedDemos();
    await enqueueDownloadedDemos();
    const queued = await pool.query(
      `SELECT id
       FROM highlight_jobs
       WHERE user_id = $1 AND match_id = $2 AND source_provider = 'faceit'`,
      [userId, match.rows[0].id],
    );
    assert.equal(queued.rowCount, 1);
    const firstParseJob = await claimNextDemoParseJob("parser-worker-1", 60);
    assert.ok(firstParseJob);
    assert.equal(firstParseJob.user_id, userId);
    assert.equal(firstParseJob.attempts, 1);
    assert.equal(await claimNextDemoParseJob("parser-worker-2", 60), null);
    const claimedJob = await pool.query<{ id: string }>(
      `SELECT id FROM highlight_jobs
       WHERE user_id = $1 AND match_id = $2`,
      [userId, match.rows[0].id],
    );
    await pool.query(
      `UPDATE highlight_jobs
       SET lease_expires_at = NOW() - INTERVAL '1 second'
       WHERE id = $1`,
      [claimedJob.rows[0].id],
    );
    const recoveredParseJob = await claimNextDemoParseJob("parser-worker-2", 60);
    assert.ok(recoveredParseJob);
    assert.equal(recoveredParseJob.id, claimedJob.rows[0].id);
    assert.equal(recoveredParseJob.attempts, 2);
    await pool.query(
      `UPDATE highlight_jobs
       SET status = 'blocked', stage = 'rendering', progress = 100,
           error_code = 'capture_adapter_not_configured',
           locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
           completed_at = NULL
       WHERE id = $1`,
      [recoveredParseJob.id],
    );
    const parsed = await pool.query<{ id: string }>(
      `INSERT INTO faceit_demo_parses
         (highlight_job_id, acquisition_id, user_id, demo_sha256,
          file_size_bytes, parser_name, parser_version, map_name,
          tick_rate, round_count, kill_count)
       VALUES ($1, $2, $3, $4, 1024, 'test-parser', '1.0.0',
               'de_mirage', 64, 1, 0)
       RETURNING id`,
      [recoveredParseJob.id, recovered.id, userId, sha256],
    );
    const playerSteamId = "76561198000000001";
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name)
       VALUES ($1, $2, 'Test player')`,
      [parsed.rows[0].id, playerSteamId],
    );
    await pool.query(
      `INSERT INTO faceit_demo_rounds
         (parse_id, round_number, start_tick, end_tick, winner_team)
       VALUES ($1, 1, 100, 1000, 'CT')`,
      [parsed.rows[0].id],
    );
    await pool.query(
      `INSERT INTO faceit_demo_moments
         (parse_id, round_number, moment_key, moment_type,
          player_steam_id, kill_count, headshot_count, tick, timestamp_ms)
       VALUES ($1, 1, 'double:1:player:200', 'double_kill',
               $2, 2, 1, 200, 3125)`,
      [parsed.rows[0].id, playerSteamId],
    );
    const ownMoments = await listUserFaceitDemoMoments(userId);
    assert.equal(ownMoments.processing.length, 1);
    assert.equal(ownMoments.moments.length, 1);
    assert.equal(ownMoments.moments[0].provider_match_id, providerMatchId);
    assert.equal(ownMoments.moments[0].map_name, "de_mirage");
    assert.equal(ownMoments.processing[0].player, null);

    const teammateSteamId = "76561198000000009";
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name)
       VALUES ($1, $2, 'Teammate')`,
      [parsed.rows[0].id, teammateSteamId],
    );
    const teammateMoment = await pool.query<{ id: string }>(
      `INSERT INTO faceit_demo_moments
         (parse_id, round_number, moment_key, moment_type,
          player_steam_id, kill_count, headshot_count, tick, timestamp_ms)
       VALUES ($1, 1, 'double:1:teammate:300', 'double_kill',
               $2, 2, 0, 300, 4688)
       RETURNING id`,
      [parsed.rows[0].id, teammateSteamId],
    );
    assert.equal((await listUserFaceitDemoMoments(userId)).moments.length, 2);
    await pool.query(
      `INSERT INTO provider_accounts
         (user_id, provider, provider_user_id, linkage_status, verified_at)
       VALUES ($1, 'steam', $2, 'verified', NOW())`,
      [userId, playerSteamId],
    );
    const steamMoments = await listUserFaceitDemoMoments(userId);
    assert.deepEqual(
      steamMoments.moments.map((moment) => moment.player_name),
      ["Test player"],
    );
    assert.equal(steamMoments.processing.length, 1);
    // Matches parsed before totals were counted show none.
    assert.equal(steamMoments.processing[0].player, null);
    await pool.query(
      `UPDATE faceit_demo_players
       SET kills = CASE WHEN steam_id = $2 THEN 21 ELSE 5 END,
           deaths = 14, damage = 1980, rounds_won = 1, assists = 4, kast_rounds = 1
       WHERE parse_id = $1`,
      [parsed.rows[0].id, playerSteamId],
    );
    assert.deepEqual(
      (await listUserFaceitDemoMoments(userId)).processing[0].player,
      {
        kills: 21, deaths: 14, damage: 1980, rounds_won: 1, kast: 100, useful_rounds: 1, rating: 18.22,
        rounds: [{ kills: 0, died: false, won: null, side: null, shots: [] }],
      },
    );

    // Parsing alone may complete a job; a requested clip must be published first.
    const completeJob = () => pool.query(
      `UPDATE highlight_jobs
       SET status = 'completed', completed_at = NOW()
       WHERE id = $1`,
      [recoveredParseJob.id],
    );
    await completeJob();
    await pool.query(
      `UPDATE highlight_jobs SET status = 'blocked', completed_at = NULL WHERE id = $1`,
      [recoveredParseJob.id],
    );
    await pool.query(
      `INSERT INTO highlight_render_jobs
         (highlight_job_id, moment_id, parse_id, user_id, quota_period_start)
       VALUES ($1, $2, $3, $4, date_trunc('month', NOW())::date)`,
      [recoveredParseJob.id, teammateMoment.rows[0].id, parsed.rows[0].id, userId],
    );
    await assert.rejects(
      completeJob(),
      /cannot complete before all videos and thumbnails are published/,
    );
    const otherMoments = await listUserFaceitDemoMoments(otherUserId);
    assert.deepEqual(otherMoments, { processing: [], moments: [] });
  } finally {
    await pool.query(
      "DELETE FROM matches WHERE provider = 'faceit' AND provider_match_id = $1",
      [providerMatchId],
    );
    await pool.query(
      "DELETE FROM matches WHERE provider = 'faceit' AND provider_match_id = $1",
      [unavailableMatchId],
    );
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [
      [userId, otherUserId],
    ]);
    await pool.end();
  }
});
