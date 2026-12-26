import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { deleteAccount } from "../src/auth/accountDeletion.js";
import { findOrCreateProviderUser, linkProviderAccount } from "../src/db/identity.js";
import { pool } from "../src/db/pool.js";
import { getSubscriptionOverview } from "../src/highlights/subscriptions.js";

const skip = process.env.RUN_DATABASE_TESTS === "true"
  ? false
  : "Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage";

test("a deleted account leaves nothing behind except this month's clip count", { skip }, async () => {
  const unique = String(Date.now());
  const shared = `shared-${unique}`;
  const own = `own-${unique}`;
  const people = await Promise.all(["1", "2"].map(async (digit) => {
    const steamId = `765${unique}${digit}`;
    const telegramId = `${unique}${digit}`;
    const userId = await findOrCreateProviderUser("steam", steamId, "Ali", null);
    assert.deepEqual(await linkProviderAccount(userId, "telegram", telegramId, "Ali", null), { ok: true });
    return { userId, steamId, telegramId };
  }));
  const [leaving, staying] = people;
  const count = async (sql: string, ...values: unknown[]) =>
    Number((await pool.query(`SELECT COUNT(*) AS n FROM ${sql}`, values)).rows[0].n);
  const created: string[] = people.map(({ userId }) => userId);
  try {
    for (const code of [shared, own]) {
      const matchId = (await pool.query<{ id: string }>(
        "INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id", [code],
      )).rows[0].id;
      for (const { userId, steamId } of code === shared ? people : [leaving]) {
        const job = randomUUID(), demo = randomUUID(), parse = randomUUID();
        const moment = randomUUID(), render = randomUUID(), sha = "c".repeat(64);
        await pool.query(
          "INSERT INTO match_players (match_id, provider, provider_player_id) VALUES ($1, 'steam', $2)",
          [matchId, steamId],
        );
        await pool.query(
          `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
           VALUES ($1, $2, $3, 'steam', $4, 'completed', 'rendering', 100)`,
          [job, userId, matchId, code],
        );
        await pool.query(
          `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
             storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
           VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
          [demo, userId, matchId, code, randomUUID(), sha],
        );
        await pool.query(
          `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
             file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, parsed_at)
           VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 20, 3, NOW())`,
          [parse, job, demo, userId, sha],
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
          [moment, parse, steamId],
        );
        // A clip that is being recorded at this very moment.
        await pool.query(
          `INSERT INTO highlight_render_jobs (id, highlight_job_id, moment_id, parse_id, user_id,
             source_provider, status, entitlement_reserved, quota_period_start, locked_by)
           VALUES ($1, $2, $3, $4, $5, 'steam', 'processing', TRUE, date_trunc('month', NOW())::date, 'w')`,
          [render, job, moment, parse, userId],
        );
      }
    }
    for (const { userId, steamId, telegramId } of people) {
      await pool.query(
        `INSERT INTO user_monthly_usage (user_id, period_start, completed_highlights)
         VALUES ($1, date_trunc('month', NOW())::date, 4)`, [userId],
      );
      await pool.query("INSERT INTO steam_profiles (steam_id, persona_name) VALUES ($1, 'Ali')", [steamId]);
      await pool.query("INSERT INTO telegram_bot_users (telegram_user_id, language) VALUES ($1, 'uz')", [telegramId]);
      await pool.query("INSERT INTO demo_uploads (user_id, byte_size, part_count) VALUES ($1, 10, 3)", [userId]);
      await pool.query(
        `INSERT INTO support_messages (chat_id, group_message_id, telegram_user_id, user_message_id)
         VALUES (-5, $2, $1, 1)`, [telegramId, Number(telegramId.slice(-9))],
      );
      await pool.query(
        `INSERT INTO sessions (user_id, refresh_token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '1 day')`,
        [userId, randomUUID()],
      );
    }

    const removed: string[] = [];
    const parts = {
      write: async () => {}, read: async () => Buffer.alloc(0),
      remove: async (_id: string, partCount: number) => { removed.push(`parts ${partCount}`); },
    };
    // Nothing is lost while the storage does not answer.
    await assert.rejects(deleteAccount(leaving.userId, {
      deleteAll: async () => { throw new Error("r2_unreachable"); },
    }, parts));
    assert.equal(await count("users WHERE id = $1", leaving.userId), 1);

    const videos = { deleteAll: async (userId: string) => { removed.push(userId); } };
    assert.equal(await deleteAccount(leaving.userId, videos, parts), true);
    assert.deepEqual(removed, [leaving.userId, "parts 3", leaving.userId]);
    assert.equal(await deleteAccount(leaving.userId, videos, parts), false);

    // No table still names the person, whatever tables are added later.
    const columns = await pool.query<{ t: string; c: string }>(
      `SELECT col.table_name AS t, col.column_name AS c
       FROM information_schema.columns col
       JOIN information_schema.tables tab USING (table_schema, table_name)
       WHERE table_schema = 'public' AND tab.table_type = 'BASE TABLE'
         AND col.data_type IN ('uuid', 'character varying', 'text', 'jsonb')`,
    );
    for (const { t, c } of columns.rows) {
      const found = await count(
        `"${t}" WHERE "${c}"::text = ANY($1::text[])`,
        [leaving.userId, leaving.steamId, leaving.telegramId, own],
      );
      assert.equal(found, 0, `${t}.${c} still names the deleted person`);
    }

    // The other player keeps the shared match and everything of their own.
    assert.equal(await count("matches WHERE provider_match_id = $1", shared), 1);
    assert.equal(await count("highlight_render_jobs WHERE user_id = $1", staying.userId), 1);
    assert.equal(await count("match_players WHERE provider_player_id = $1", staying.steamId), 1);
    assert.equal(await count("telegram_bot_users WHERE telegram_user_id = $1", staying.telegramId), 1);

    // Coming back does not give new clips, by either account, and never doubles them.
    const back = await findOrCreateProviderUser("steam", leaving.steamId, "Ali", null);
    created.push(back);
    const used = async (id: string) => (await getSubscriptionOverview(id)).usage.completed_highlights;
    assert.equal(await used(back), 4);
    await linkProviderAccount(back, "telegram", leaving.telegramId, "Ali", null);
    assert.equal(await used(back), 4);
    const stranger = await findOrCreateProviderUser("steam", `7659${unique}`, "Vali", null);
    created.push(stranger);
    assert.equal(await used(stranger), 0);

    // Last month's count is forgotten.
    await pool.query("UPDATE deleted_account_usage SET period_start = period_start - INTERVAL '1 month'");
    created.push(await findOrCreateProviderUser("steam", `7658${unique}`, null, null));
    assert.equal(await count("deleted_account_usage"), 0);
  } finally {
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [created]);
    await pool.query("DELETE FROM matches WHERE provider_match_id = ANY($1)", [[shared, own]]);
    await pool.query("DELETE FROM steam_profiles WHERE steam_id = $1", [staying.steamId]);
    await pool.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [staying.telegramId]);
    await pool.query("DELETE FROM support_messages WHERE telegram_user_id = $1", [staying.telegramId]);
    await pool.query("DELETE FROM deleted_account_usage");
    await pool.end();
  }
});
