import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import type { PoolClient } from "pg";
import { setUserPlan } from "../src/admin/adminActions.js";
import { keepDeletedUsage, restoreDeletedUsage } from "../src/db/deletedUsage.js";
import { pool } from "../src/db/pool.js";
import { hasRoomForClips, keepClip, makeRoom, trimStorage, warnAboutStorage } from "../src/highlights/clipStorage.js";
import { listClipProgress } from "../src/highlights/clipProgress.js";
import { claimNextRenderJob } from "../src/highlights/renderWorker.js";
import {
  closeEndedPlans,
  getSubscriptionOverview,
  lockActiveSubscriptionPlan,
  nextClipDay,
  reserveClips,
  settleClips,
} from "../src/highlights/subscriptions.js";

const off = process.env.RUN_DATABASE_TESTS !== "true"
  ? "Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage"
  : false;
const megabyte = 1_000_000;
const people: string[] = [];

after(async () => {
  if (!off) {
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [people]);
    await pool.query("DELETE FROM matches WHERE provider_match_id LIKE 'plus-test-%'");
    await sell(false);
  }
  await pool.end();
});

/** The switch was turned some days ago, so the time given at the start is over. */
const sell = (enabled: boolean, daysAgo = 40) => pool.query(
  `INSERT INTO site_switches (name, enabled, updated_at)
   VALUES ('plus', $1, NOW() - $2::int * INTERVAL '1 day')
   ON CONFLICT (name) DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = EXCLUDED.updated_at`,
  [enabled, daysAgo],
);

async function person(plan: "free" | "plus"): Promise<string> {
  const id = randomUUID();
  people.push(id);
  await pool.query("INSERT INTO users (id) VALUES ($1)", [id]);
  await pool.query(
    `INSERT INTO user_subscriptions (user_id, plan_id, status, period_start)
     SELECT $1, id, 'active', NOW() - INTERVAL '10 days' FROM subscription_plans WHERE plan_code = $2`,
    [id, plan],
  );
  await pool.query(
    `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
     VALUES ($1, 'steam', $2, NOW())`,
    [id, `765${String(Math.random()).slice(2, 16)}`],
  );
  return id;
}

/** One match with `count` clips in the given state, the oldest first. */
async function clips(userId: string, count: number, state: "queued" | "completed", bytes = 100 * megabyte) {
  const code = `plus-test-${randomUUID()}`;
  const [job, demo, parse] = [randomUUID(), randomUUID(), randomUUID()];
  const sha = "c".repeat(64);
  const steam = (await pool.query<{ provider_user_id: string }>(
    "SELECT provider_user_id FROM provider_accounts WHERE user_id = $1 AND provider = 'steam'", [userId],
  )).rows[0].provider_user_id;
  const match = (await pool.query<{ id: string }>(
    "INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id", [code],
  )).rows[0].id;
  await pool.query(
    "INSERT INTO match_players (match_id, provider, provider_player_id) VALUES ($1, 'steam', $2)", [match, steam],
  );
  await pool.query(
    `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
     VALUES ($1, $2, $3, 'steam', $4, 'queued', 'rendering', 0)`, [job, userId, match, code],
  );
  await pool.query(
    `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
       storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
     VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
    [demo, userId, match, code, randomUUID(), sha],
  );
  await pool.query(
    `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
       file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, parsed_at)
     VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 20, 3, NOW())`,
    [parse, job, demo, userId, sha],
  );
  await pool.query(
    "INSERT INTO faceit_demo_players (parse_id, steam_id, player_name) VALUES ($1, $2, 'P')", [parse, steam],
  );
  await pool.query(
    "INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick) VALUES ($1, 9, 0, 2000)", [parse],
  );
  const made: Array<{ moment: string; render: string; video: string }> = [];
  for (let index = 0; index < count; index += 1) {
    const item = { moment: randomUUID(), render: randomUUID(), video: randomUUID() };
    await pool.query(
      `INSERT INTO faceit_demo_moments (id, parse_id, round_number, moment_key, moment_type,
         player_steam_id, weapon, kill_count, headshot_count, tick, timestamp_ms, clip_start_tick, clip_end_tick)
       VALUES ($1, $2, 9, $4, 'ace', $3, 'ak47', 5, 1, 500, 7000, 100, 900)`,
      [item.moment, parse, steam, `k${index}`],
    );
    await pool.query(
      `INSERT INTO highlight_render_jobs (id, highlight_job_id, moment_id, parse_id, user_id,
         source_provider, status, entitlement_reserved, quota_period_start, next_run_at)
       VALUES ($1, $2, $3, $4, $5, 'steam', 'queued', $6, date_trunc('month', NOW())::date,
         NOW() - $7::int * INTERVAL '1 second')`,
      [item.render, job, item.moment, parse, userId, state === "queued", 100 - index],
    );
    if (state === "completed") {
      await pool.query(
        `INSERT INTO highlight_videos (id, render_job_id, moment_id, user_id, source_provider, storage_id,
           file_size_bytes, sha256, duration_ms, width, height, video_codec, capture_adapter_version, created_at)
         VALUES ($1, $2, $3, $4, 'steam', $5, $6, $7, 9000, 1920, 1080, 'h264', 't',
           NOW() - $8::int * INTERVAL '1 hour')`,
        [item.video, item.render, item.moment, userId, randomUUID(), bytes, sha, 100 - index],
      );
      await pool.query(
        "UPDATE highlight_render_jobs SET status = 'completed', completed_at = NOW() WHERE id = $1", [item.render],
      );
      await pool.query(
        `INSERT INTO user_video_storage_usage (user_id, stored_video_bytes) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE
         SET stored_video_bytes = user_video_storage_usage.stored_video_bytes + $2`, [userId, bytes],
      );
    }
    made.push(item);
  }
  return made;
}

async function inside<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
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

const reserve = (userId: string, count = 1) => inside(async (client) =>
  reserveClips(client, userId, (await lockActiveSubscriptionPlan(client, userId))!, count));
const stored = async (userId: string) => Number((await pool.query(
  "SELECT stored_video_bytes FROM user_video_storage_usage WHERE user_id = $1", [userId],
)).rows[0].stored_video_bytes);
const left = async (userId: string) => (await pool.query<{ id: string }>(
  "SELECT id FROM highlight_videos WHERE user_id = $1 ORDER BY created_at", [userId],
)).rows.map((row) => row.id);

test("the next clip day comes when old days leave the window", () => {
  const free = { days: 2, clips: 1 };
  assert.equal(nextClipDay("2026-12-31", free, []), null);
  assert.equal(nextClipDay("2026-12-31", free, [{ day: "2026-12-31", clips: 1 }]), "2027-01-02");
  assert.equal(nextClipDay("2026-12-31", free, [{ day: "2026-12-30", clips: 1 }]), "2027-01-01");
  assert.equal(nextClipDay("2026-12-31", { days: 1, clips: 10 }, [{ day: "2026-12-31", clips: 10 }]), "2027-01-01");
});

test("with sales off everyone keeps five clips a month and 2 GB", { skip: off }, async () => {
  await sell(false);
  const userId = await person("free");
  const before = await getSubscriptionOverview(userId);
  assert.deepEqual(before.clips, { used: 0, limit: 5, window_days: null, next_day: null });
  assert.equal(before.usage.max_storage_bytes, 2_000_000_000);
  assert.equal(before.storage, null);
  assert.ok(before.plans.every((plan) => plan.plan_code !== "plus" && plan.window_days === null));
  assert.equal(await setUserPlan(userId, "plus"), "plan_not_found");
  for (let count = 0; count < 5; count += 1) assert.ok("day" in await reserve(userId));
  assert.deepEqual(await reserve(userId), { code: "monthly_highlight_limit_reached" });
  // A full storage deletes nothing.
  await clips(userId, 20, "completed");
  assert.equal(await trimStorage(async () => {}), 0);
  assert.equal(await inside(async (client) => makeRoom(
    client, userId, (await lockActiveSubscriptionPlan(client, userId))!, [megabyte])), null);
  assert.equal((await left(userId)).length, 20);
});

test("free gives a clip every two days, Plus ten a day, and failed ones go back", { skip: off }, async () => {
  await sell(true);
  const free = await person("free");
  const first = await reserve(free);
  assert.ok("day" in first);
  assert.deepEqual(await reserve(free), { code: "clip_two_day_limit_reached" });
  const overview = await getSubscriptionOverview(free);
  assert.equal(overview.clips.window_days, 2);
  assert.equal(overview.clips.next_day,
    new Date(Date.parse(first.day) + 2 * 86_400_000).toISOString().slice(0, 10));

  // Bonus clips come after the plan's own, and a failed one goes back to them.
  await pool.query("UPDATE user_monthly_usage SET bonus_highlights = 2 WHERE user_id = $1", [free]);
  const both = await reserve(free, 2);
  assert.ok("day" in both && both.bonus === 2);
  await inside((client) => settleClips(client, {
    user_id: free, quota_period_start: both.periodStart, quota_day: both.day, clip_cost: 2, bonus_clips: 2,
  }, 1));
  assert.ok("day" in await reserve(free));
  assert.deepEqual(await reserve(free), { code: "clip_two_day_limit_reached" });

  // The plan's own clip goes back to its day.
  await inside((client) => settleClips(client, {
    user_id: free, quota_period_start: first.periodStart, quota_day: first.day, clip_cost: 1, bonus_clips: 0,
  }));
  assert.deepEqual(await reserve(free, 2), { code: "monthly_highlight_limit_short" });
  assert.ok("day" in await reserve(free));

  // Yesterday's clip still counts, the one before it does not.
  await pool.query("UPDATE user_clip_days SET day = day - 1 WHERE user_id = $1", [free]);
  assert.ok("code" in await reserve(free));
  await pool.query("UPDATE user_clip_days SET day = day - 1 WHERE user_id = $1", [free]);
  assert.ok("day" in await reserve(free));

  const plus = await person("plus");
  assert.ok("day" in await reserve(plus, 2));
  // Two people asking at once never get more than the limit.
  const rest = await Promise.all(Array.from({ length: 10 }, () => reserve(plus)));
  assert.equal(rest.filter((item) => "day" in item).length, 8);
  assert.deepEqual(await reserve(plus), { code: "clip_day_limit_reached" });
});

test("deleting the account does not give a new clip", { skip: off }, async () => {
  await sell(true);
  const old = await person("free");
  const steam = { provider: "steam", provider_user_id: `plus-${randomUUID()}` };
  await reserve(old);
  await pool.query("UPDATE user_monthly_usage SET completed_highlights = 1, reserved_highlights = 0 WHERE user_id = $1", [old]);
  await inside((client) => keepDeletedUsage(client, old, [steam]));
  const back = await person("free");
  await restoreDeletedUsage(pool, back, steam.provider, steam.provider_user_id);
  assert.deepEqual(await reserve(back), { code: "clip_two_day_limit_reached" });
});

test("a full storage lets the oldest unmarked clip go", { skip: off }, async () => {
  await sell(true);
  const userId = await person("free");
  const made = await clips(userId, 5, "completed");
  const stranger = await person("free");
  assert.equal(await keepClip(stranger, made[0].video, true), false);
  assert.equal(await keepClip(userId, made[0].video, true), true);
  const { storage } = await getSubscriptionOverview(userId);
  assert.deepEqual(storage, { grace_until: null, next_video_id: made[1].video, full: true });

  const room = await inside(async (client) => makeRoom(
    client, userId, (await lockActiveSubscriptionPlan(client, userId))!, [150 * megabyte, 50 * megabyte]));
  assert.equal(room?.size, 150 * megabyte);
  assert.deepEqual(room?.removed.map((clip) => clip.id), [made[1].video, made[2].video]);
  assert.deepEqual(await left(userId), [made[0], made[3], made[4]].map((item) => item.video));
  assert.equal(await stored(userId), 300 * megabyte);

  // The second copy is left out before a marked clip would have to go.
  await keepClip(userId, made[3].video, true);
  await keepClip(userId, made[4].video, true);
  const smaller = await inside(async (client) => makeRoom(
    client, userId, (await lockActiveSubscriptionPlan(client, userId))!, [250 * megabyte, 150 * megabyte]));
  assert.deepEqual(smaller, { size: 150 * megabyte, removed: [] });

  // Everything is marked and nothing fits: the clip is not even started.
  await clips(userId, 2, "completed");
  await pool.query("UPDATE highlight_videos SET is_kept = TRUE WHERE user_id = $1", [userId]);
  assert.equal(await inside(async (client) => hasRoomForClips(
    client, userId, (await lockActiveSubscriptionPlan(client, userId))!, 1)), false);
  assert.equal(await inside(async (client) => makeRoom(
    client, userId, (await lockActiveSubscriptionPlan(client, userId))!, [megabyte])), null);
  assert.equal((await left(userId)).length, 5);
});

test("clips above the free storage stay for thirty days, with a word beforehand", { skip: off }, async () => {
  // Just turned on: people who were here keep everything for now.
  await sell(true, 1);
  const early = await person("free");
  await clips(early, 7, "completed");
  assert.equal(await trimStorage(async () => {}), 0);
  assert.ok((await getSubscriptionOverview(early)).storage?.grace_until);

  await sell(true);
  const userId = await person("free");
  assert.equal(await setUserPlan(userId, "plus"), null);
  const made = await clips(userId, 7, "completed");
  assert.equal((await getSubscriptionOverview(userId)).usage.max_storage_bytes, 15_000_000_000);
  await pool.query(
    `UPDATE user_subscriptions SET period_start = NOW() - INTERVAL '31 days', period_end = NOW() - INTERVAL '1 hour'
     WHERE user_id = $1 AND status = 'active'`, [userId]);
  assert.ok(await closeEndedPlans() >= 1);
  const after = await getSubscriptionOverview(userId);
  assert.equal(after.subscription?.plan_code, "free");
  assert.ok(after.storage?.grace_until);
  assert.equal(after.storage?.full, false);

  const telegramId = String(Date.now());
  await pool.query(
    `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
     VALUES ($1, 'telegram', $2, NOW())`, [userId, telegramId]);
  const sent: string[] = [];
  const warn = () => warnAboutStorage(async (_method, payload) => {
    if (payload.chat_id === telegramId) sent.push(String(payload.text));
  }, (error) => { throw error; }, null);
  await warn();
  await warn();
  assert.equal(sent.length, 1);
  assert.match(sent[0], /500 MB/);

  // The month is over: the oldest go until the rest fits.
  await keepClip(userId, made[0].video, true);
  await pool.query("UPDATE user_subscriptions SET storage_grace_until = NOW() - INTERVAL '1 hour' WHERE user_id = $1", [userId]);
  const files: string[] = [];
  await trimStorage(async (owner, clip) => { if (owner === userId) files.push(clip.id); });
  assert.deepEqual(files, [made[1].video, made[2].video]);
  assert.equal(await stored(userId), 500 * megabyte);
  await warn();
  assert.equal(sent.length, 2);
  assert.match(sent[1], /ACE, Ancient/);
});

test("whoever got fewer clips today is recorded first, and the queue says so", { skip: off }, async () => {
  await sell(true);
  const [busy, fresh] = [await person("plus"), await person("free")];
  await clips(busy, 1, "completed", megabyte);
  const waiting = await clips(busy, 2, "queued");
  const [only] = await clips(fresh, 1, "queued");
  await pool.query("UPDATE highlight_render_jobs SET next_run_at = NOW() WHERE id = $1", [only.render]);
  const ahead = async () => [
    (await listClipProgress(fresh)).get(only.moment)?.ahead,
    (await listClipProgress(busy)).get(waiting[0].moment)?.ahead,
    (await listClipProgress(busy)).get(waiting[1].moment)?.ahead,
  ];
  assert.deepEqual(await ahead(), [0, 1, 2]);
  await sell(false);
  assert.deepEqual(await ahead(), [2, 0, 1]);
  await sell(true);
  assert.equal((await claimNextRenderJob("plus-test", 60))?.id, only.render);
  assert.equal((await claimNextRenderJob("plus-test", 60))?.id, waiting[0].render);
});
