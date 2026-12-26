import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { pool } from "../src/db/pool.js";
import { listClipProgress } from "../src/highlights/clipProgress.js";
import { TelegramBotApiError } from "../src/highlights/telegramApi.js";
import { telegramBotStore } from "../src/highlights/telegramBotStore.js";
import { updateProgressMessages } from "../src/highlights/telegramProgress.js";

test("a bot message follows its clip from the queue to the end", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const unique = String(Date.now());
  const people = ["1", "2"].map((digit) => ({
    userId: randomUUID(), telegramId: `${unique}${digit}`, code: `progress-${unique}${digit}`,
    momentId: randomUUID(), renderId: randomUUID(),
  }));
  const [first, second] = people;
  const calls: Array<{ method: string; payload: Record<string, unknown> }> = [];
  let fail: Error | null = null;
  const update = () => updateProgressMessages({
    call: async (method, payload) => {
      calls.push({ method, payload });
      if (fail) throw fail;
      return true;
    },
    onError: () => {},
    siteUrl: null,
    inTurn: (run) => run(),
  });
  const set = (id: string, change: string) =>
    pool.query(`UPDATE highlight_render_jobs SET ${change} WHERE id = $1`, [id]);
  try {
    for (const [index, person] of people.entries()) {
      const job = randomUUID(), demo = randomUUID(), parse = randomUUID(), sha = "b".repeat(64);
      const steamId = `765${person.telegramId}`;
      await pool.query("INSERT INTO users (id) VALUES ($1)", [person.userId]);
      await pool.query(
        `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
         VALUES ($1, 'steam', $2, NOW()), ($1, 'telegram', $3, NOW())`,
        [person.userId, steamId, person.telegramId],
      );
      const match = await pool.query<{ id: string }>(
        "INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id",
        [person.code],
      );
      await pool.query(
        `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
         VALUES ($1, $2, $3, 'steam', $4, 'completed', 'rendering', 100)`,
        [job, person.userId, match.rows[0].id, person.code],
      );
      await pool.query(
        `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
           storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
         VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
        [demo, person.userId, match.rows[0].id, person.code, randomUUID(), sha],
      );
      await pool.query(
        `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
           file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, parsed_at)
         VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 20, 3, NOW())`,
        [parse, job, demo, person.userId, sha],
      );
      await pool.query(
        "INSERT INTO faceit_demo_players (parse_id, steam_id, player_name) VALUES ($1, $2, 'P')",
        [parse, steamId],
      );
      await pool.query(
        "INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick) VALUES ($1, 9, 0, 2000)",
        [parse],
      );
      await pool.query(
        `INSERT INTO faceit_demo_moments (id, parse_id, round_number, moment_key, moment_type,
           player_steam_id, weapon, kill_count, headshot_count, tick, timestamp_ms, clip_start_tick, clip_end_tick)
         VALUES ($1, $2, 9, 'k', 'ace', $3, 'ak47', 5, 1, 500, 7000, 100, 900)`,
        [person.momentId, parse, steamId],
      );
      await pool.query(
        `INSERT INTO highlight_render_jobs (id, highlight_job_id, moment_id, parse_id, user_id,
           source_provider, status, entitlement_reserved, quota_period_start, next_run_at)
         VALUES ($1, $2, $3, $4, $5, 'steam', 'queued', TRUE, date_trunc('month', NOW())::date,
           NOW() - $6::int * INTERVAL '1 second')`,
        [person.renderId, job, person.momentId, parse, person.userId, 60 - index],
      );
    }
    assert.equal((await listClipProgress(first.userId)).get(first.momentId)?.ahead, 0);
    assert.equal((await listClipProgress(second.userId)).get(second.momentId)?.ahead, 1);
    assert.equal((await listClipProgress(first.userId, second.momentId)).size, 0);

    const moment = await telegramBotStore.moment(second.userId, second.momentId);
    assert.equal(moment?.progress?.step, "queue");
    const watched = {
      telegramUserId: second.telegramId, messageId: 7, isPhoto: true,
      userId: second.userId, momentId: second.momentId, shownText: "",
    };
    await telegramBotStore.watchProgress(watched);
    await update();
    assert.match(String(calls.at(-1)?.payload.caption), /Oldingizda 1 ta klip bor/);
    assert.equal(calls.at(-1)?.method, "editMessageCaption");
    await update();
    assert.equal(calls.length, 1, "an unchanged message is not edited again");

    await set(first.renderId, "status = 'cancelled', entitlement_reserved = FALSE");
    await set(second.renderId, "status = 'processing', started_at = NOW() - INTERVAL '10 minutes'");
    fail = new Error("network");
    await update();
    fail = null;
    await update();
    assert.equal(calls.length, 3, "a failed edit is tried again");
    assert.match(String(calls.at(-1)?.payload.caption), /uzoqroq davom etyapti/);

    await set(second.renderId, "status = 'failed', error_code = 'csdm_failed'");
    await update();
    assert.match(String(calls.at(-1)?.payload.caption), /Klip chiqmadi/);
    await update();
    assert.equal(calls.length, 4, "a finished message is left alone");

    // A message the person deleted is forgotten.
    await set(second.renderId, "status = 'queued'");
    await telegramBotStore.watchProgress(watched);
    fail = new TelegramBotApiError(400, 400, "Bad Request: message to edit not found", "");
    await update();
    await update();
    assert.equal(calls.length, 5);
  } finally {
    for (const { userId, code } of people) {
      await pool.query("DELETE FROM matches WHERE provider_match_id = $1", [code]);
      await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    }
    await pool.end();
  }
});
