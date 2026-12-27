import { cancelQueuedClip } from "../src/admin/adminActions.js";
import { retryUserRenderJob } from "../src/highlights/renderRoutes.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { config } from "../src/config.js";
import { pool } from "../src/db/pool.js";
import { listUserFaceitDemoMoments } from "../src/highlights/momentService.js";
import { listTeammates } from "../src/highlights/renderWorker.js";
import { createUserMomentClip, createUserRoundClip } from "../src/highlights/roundClip.js";

const enabled = process.env.RUN_DATABASE_TESTS === "true";
after(() => pool.end());

test("any round with a kill becomes a clip, once", { skip: !enabled }, async () => {
  const [userId, jobId, demoId, parseId] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const matchId = `round-${userId}`;
  const me = `7656119${String(Date.now()).slice(-10)}`;
  const enemy = (index: number) => `7656118000000000${index}`;
  const { CS2_CAPTURE_ADAPTER: adapter, CS2_CAPTURE_ADAPTER_VERSION: version } = config;
  Object.assign(config, { CS2_CAPTURE_ADAPTER: "C:/adapter.mjs", CS2_CAPTURE_ADAPTER_VERSION: "test" });
  const mate = "76561180000000009";
  let match = "";
  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, linkage_status, verified_at)
       VALUES ($1, 'steam', $2, 'verified', NOW())`, [userId, me]);
    await pool.query(
      `INSERT INTO user_subscriptions (user_id, plan_id, status, period_start)
       SELECT $1, id, 'active', NOW() FROM subscription_plans WHERE plan_code = 'free'`, [userId]);
    match = (await pool.query<{ id: string }>(
      `INSERT INTO matches (provider, provider_match_id, status, finished_at)
       VALUES ('steam', $1, 'finished', NOW()) RETURNING id`, [matchId])).rows[0].id;
    await pool.query(
      `INSERT INTO match_players (match_id, provider, provider_player_id) VALUES ($1, 'steam', $2)`,
      [match, me]);
    await pool.query(
      `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage)
       VALUES ($1, $2, $3, 'steam', $4, 'completed', 'publishing')`, [jobId, userId, match, matchId]);
    await pool.query(
      `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status, storage_id,
         file_size_bytes, sha256, downloaded_at, expires_at)
       VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
      [demoId, userId, match, matchId, randomUUID(), "b".repeat(64)]);
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, total_ticks)
       VALUES ($1, $2, $3, $4, $5, 1024, 'test', '1', 'de_mirage', 64, 3, 4, 40000)`,
      [parseId, jobId, demoId, userId, "b".repeat(64)]);
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name, kills, deaths, rounds_won)
       VALUES ($1, $2, 'Me', 4, 1, 2)`, [parseId, me]);
    for (const index of [1, 2, 3, 4]) {
      await pool.query(
        "INSERT INTO faceit_demo_players (parse_id, steam_id) VALUES ($1, $2)", [parseId, enemy(index)]);
    }
    for (const [round, start, winner] of [[1, 1000, "CT"], [2, 11000, "TERRORIST"], [3, 21000, "CT"]]) {
      await pool.query(
        `INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick, winner_team)
         VALUES ($1, $2, $3, $4, $5)`, [parseId, round, start, Number(start) + 8000, winner]);
    }
    const kills = [[1, 1, 3000], [2, 1, 6200], [3, 1, 6300], [4, 3, 25000]];
    for (const [index, round, tick] of kills) {
      await pool.query(
        `INSERT INTO faceit_demo_kill_events (parse_id, event_index, round_number, tick, timestamp_ms,
           killer_steam_id, victim_steam_id, killer_team, victim_team, weapon, is_headshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'CT', 'TERRORIST', 'ak47', $8)`,
        [parseId, index, round, tick, Math.round((tick - 1000) * 1000 / 64), me, enemy(index), index === 2]);
    }
    await pool.query("INSERT INTO faceit_demo_players (parse_id, steam_id) VALUES ($1, $2)", [parseId, mate]);
    await pool.query(
      `INSERT INTO faceit_demo_kill_events (parse_id, event_index, round_number, tick,
         killer_steam_id, victim_steam_id, killer_team, victim_team)
       VALUES ($1, 5, 1, 7000, $2, $3, 'CT', 'TERRORIST')`, [parseId, mate, enemy(4)]);
    // What a match parsed earlier holds: the same two kills under two names.
    for (const type of ["double_kill", "ak47_multi_kill"]) {
      await pool.query(
        `INSERT INTO faceit_demo_moments (parse_id, round_number, moment_key, moment_type, player_steam_id,
           weapon, kill_count, headshot_count, tick, timestamp_ms, evidence, clip_start_tick, clip_end_tick,
           clip_start_ms, clip_end_ms)
         VALUES ($1, 1, $2, $2, $3, 'ak47', 2, 1, 6300, 1, '{"eventIndices":[2,3]}', 5700, 6600, 1, 2)`,
        [parseId, type, me]);
    }

    const before = await listUserFaceitDemoMoments(userId);
    assert.deepEqual(before.moments.map((moment) => moment.moment_type), ["ak47_multi_kill"]);
    assert.equal(before.processing[0].demo_available, true);
    const rounds = before.processing[0].player!.rounds;
    assert.deepEqual(rounds.map((round) => round.shots.length), [3, 0, 1]);
    assert.deepEqual(rounds[0].shots.map((shot) => shot.headshot), [false, true, false]);

    assert.equal((await createUserRoundClip(randomUUID(), matchId, 1)).ok, false);
    assert.deepEqual(await createUserRoundClip(userId, matchId, 2),
      { ok: false, statusCode: 409, code: "round_without_kills" });
    assert.equal((await createUserRoundClip(userId, matchId, 1)).ok, true);
    assert.equal((await createUserRoundClip(userId, matchId, 3)).ok, true);
    const again = await createUserRoundClip(userId, matchId, 3);
    assert.equal(!again.ok && again.code, "clip_already_requested");

    const { moments } = await listUserFaceitDemoMoments(userId);
    assert.deepEqual(
      moments.map((moment) => [moment.round_number, moment.moment_type, moment.render_status]),
      [[1, "triple_kill", "queued"], [3, "single_kill", "queued"]]);
    const saved = await pool.query(
      `SELECT clip_start_tick::int AS start, clip_end_tick::int AS "end" FROM faceit_demo_moments
       WHERE parse_id = $1 AND moment_key LIKE 'round:%' ORDER BY round_number`, [parseId]);
    assert.equal(saved.rows[0].start, 3000 - config.HIGHLIGHT_CLIP_PREROLL_SECONDS * 64);
    assert.equal(saved.rows[0].end, 6300 + config.HIGHLIGHT_CLIP_POSTROLL_SECONDS * 64);

    await pool.query("DELETE FROM highlight_render_jobs WHERE user_id = $1", [userId]);
    await pool.query("DELETE FROM faceit_demo_moments WHERE parse_id = $1 AND moment_key LIKE 'round:%'", [parseId]);
    // An older moment that misses a kill of its round is filled in, not doubled.
    const [part] = (await listUserFaceitDemoMoments(userId)).moments;
    assert.deepEqual([part.moment_type, part.kill_count], ["ak47_multi_kill", 2]);
    assert.equal((await createUserMomentClip(userId, part.moment_id, { voices: true })).ok, true);
    const chosen = await pool.query(
      "SELECT with_voices FROM highlight_render_jobs WHERE moment_id = $1", [part.moment_id]);
    assert.equal(chosen.rows[0].with_voices, true);
    const filled = (await listUserFaceitDemoMoments(userId)).moments;
    assert.deepEqual(
      filled.map((moment) => [moment.moment_id, moment.moment_type, moment.kill_count, moment.render_status]),
      [[part.moment_id, "triple_kill", 3, "queued"]]);
    assert.deepEqual(await listTeammates(part.moment_id, me), [mate]);

    // Both videos are two clips of the month, and need two that are left.
    const reserve = async (count: number) => {
      await pool.query("DELETE FROM highlight_render_jobs WHERE user_id = $1", [userId]);
      await pool.query("UPDATE user_monthly_usage SET reserved_highlights = $2 WHERE user_id = $1", [userId, count]);
    };
    const reserved = async () => (await pool.query(
      "SELECT reserved_highlights FROM user_monthly_usage WHERE user_id = $1", [userId])).rows[0].reserved_highlights;
    await reserve(4);
    const short = await createUserMomentClip(userId, part.moment_id, { format: "both" });
    assert.equal(!short.ok && short.code, "monthly_highlight_limit_short");
    assert.equal(await reserved(), 4);
    assert.equal((await createUserMomentClip(userId, part.moment_id, { format: "vertical" })).ok, true);
    assert.equal(await reserved(), 5);
    await reserve(3);
    const both = await createUserMomentClip(userId, part.moment_id, { format: "both" });
    assert.equal(await reserved(), 5);
    assert.ok(both.ok);
    // A retry takes as many again as the first time.
    await pool.query("UPDATE highlight_render_jobs SET status = 'failed', entitlement_reserved = FALSE WHERE user_id = $1", [userId]);
    await pool.query("UPDATE user_monthly_usage SET reserved_highlights = 1 WHERE user_id = $1", [userId]);
    assert.deepEqual(await retryUserRenderJob(userId, both.renderJobId), { ok: true });
    assert.equal(await reserved(), 3);
    assert.equal(await cancelQueuedClip(both.renderJobId), null);
    assert.equal(await reserved(), 1);

    // A round that could not be queued leaves nothing behind.
    await pool.query("DELETE FROM highlight_render_jobs WHERE user_id = $1", [userId]);
    await pool.query("UPDATE user_monthly_usage SET reserved_highlights = 5 WHERE user_id = $1", [userId]);
    const full = await createUserRoundClip(userId, matchId, 3);
    assert.equal(!full.ok && full.code, "monthly_highlight_limit_reached");
    const left = await pool.query(
      "SELECT 1 FROM faceit_demo_moments WHERE parse_id = $1 AND moment_key LIKE 'round:%'", [parseId]);
    assert.equal(left.rowCount, 0);
  } finally {
    Object.assign(config, { CS2_CAPTURE_ADAPTER: adapter, CS2_CAPTURE_ADAPTER_VERSION: version });
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    if (match) await pool.query("DELETE FROM matches WHERE id = $1", [match]);
  }
});
