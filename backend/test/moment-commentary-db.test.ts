import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { config } from "../src/config.js";
import { pool } from "../src/db/pool.js";
import {
  getMomentCommentary,
  type CommentaryFacts,
} from "../src/highlights/momentCaster.js";
import { adminPanelStore } from "../src/admin/adminPanelStore.js";
import { adminStore } from "../src/highlights/telegramAdmin.js";
import { telegramBotStore } from "../src/highlights/telegramBotStore.js";
import { loadDeliveryDetails } from "../src/highlights/telegramDeliveryWorker.js";

after(() => pool.end());

test("PostgreSQL commentary is cached, limited and private; the bot sees the same clip", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const [userId, strangerId, jobId, acquisitionId, parseId, momentId, renderId, videoId] =
    Array.from({ length: 8 }, () => randomUUID());
  const steamId = `7656119${randomInt(1e9, 9e9)}`;
  const enemyId = `7656119${randomInt(1e9, 9e9)}`;
  const telegramId = `${Date.now()}`;
  const matchId = `CSGO-${randomUUID()}`;
  const hash = "a".repeat(64);
  const planId = randomUUID();

  try {
    await pool.query("INSERT INTO users (id) VALUES ($1), ($2)", [userId, strangerId]);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, display_name, verified_at)
       VALUES ($1, 'steam', $2, 'Ali', NOW()), ($1, 'telegram', $3, 'ali', NOW())`,
      [userId, steamId, telegramId],
    );
    const match = await pool.query<{ id: string }>(
      `INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id`,
      [matchId],
    );
    await pool.query(
      `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
       VALUES ($1, $2, $3, 'steam', $4, 'queued', 'rendering', 0)`,
      [jobId, userId, match.rows[0].id, matchId],
    );
    await pool.query(
      `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
         storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
       VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
      [acquisitionId, userId, match.rows[0].id, matchId, randomUUID(), hash],
    );
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count)
       VALUES ($1, $2, $3, $4, $5, 1024, 'test', '1', 'de_inferno', 64, 1, 3)`,
      [parseId, jobId, acquisitionId, userId, hash],
    );
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name)
       VALUES ($1, $2, 'Secret name'), ($1, $3, 'Enemy name')`,
      [parseId, steamId, enemyId],
    );
    await pool.query(
      "INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick) VALUES ($1, 1, 0, 2000)",
      [parseId],
    );
    await pool.query(
      `INSERT INTO faceit_demo_kill_events (parse_id, event_index, round_number, tick, timestamp_ms,
         killer_steam_id, victim_steam_id, killer_team, victim_team, weapon, is_headshot)
       VALUES ($1, 0, 1, 100, 1000, $2, $3, 'CT', 'TERRORIST', 'hegrenade', FALSE),
              ($1, 1, 1, 500, 7000, $2, $3, 'CT', 'TERRORIST', 'negev', TRUE),
              ($1, 2, 1, 900, 9000, $2, $3, 'CT', 'TERRORIST', 'awp', TRUE)`,
      [parseId, steamId, enemyId],
    );
    await pool.query(
      `INSERT INTO faceit_demo_moments (id, parse_id, round_number, moment_key, moment_type,
         player_steam_id, weapon, kill_count, headshot_count, tick, timestamp_ms)
       VALUES ($1, $2, 1, 'k', 'double_kill', $3, 'negev', 2, 1, 500, 7000)`,
      [momentId, parseId, steamId],
    );

    let calls = 0;
    let facts: CommentaryFacts | undefined;
    const write = async (input: CommentaryFacts) => {
      calls += 1;
      facts = input;
      return { title: "Negev", commentary: "Two down.", tip: "Burst.", model: "test" };
    };

    await assert.rejects(
      getMomentCommentary(strangerId, momentId, "uz", write),
      { code: "moment_not_found" },
    );
    const first = await getMomentCommentary(userId, momentId, "uz", write);
    assert.deepEqual(await getMomentCommentary(userId, momentId, "uz", write), first);
    assert.equal(calls, 1);
    assert.deepEqual(facts, {
      momentType: "double_kill",
      map: "Inferno",
      round: 1,
      side: "CT",
      kills: [
        { weapon: "hegrenade", headshot: false, secondsAfterFirst: 0 },
        { weapon: "negev", headshot: true, secondsAfterFirst: 6 },
      ],
    });

    await pool.query(
      "UPDATE ai_commentary_usage SET calls = $2 WHERE user_id = $1",
      [userId, config.AI_COMMENTARY_USER_DAILY_LIMIT - 1],
    );
    const failing = async () => { throw new Error("model down"); };
    await assert.rejects(getMomentCommentary(userId, momentId, "ru", failing), /model down/);
    await assert.rejects(
      getMomentCommentary(userId, momentId, "ru", write),
      { code: "commentary_limit_reached" },
    );
    assert.equal(calls, 1);

    await pool.query(
      `INSERT INTO subscription_plans (id, plan_code, display_name, monthly_highlight_limit,
         max_storage_bytes, max_concurrent_renders) VALUES ($1, $2, 'Bot test', 5, 1048576, 1)`,
      [planId, `bot-${planId.slice(0, 8)}`],
    );
    await pool.query(
      `INSERT INTO user_subscriptions (user_id, plan_id, status, period_start)
       VALUES ($1, $2, 'active', NOW())`,
      [userId, planId],
    );
    const month = await pool.query<{ period_start: string }>(
      `INSERT INTO user_monthly_usage (user_id, period_start, reserved_highlights)
       VALUES ($1, date_trunc('month', NOW())::date, 1) RETURNING period_start::text`,
      [userId],
    );
    await pool.query(
      `INSERT INTO highlight_render_jobs (id, highlight_job_id, moment_id, parse_id, user_id,
         status, entitlement_reserved, quota_period_start)
       VALUES ($1, $2, $3, $4, $5, 'queued', TRUE, $6)`,
      [renderId, jobId, momentId, parseId, userId, month.rows[0].period_start],
    );
    // A waiting clip shows its progress; other people cannot see or make it.
    assert.deepEqual(await telegramBotStore.moments(userId, 5, 0), [{
      momentId,
      momentType: "double_kill",
      mapName: "de_inferno",
      roundNumber: 1,
      killCount: 2,
      headshotCount: 1,
      renderStatus: "queued",
      renderProgress: 0,
    }]);
    assert.deepEqual(await telegramBotStore.moments(userId, 5, 5), []);
    assert.equal(await telegramBotStore.moment(strangerId, momentId), null);
    assert.equal(await telegramBotStore.createClip(strangerId, momentId), "moment_not_found");
    await pool.query("UPDATE faceit_demo_acquisitions SET expires_at = NOW() WHERE id = $1", [acquisitionId]);
    assert.equal((await telegramBotStore.moments(userId, 5, 0)).length, 1);
    await pool.query("UPDATE highlight_render_jobs SET status = 'failed', error_code = 'test_failure' WHERE id = $1", [renderId]);
    assert.deepEqual(await telegramBotStore.moments(userId, 5, 0), []);
    assert.ok((await adminStore.overview()).errorsToday >= 1);
    assert.ok((await adminStore.errors()).some((item) =>
      item.stage === "Klip yozish" && item.code === "test_failure"));
    const failed = (await adminPanelStore.failedClips()).find((item) => item.id === renderId);
    assert.equal(failed?.userName, "Ali");
    assert.equal(failed?.errorCode, "test_failure");
    const days = await adminPanelStore.days();
    assert.equal(days.length, 14);
    assert.ok((days.at(-1)?.users ?? 0) >= 2 && (days.at(-1)?.matches ?? 0) >= 1);
    // Names, both ids and wildcards typed as plain letters.
    for (const search of [steamId, telegramId]) {
      assert.deepEqual((await adminPanelStore.users(search, 5, 0)).map((item) => item.id), [userId]);
    }
    assert.ok((await adminPanelStore.users("aLi", 100, 0)).some((item) => item.id === userId));
    assert.ok(!(await adminPanelStore.users("%", 100, 0)).some((item) => item.id === userId));
    const person = await adminPanelStore.user(userId);
    assert.equal(person?.steamId, steamId);
    assert.equal(person?.clipLimit, 5);
    assert.equal(person?.failedClips.length, 1);
    assert.equal(await adminPanelStore.user(randomUUID()), null);
    assert.equal(await adminPanelStore.retryClip(randomUUID()), "render_job_not_found");
    await pool.query(
      `INSERT INTO highlight_videos (id, render_job_id, moment_id, user_id, source_provider,
         storage_id, file_size_bytes, sha256, duration_ms, width, height, video_codec,
         capture_adapter_version)
       VALUES ($1, $2, $3, $4, 'steam', $5, 1000, $6, 15000, 1280, 720, 'h264', 'test')`,
      [videoId, renderId, momentId, userId, randomUUID(), hash],
    );

    const fresh = { language: "uz", languageChosen: false, newsEnabled: true };
    assert.deepEqual(await telegramBotStore.user(telegramId, "uz"), fresh);
    assert.deepEqual(await telegramBotStore.user(telegramId, "en"), fresh);
    assert.ok((await adminStore.recipients("uz")).includes(telegramId));
    assert.ok((await adminStore.audience()).uz >= 1);
    await telegramBotStore.setBlocked(telegramId, true);
    assert.ok(!(await adminStore.recipients("all")).includes(telegramId));
    await telegramBotStore.user(telegramId, "uz");
    await telegramBotStore.setNews(telegramId, false);
    assert.ok(!(await adminStore.recipients("all")).includes(telegramId));
    const account = await telegramBotStore.account(telegramId);
    assert.deepEqual(account, {
      userId,
      steamName: "Ali",
      steamLinked: true,
      matchCodesSaved: false,
      notificationsEnabled: false,
      clipsUsed: 1,
      clipLimit: 5,
      matches: 1,
      moments: 1,
    });
    assert.equal((await telegramBotStore.clips(userId, 5, 0))[0]?.videoId, videoId);
    assert.equal(await telegramBotStore.clip(strangerId, videoId), null);
    assert.equal(await telegramBotStore.queueClip(strangerId, videoId), false);
    assert.equal(await telegramBotStore.queueClip(userId, videoId), true);
    assert.equal(await telegramBotStore.queueClip(userId, videoId), false);

    const delivery = await pool.query<{ id: string }>(
      "SELECT id FROM telegram_video_deliveries WHERE user_id = $1",
      [userId],
    );
    const job = { id: delivery.rows[0].id, user_id: userId, chat_id: telegramId };
    const details = await loadDeliveryDetails(job);
    assert.equal(
      details.caption,
      "<b>Negev</b>\n🔵 Double kill\nInferno, 1-raund. 2 kill, 1 headshot",
    );
    assert.equal(details.width, 1280);
    await telegramBotStore.setLanguage(telegramId, "ru");
    assert.match((await loadDeliveryDetails(job)).caption ?? "", /Дабл-килл/);
    assert.equal((await telegramBotStore.user(telegramId, "uz")).languageChosen, true);
    assert.equal(await telegramBotStore.unlink(userId), true);
    assert.equal(await telegramBotStore.account(telegramId), null);
  } finally {
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[userId, strangerId]]);
    await pool.query("DELETE FROM matches WHERE provider_match_id = $1", [matchId]);
    await pool.query("DELETE FROM subscription_plans WHERE id = $1", [planId]);
    await pool.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [telegramId]);
  }
});
