import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { pool } from "../src/db/pool.js";
import { TelegramBotApiError } from "../src/highlights/telegramApi.js";
import { editionAt, loadWeeklyPaper, sendWeeklyPapers } from "../src/statistics/weeklyPaper.js";

test("the paper reaches a person once", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const unique = String(Date.now()).slice(-9);
  const [me, mate, enemy] = ["1", "2", "3"].map((digit) => `7656119${unique}${digit}`);
  const chat = `9${unique}`;
  const [userId, job, demo, parse] = Array.from({ length: 4 }, () => randomUUID());
  const code = `paper-${unique}`;
  const sunday = editionAt(new Date()).end;
  const now = new Date(sunday.getTime() + 60_000);
  const edition = editionAt(now);
  const calls: Array<{ method: string; payload: Record<string, unknown> }> = [];
  let failure: Error | null = null;
  const errors: unknown[] = [];
  const call = async (method: string, payload: Record<string, unknown>) => {
    if (payload.chat_id !== chat) return;
    if (failure) throw failure;
    calls.push({ method, payload });
  };
  const again = () => pool.query("UPDATE weekly_papers SET next_attempt_at = NOW() WHERE user_id = $1", [userId]);
  const papers = () => sendWeeklyPapers(call, (error) => errors.push(error), now);
  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'steam', $2, NOW()), ($1, 'telegram', $3, NOW())`,
      [userId, me, chat],
    );
    await pool.query("INSERT INTO telegram_bot_users (telegram_user_id, language) VALUES ($1, 'uz')", [chat]);
    const match = await pool.query<{ id: string }>(
      "INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id", [code],
    );
    await pool.query(
      `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
       VALUES ($1, $2, $3, 'steam', $4, 'completed', 'rendering', 100)`,
      [job, userId, match.rows[0].id, code],
    );
    await pool.query(
      `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
         storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
       VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
      [demo, userId, match.rows[0].id, code, randomUUID(), "a".repeat(64)],
    );
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count,
         parsed_at, saves_known)
       VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 20, 10, $6, TRUE)`,
      [parse, job, demo, userId, "a".repeat(64), new Date(sunday.getTime() - 60_000)],
    );
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name, team_number,
         kills, deaths, damage, rounds_won, assists, kast_rounds)
       VALUES ($1, $2, 'Me', 2, 20, 10, 1800, 13, 4, 15), ($1, $3, 'Aziz', 2, 1, 2, 100, 13, 1, 1),
              ($1, $4, 'Enemy', 3, 0, 2, 0, 7, 0, 0)`,
      [parse, me, mate, enemy],
    );
    await pool.query(
      `INSERT INTO faceit_demo_saves (parse_id, event_index, saver_steam_id, saved_steam_id,
         round_number, health_left, reaction_ms)
       SELECT $1, event, $2, $3, event + 1, 10 + event, 400 FROM generate_series(0, 4) event`,
      [parse, me, mate],
    );

    await pool.query(
      `INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick)
       VALUES ($1, 1, 0, 900)`,
      [parse],
    );
    await pool.query(
      `INSERT INTO faceit_demo_kill_events (parse_id, event_index, round_number, tick, timestamp_ms,
         killer_steam_id, victim_steam_id, killer_team, victim_team, weapon, is_headshot)
       SELECT $1, event, 1, event, 0, $2, $3, 'CT', 'TERRORIST',
              (ARRAY['weapon_ak47', 'ak47', 'knife_karambit'])[event + 1], FALSE
       FROM generate_series(0, 2) event`,
      [parse, me, enemy],
    );

    const loaded = await loadWeeklyPaper(userId, edition);
    assert.ok(loaded?.paper.rating);
    assert.deepEqual({ ...loaded.paper, rating: null }, {
      name: "Me", from: edition.from, to: edition.to, matches: 1, won: 1, lost: 0, kills: 20, deaths: 10,
      rating: null, maps: [{ map: "de_ancient", won: 1, lost: 0 }], best: null, saved: 5, closest: 10,
      weapons: [{ weapon: "ak47", kills: 2 }, { weapon: "knife", kills: 1 }],
    });
    // A week without a match has no paper.
    assert.equal(await loadWeeklyPaper(userId, editionAt(new Date(sunday.getTime() - 60_000))), null);

    // Turned off, nothing comes; a network failure is tried again, and then it comes once.
    await pool.query("UPDATE telegram_bot_users SET paper_enabled = FALSE WHERE telegram_user_id = $1", [chat]);
    await papers();
    assert.equal(calls.length, 0);
    await pool.query("UPDATE telegram_bot_users SET paper_enabled = TRUE WHERE telegram_user_id = $1", [chat]);
    failure = new Error("telegram_network_error");
    await papers();
    assert.equal(errors.length, 1);
    failure = null;
    await papers();
    assert.equal(calls.length, 0, "it waits before another try");
    await again();
    await papers();
    await again();
    await papers();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "sendPhoto");
    assert.match(String(calls[0].payload.caption), /\?invite=[a-z2-9]{8}$/);

    // Someone who blocked the bot is not asked again.
    await pool.query("DELETE FROM weekly_papers WHERE user_id = $1", [userId]);
    failure = new TelegramBotApiError(403, 403, "Forbidden: bot was blocked by the user", "");
    await papers();
    failure = null;
    await again();
    await papers();
    assert.equal(calls.length, 1);
  } finally {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.query("DELETE FROM matches WHERE provider_match_id = $1", [code]);
    await pool.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [chat]);
    await pool.end();
  }
});
