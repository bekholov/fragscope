import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { adminPanelStore } from "../src/admin/adminPanelStore.js";
import { setUserBlocked } from "../src/admin/adminActions.js";
import { ownerTelegramId } from "../src/admin/siteAdmin.js";
import { clipRefusal, isSwitchedOn } from "../src/admin/siteSwitches.js";
import { takeServiceAlerts } from "../src/background/ownerAlerts.js";
import { findOrCreateProviderUser, SignInRefused } from "../src/db/identity.js";
import { pool } from "../src/db/pool.js";
import { getSubscriptionOverview, reserveClips } from "../src/highlights/subscriptions.js";
import { telegramBotStore } from "../src/highlights/telegramBotStore.js";

const skip = process.env.RUN_DATABASE_TESTS === "true"
  ? false
  : "Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage";

const digits = () => String(100_000_000 + randomBytes(4).readUInt32BE() % 800_000_000);

test("the owner's actions change the real rows", { skip }, async () => {
  const telegramId = digits();
  const ownerId = digits();
  const userId = await findOrCreateProviderUser("telegram", telegramId, "Ali", null);
  const owner = await findOrCreateProviderUser("telegram", ownerId, "Egasi", null);
  const matchId = randomUUID();
  const demoId = randomUUID();
  const jobId = randomUUID();
  const parseId = randomUUID();
  const momentId = randomUUID();
  const clipId = randomUUID();
  const code = `test-${randomUUID()}`;
  try {
    // Who the owner is comes from a linked Telegram account only.
    assert.equal(await ownerTelegramId(owner, [ownerId]), ownerId);
    assert.equal(await ownerTelegramId(userId, [ownerId]), null);
    assert.equal(await ownerTelegramId(owner, []), null);

    // Extra clips raise this month's limit in both places.
    const clips = async () => (await getSubscriptionOverview(userId)).usage.monthly_highlight_limit;
    assert.equal(await clips(), 5);
    assert.equal(await adminPanelStore.addBonus(userId, 2), null);
    assert.equal(await clips(), 7);
    const client = await pool.connect();
    try {
      let taken = 0;
      while (taken < 20 && "periodStart" in await reserveClips(client, userId, { monthlyHighlightLimit: 5, window: null })) taken += 1;
      assert.equal(taken, 7);
    } finally {
      client.release();
    }
    assert.equal(await adminPanelStore.addBonus(randomUUID(), 2), "user_not_found");

    // A plan replaces the current one.
    assert.equal(await adminPanelStore.setPlan(userId, "no-such-plan"), "plan_not_found");
    assert.equal(await adminPanelStore.setPlan(userId, "free"), null);
    const current = await pool.query(
      "SELECT 1 FROM user_subscriptions WHERE user_id = $1 AND status = 'active'", [userId],
    );
    assert.equal(current.rowCount, 1);

    // A queued clip leaves the queue and gives its place back.
    await pool.query(
      `INSERT INTO matches (id, provider, provider_match_id) VALUES ($1, 'steam', $2)`,
      [matchId, code],
    );
    await pool.query(
      `INSERT INTO faceit_demo_acquisitions
         (id, user_id, match_id, provider_match_id, status, error_code)
       VALUES ($1, $2, $3, $4, 'failed', 'demo_download_failed')`,
      [demoId, userId, matchId, code],
    );
    const problem = async () => (await adminPanelStore.problems(userId))
      .find((item) => item.id === demoId);
    assert.equal((await problem())?.code, "demo_download_failed");
    assert.equal((await problem())?.kind, "download");
    await adminPanelStore.hide("download", demoId);
    assert.equal(await problem(), undefined);
    await pool.query(
      "UPDATE faceit_demo_acquisitions SET updated_at = NOW() + INTERVAL '1 second' WHERE id = $1",
      [demoId],
    );
    assert.ok(await problem(), "a new failure comes back");
    assert.equal(await adminPanelStore.retry("download", demoId), null);
    assert.equal(await problem(), undefined);
    assert.equal(await adminPanelStore.retry("download", demoId), "problem_not_found");
    assert.equal(await adminPanelStore.retry("upload", demoId), "upload_needs_sender");

    const hash = "a".repeat(64);
    await pool.query(
      `UPDATE faceit_demo_acquisitions SET status = 'downloaded', storage_id = $2,
         file_size_bytes = 1024, sha256 = $3, downloaded_at = NOW(),
         expires_at = NOW() + INTERVAL '1 day' WHERE id = $1`,
      [demoId, randomUUID(), hash],
    );
    await pool.query(
      `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
       VALUES ($1, $2, $3, 'steam', $4, 'queued', 'rendering', 0)`,
      [jobId, userId, matchId, code],
    );
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count)
       VALUES ($1, $2, $3, $4, $5, 1024, 'test', '1', 'de_inferno', 64, 1, 3)`,
      [parseId, jobId, demoId, userId, hash],
    );
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name)
       VALUES ($1, '76561198000000001', 'Test')`,
      [parseId],
    );
    await pool.query(
      "INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick) VALUES ($1, 1, 0, 2000)",
      [parseId],
    );
    await pool.query(
      `INSERT INTO faceit_demo_moments (id, parse_id, round_number, moment_key, moment_type,
         player_steam_id, weapon, kill_count, headshot_count, tick, timestamp_ms)
       VALUES ($1, $2, 1, 'k', 'ace', '76561198000000001', 'ak47', 5, 1, 500, 7000)`,
      [momentId, parseId],
    );
    await pool.query(
      `INSERT INTO highlight_render_jobs (id, highlight_job_id, moment_id, parse_id, user_id,
         status, entitlement_reserved, quota_period_start)
       VALUES ($1, $2, $3, $4, $5, 'queued', TRUE, date_trunc('month', NOW())::date)`,
      [clipId, jobId, momentId, parseId, userId],
    );
    const queued = (await adminPanelStore.queue()).find((item) => item.id === clipId);
    assert.equal(queued?.recording, false);
    assert.equal(queued?.momentType, "ace");
    const used = async () => (await getSubscriptionOverview(userId)).usage.reserved_highlights;
    const before = await used();
    assert.equal(await adminPanelStore.cancelClip(clipId), null);
    assert.equal(await used(), before - 1);
    assert.equal(await adminPanelStore.cancelClip(clipId), "clip_already_started");
    const job = await pool.query("SELECT status FROM highlight_jobs WHERE id = $1", [jobId]);
    assert.equal(job.rows[0].status, "blocked");

    // Blocking signs the person out everywhere and the owner cannot block themself.
    await pool.query(
      `INSERT INTO sessions (user_id, refresh_token_hash, expires_at)
       VALUES ($1, $2, NOW() + INTERVAL '1 day')`,
      [userId, randomBytes(32).toString("hex")],
    );
    assert.ok(await telegramBotStore.account(telegramId));
    assert.equal(await setUserBlocked(userId, true, [ownerId]), null);
    const open = await pool.query(
      "SELECT 1 FROM sessions WHERE user_id = $1 AND revoked_at IS NULL", [userId],
    );
    assert.equal(open.rowCount, 0);
    assert.equal(await clipRefusal(userId), "account_blocked");
    assert.equal(await telegramBotStore.account(telegramId), null);
    assert.equal((await adminPanelStore.user(userId))?.blocked, true);
    await assert.rejects(
      findOrCreateProviderUser("telegram", telegramId, "Ali", null),
      (error) => error instanceof SignInRefused && error.reason === "blocked",
    );
    assert.equal(await setUserBlocked(owner, true, [ownerId]), "cannot_block_owner");
    assert.equal(await setUserBlocked(userId, false, [ownerId]), null);
    assert.equal(await clipRefusal(userId), null);

    // Switches.
    await adminPanelStore.setSwitch("clips", false);
    await adminPanelStore.setSwitch("sign_ups", false);
    assert.equal(await clipRefusal(userId), "clips_paused");
    assert.equal((await adminPanelStore.switches()).auto_clips, true);
    await assert.rejects(
      findOrCreateProviderUser("telegram", digits(), "Yangi", null),
      (error) => error instanceof SignInRefused && error.reason === "closed",
    );
    assert.equal(await findOrCreateProviderUser("telegram", telegramId, "Ali", null), userId);
    await adminPanelStore.setSwitch("clips", true);
    await adminPanelStore.setSwitch("sign_ups", true);
    assert.equal(await isSwitchedOn("clips"), true);

    // The log reads backwards in pages.
    await adminPanelStore.record(ownerId, "bonus_added", "bir");
    await adminPanelStore.record(ownerId, "bonus_added", "ikki");
    const [newest] = await adminPanelStore.log(null, 1);
    assert.equal(newest.subject, "ikki");
    assert.equal((await adminPanelStore.log(newest.id, 1))[0].subject, "bir");
  } finally {
    await pool.query("DELETE FROM site_switches");
    await pool.query("DELETE FROM admin_actions WHERE admin_id = $1", [ownerId]);
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[userId, owner]]);
    await pool.query("DELETE FROM matches WHERE id = $1", [matchId]);
  }
});

test("the owner hears once that a program stopped and once that it is back", { skip }, async () => {
  const seen = (ago: string) => pool.query(
    `INSERT INTO service_heartbeats (name, last_seen_at) VALUES ('parser', NOW() - $1::interval)
     ON CONFLICT (name) DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at`,
    [ago],
  );
  try {
    await seen("10 seconds");
    assert.deepEqual(await takeServiceAlerts(), []);
    await seen("10 minutes");
    assert.match((await takeServiceAlerts()).join(), /Demo tahlilchi ishlamayapti/);
    assert.deepEqual(await takeServiceAlerts(), []);
    assert.equal((await adminPanelStore.services()).find(({ name }) => name === "parser")?.running, false);
    await seen("1 second");
    assert.match((await takeServiceAlerts()).join(), /Demo tahlilchi yana ishlayapti/);
    assert.deepEqual(await takeServiceAlerts(), []);
  } finally {
    await pool.query("DELETE FROM service_heartbeats");
  }
});

test.after(() => pool.end());
