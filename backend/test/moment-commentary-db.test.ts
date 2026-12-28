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
import { giveWelcomeClip, queueWelcomeClip } from "../src/highlights/welcomeClip.js";
import {
  claimFailedClip,
  claimNextTelegramDelivery,
  loadDeliveryDetails,
  sendFailedClipNotice,
} from "../src/highlights/telegramDeliveryWorker.js";
import {
  claimMatchReport,
  queueMatchReport,
  sendMatchReport,
} from "../src/highlights/matchReport.js";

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

    // The best moment is a gift, once, after every step of signing up.
    const adapter = [config.CS2_CAPTURE_ADAPTER, config.CS2_CAPTURE_ADAPTER_VERSION] as const;
    config.CS2_CAPTURE_ADAPTER = "test.mjs";
    config.CS2_CAPTURE_ADAPTER_VERSION = "test";
    try {
      await pool.query(
        "INSERT INTO match_players (match_id, provider, provider_player_id) VALUES ($1, 'steam', $2)",
        [match.rows[0].id, steamId],
      );
      await pool.query(
        "UPDATE faceit_demo_moments SET clip_start_tick = 100, clip_end_tick = 900 WHERE id = $1",
        [momentId],
      );
      const rival = await pool.query<{ id: string }>(
        `INSERT INTO faceit_demo_moments (parse_id, round_number, moment_key, moment_type,
           player_steam_id, kill_count, headshot_count, tick, timestamp_ms, clip_start_tick, clip_end_tick)
         VALUES ($1, 1, 'rival', 'ace', $2, 5, 5, 500, 7000, 100, 900) RETURNING id`,
        [parseId, enemyId],
      );
      await pool.query(
        `INSERT INTO faceit_demo_moment_scores (moment_id, parse_id, user_id, scoring_version, score, factors, weights)
         VALUES ($1, $3, $4, 'test', 40, '{}', '{}'), ($2, $3, $4, 'test', 99, '{}', '{}')`,
        [momentId, rival.rows[0].id, parseId, userId],
      );
      assert.equal(await queueWelcomeClip(jobId), "pick");
      await pool.query(
        "INSERT INTO telegram_notification_preferences (user_id, clips_enabled) VALUES ($1, TRUE)",
        [userId],
      );
      assert.equal(await queueWelcomeClip(jobId), "pick");
      await pool.query(
        `INSERT INTO steam_match_credentials (provider_account_id, ciphertext, iv, auth_tag, encryption_version)
         SELECT id, '\\x00', decode(repeat('00', 12), 'hex'), decode(repeat('00', 16), 'hex'), 1
         FROM provider_accounts WHERE user_id = $1 AND provider = 'steam'`,
        [userId],
      );
      assert.equal(await queueWelcomeClip(jobId), "recording");
      assert.equal(await queueWelcomeClip(jobId), "recording");
      const automatic = await pool.query(
        "SELECT moment_id, is_automatic, status FROM highlight_render_jobs WHERE user_id = $1",
        [userId],
      );
      assert.deepEqual(automatic.rows, [{ moment_id: momentId, is_automatic: true, status: "queued" }]);

      const extra = await pool.query(
        "SELECT bonus_highlights, reserved_highlights FROM user_monthly_usage WHERE user_id = $1",
        [userId],
      );
      assert.deepEqual(extra.rows, [{ bonus_highlights: 1, reserved_highlights: 1 }]);

      // Every match is reported once; an unreachable Telegram gets it later.
      await pool.query(
        `UPDATE faceit_demo_players SET kills = 2, deaths = 0, damage = 150, rounds_won = 1
         WHERE parse_id = $1 AND steam_id = $2`,
        [parseId, steamId],
      );
      await pool.query(
        "UPDATE faceit_demo_players SET kills = 5, deaths = 1, damage = 100 WHERE parse_id = $1 AND steam_id = $2",
        [parseId, enemyId],
      );
      assert.equal(await claimMatchReport(), null);
      await queueMatchReport(jobId, "recording");
      await queueMatchReport(jobId, "none");
      const report = await claimMatchReport();
      assert.equal(report?.chatId, telegramId);
      assert.equal(report?.clipState, "recording");
      assert.deepEqual(report?.match, {
        mapName: "de_inferno", rounds: 1, roundsWon: 1, kast: null, rating: null, kills: 2, deaths: 0,
        headshots: 2, damage: 150, place: 2, players: 2, killsByRound: [3],
        best: { momentType: "triple_kill", roundNumber: 1, killCount: 3 },
      });
      assert.equal(await claimMatchReport(), null);
      assert.equal(await sendMatchReport(report!, "t", async () => { throw new Error("offline"); }), false);
      await pool.query("UPDATE telegram_match_reports SET next_attempt_at = NOW() WHERE highlight_job_id = $1", [jobId]);
      const again = await claimMatchReport();
      let form: FormData | undefined;
      assert.equal(await sendMatchReport(again!, "t", async (_url, init) => {
        form = init?.body as FormData;
        return Response.json({ ok: true, result: {} });
      }), true);
      assert.match(String(form?.get("caption")), /Inferno, 1:0[^]*Triple kill, 1-raund[^]*yozilyapti/);
      assert.ok((form?.get("photo") as File).size > 10_000);
      await pool.query("UPDATE telegram_match_reports SET next_attempt_at = NOW() WHERE highlight_job_id = $1", [jobId]);
      assert.equal(await claimMatchReport(), null);

      await pool.query("DELETE FROM highlight_render_jobs WHERE user_id = $1", [userId]);
      await pool.query("UPDATE user_monthly_usage SET reserved_highlights = 5 WHERE user_id = $1", [userId]);
      // The gift is not given twice, whether or not its clip still exists.
      assert.equal(await queueWelcomeClip(jobId), "pick");
      assert.equal(await giveWelcomeClip(userId), false);
      await pool.query("UPDATE user_monthly_usage SET reserved_highlights = 6 WHERE user_id = $1", [userId]);
      assert.equal(await queueWelcomeClip(jobId), "limit");
      await pool.query("UPDATE faceit_demo_moments SET player_steam_id = $2 WHERE id = $1", [momentId, enemyId]);
      assert.equal(await queueWelcomeClip(jobId), "none");
      await pool.query("UPDATE faceit_demo_moments SET player_steam_id = $2 WHERE id = $1", [momentId, steamId]);
    } finally {
      [config.CS2_CAPTURE_ADAPTER, config.CS2_CAPTURE_ADAPTER_VERSION] = adapter;
    }
    await pool.query("DELETE FROM highlight_render_jobs WHERE user_id = $1", [userId]);
    await pool.query("DELETE FROM user_monthly_usage WHERE user_id = $1", [userId]);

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
      momentType: "triple_kill",
      mapName: "de_inferno",
      roundNumber: 1,
      killCount: 3,
      headshotCount: 2,
      renderStatus: "queued",
      progress: null,
      renderError: null,
      hasVoices: false,
    }]);
    assert.deepEqual(await telegramBotStore.moments(userId, 5, 5), []);
    assert.equal(await telegramBotStore.moment(strangerId, momentId), null);
    assert.equal(await telegramBotStore.createClip(strangerId, momentId), "moment_not_found");
    await pool.query("UPDATE faceit_demo_acquisitions SET expires_at = NOW() WHERE id = $1", [acquisitionId]);
    assert.equal((await telegramBotStore.moments(userId, 5, 0)).length, 1);
    await pool.query("UPDATE highlight_render_jobs SET status = 'failed', error_code = 'test_failure' WHERE id = $1", [renderId]);
    assert.deepEqual(await telegramBotStore.moments(userId, 5, 0), []);
    // The person hears about the failure once; an unreachable Telegram waits.
    const claimNotice = async () => {
      for (;;) {
        const notice = await claimFailedClip();
        if (!notice || notice.render_id === renderId) return notice;
      }
    };
    assert.equal(await claimNotice(), null);
    await pool.query("UPDATE highlight_render_jobs SET entitlement_reserved = FALSE WHERE id = $1", [renderId]);
    const notice = await claimNotice();
    assert.equal(notice?.chat_id, telegramId);
    assert.equal(notice?.errorCode, "test_failure");
    assert.equal(await claimNotice(), null);
    assert.equal(await sendFailedClipNotice(notice!, "t", async () => { throw new Error("offline"); }), false);
    const again = await claimNotice();
    let noticeBody = "";
    assert.equal(await sendFailedClipNotice(again!, "t", async (_url, init) => {
      const form = init?.body as FormData;
      noticeBody = `${String(form.get("caption"))}${String(form.get("reply_markup"))}`;
      return Response.json({ ok: true, result: {} });
    }), true);
    assert.match(noticeBody, /Klip chiqmadi/);
    assert.ok(noticeBody.includes(`make:${momentId}`));
    assert.equal(await claimNotice(), null);
    await pool.query("UPDATE highlight_render_jobs SET entitlement_reserved = TRUE WHERE id = $1", [renderId]);
    assert.ok((await adminStore.overview()).errorsToday >= 1);
    assert.ok((await adminStore.errors()).some((item) =>
      item.stage === "Klip yozish" && item.code === "test_failure"));
    const failed = (await adminPanelStore.problems(null)).find((item) => item.id === renderId);
    assert.equal(failed?.userName, "Ali");
    assert.equal(failed?.code, "test_failure");
    const days = await adminPanelStore.days();
    assert.equal(days.length, 14);
    assert.ok((days.at(-1)?.users ?? 0) >= 2 && (days.at(-1)?.matches ?? 0) >= 1);
    // Names, both ids and wildcards typed as plain letters.
    for (const search of [steamId, telegramId]) {
      assert.deepEqual((await adminPanelStore.users(search, "all", 5, 0)).map((item) => item.id), [userId]);
    }
    assert.ok((await adminPanelStore.users("aLi", "all", 100, 0)).some((item) => item.id === userId));
    assert.ok(!(await adminPanelStore.users("%", "all", 100, 0)).some((item) => item.id === userId));
    assert.deepEqual(await adminPanelStore.countUsers(steamId), { all: 1, played: 1, waiting: 0, blocked: 0 });
    assert.equal((await adminPanelStore.users(steamId, "played", 5, 0)).length, 1);
    assert.equal((await adminPanelStore.users(steamId, "waiting", 5, 0)).length, 0);
    const person = await adminPanelStore.user(userId);
    assert.equal(person?.steamId, steamId);
    assert.equal(person?.clipLimit, 5);
    assert.equal(person?.problems.length, 1);
    assert.equal(await adminPanelStore.user(randomUUID()), null);
    assert.equal(await adminPanelStore.retry("clip", randomUUID()), "problem_not_found");
    await pool.query(
      `INSERT INTO highlight_videos (id, render_job_id, moment_id, user_id, source_provider,
         storage_id, file_size_bytes, sha256, duration_ms, width, height, video_codec,
         capture_adapter_version)
       VALUES ($1, $2, $3, $4, 'steam', $5, 1000, $6, 15000, 1280, 720, 'h264', 'test')`,
      [videoId, renderId, momentId, userId, randomUUID(), hash],
    );

    const fresh = { language: "uz", languageChosen: false, newsEnabled: true, paperEnabled: true, asking: false };
    assert.deepEqual(await telegramBotStore.user(telegramId, "uz"), fresh);
    assert.deepEqual(await telegramBotStore.user(telegramId, "en"), fresh);
    assert.ok((await adminStore.recipients("uz", null)).includes(telegramId));
    assert.ok((await adminStore.audience()).uz >= 1);
    assert.ok(!(await adminStore.recipients("uz", telegramId)).includes(telegramId));
    const broadcast = await adminStore.createBroadcast({
      adminId: telegramId, messageId: 7, audience: "uz",
    });
    const reached = { ...broadcast, lastUserId: telegramId, sent: 1 };
    await adminStore.saveBroadcast(reached, false);
    assert.deepEqual(await adminStore.unfinishedBroadcast(), reached);
    await adminStore.saveBroadcast(reached, true);
    assert.equal(await adminStore.unfinishedBroadcast(), null);
    await telegramBotStore.setBlocked(telegramId, true);
    assert.ok(!(await adminStore.recipients("all", null)).includes(telegramId));
    await telegramBotStore.user(telegramId, "uz");
    await telegramBotStore.setNews(telegramId, false);
    assert.ok(!(await adminStore.recipients("all", null)).includes(telegramId));
    const account = await telegramBotStore.account(telegramId);
    assert.deepEqual(account, {
      userId,
      steamName: "Ali",
      steamLinked: true,
      matchCodesSaved: true,
      notificationsEnabled: true,
      clipsUsed: 1,
      clipLimit: 5,
      clipDays: null,
      nextClipDay: null,
      storage: null,
      matches: 1,
      moments: 1,
    });
    assert.equal((await telegramBotStore.clips(userId, 5, 0))[0]?.videoId, videoId);
    assert.equal(await telegramBotStore.clip(strangerId, videoId), null);
    assert.equal(await telegramBotStore.queueClip(strangerId, videoId, false), false);
    assert.equal(await telegramBotStore.queueClip(userId, videoId, false), true);
    assert.equal(await telegramBotStore.queueClip(userId, videoId, false), false);

    const delivery = await pool.query<{ id: string }>(
      "SELECT id FROM telegram_video_deliveries WHERE user_id = $1",
      [userId],
    );
    const job = { id: delivery.rows[0].id, user_id: userId, chat_id: telegramId };
    const details = await loadDeliveryDetails(job);
    assert.equal(
      details.caption,
      "<b>Negev</b>\n🟣 Triple kill\nInferno, 1-raund. 3 kill, 2 headshot",
    );
    assert.equal(details.width, 1280);
    await pool.query("UPDATE highlight_render_jobs SET is_automatic = TRUE WHERE id = $1", [renderId]);
    assert.match((await loadDeliveryDetails(job)).caption ?? "", /^🎁/);
    await pool.query("UPDATE telegram_video_deliveries SET status = 'sent' WHERE user_id = $1", [userId]);
    assert.equal(await telegramBotStore.queueClip(userId, videoId, true), false);
    const verticalId = randomUUID();
    await pool.query(
      `UPDATE highlight_videos SET vertical_storage_id = $2, vertical_file_size_bytes = 700,
         vertical_sha256 = $3 WHERE id = $1`,
      [videoId, verticalId, hash],
    );
    assert.equal((await telegramBotStore.clip(userId, videoId))?.hasVertical, true);
    assert.equal(await telegramBotStore.queueClip(userId, videoId, true), true);
    const vertical = await loadDeliveryDetails(job);
    assert.deepEqual([vertical.width, vertical.height], [720, 1280]);
    assert.doesNotMatch(vertical.caption ?? "", /^🎁/);
    await pool.query("UPDATE highlight_render_jobs SET status = 'completed' WHERE id = $1", [renderId]);
    const claimed = await claimNextTelegramDelivery("test", 60);
    assert.equal(claimed?.storage_id, verticalId);
    assert.equal(Number(claimed?.file_size_bytes), 700);
    await telegramBotStore.setLanguage(telegramId, "ru");
    assert.match((await loadDeliveryDetails(job)).caption ?? "", /Трипл-килл/);
    assert.equal((await telegramBotStore.user(telegramId, "uz")).languageChosen, true);
    assert.equal(await telegramBotStore.unlink(userId), true);
    assert.equal(await telegramBotStore.account(telegramId), null);
  } finally {
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[userId, strangerId]]);
    await pool.query("DELETE FROM matches WHERE provider_match_id = $1", [matchId]);
    await pool.query("DELETE FROM subscription_plans WHERE id = $1", [planId]);
    await pool.query("DELETE FROM telegram_broadcasts WHERE admin_id = $1", [telegramId]);
    await pool.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [telegramId]);
  }
});
