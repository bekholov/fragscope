import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { linkProviderAccount } from "../src/db/identity.js";
import { pool } from "../src/db/pool.js";
import { unlinkProviderAccount } from "../src/auth/providerAccounts.js";

type TestAccount = { provider: string; providerUserId: string };

function makeMockDatabase(options: {
  userIds: string[];
  accounts: Map<string, TestAccount[]>;
  steamCaches: Set<string>;
  telegramPreferences?: Map<string, boolean>;
  queuedTelegramDeliveryUserIds?: Set<string>;
}) {
  const statements: Array<{ sql: string; values: unknown[] }> = [];
  const database = {
    async connect() {
      return {
        async query(sql: string, values: unknown[] = []) {
          statements.push({ sql, values });
          const normalized = sql.replace(/\s+/g, " ").trim();
          if (normalized === "BEGIN" || normalized === "COMMIT" || normalized === "ROLLBACK") {
            return { rows: [], rowCount: 0 };
          }
          if (normalized.startsWith("SELECT id FROM users")) {
            const userId = String(values[0]);
            return {
              rows: options.userIds.includes(userId) ? [{ id: userId }] : [],
              rowCount: options.userIds.includes(userId) ? 1 : 0,
            };
          }
          if (normalized.startsWith("SELECT provider_user_id FROM provider_accounts")) {
            const [userId, provider] = values.map(String);
            const account = options.accounts.get(userId)?.find(
              (item) => item.provider === provider,
            );
            return {
              rows: account ? [{ provider_user_id: account.providerUserId }] : [],
              rowCount: account ? 1 : 0,
            };
          }
          if (normalized.startsWith("SELECT COUNT(*)::int AS count")) {
            const count = options.accounts.get(String(values[0]))?.length ?? 0;
            return { rows: [{ count }], rowCount: 1 };
          }
          if (normalized.startsWith("DELETE FROM provider_accounts")) {
            const [userId, provider] = values.map(String);
            const accounts = options.accounts.get(userId) ?? [];
            const index = accounts.findIndex((item) => item.provider === provider);
            if (index < 0) return { rows: [], rowCount: 0 };
            const [account] = accounts.splice(index, 1);
            return {
              rows: [{ provider_user_id: account.providerUserId }],
              rowCount: 1,
            };
          }
          if (
            normalized.startsWith("DELETE FROM steam_cs2_statistics") ||
            normalized.startsWith("DELETE FROM steam_profiles") ||
            normalized.startsWith("DELETE FROM provider_sync_state")
          ) {
            options.steamCaches.delete(String(values[0]));
            return { rows: [], rowCount: 1 };
          }
          if (normalized.startsWith("UPDATE telegram_link_codes")) {
            return { rows: [], rowCount: 1 };
          }
          if (normalized.startsWith("INSERT INTO telegram_notification_preferences")) {
            options.telegramPreferences?.set(String(values[0]), Boolean(values[1]));
            return { rows: [], rowCount: 1 };
          }
          if (normalized.startsWith("UPDATE telegram_video_deliveries")) {
            options.queuedTelegramDeliveryUserIds?.delete(String(values[0]));
            return { rows: [], rowCount: 1 };
          }
          throw new Error(`Unexpected SQL in test: ${normalized}`);
        },
        release() {},
      };
    },
  };
  return {
    database,
    statements,
    accounts: options.accounts,
    steamCaches: options.steamCaches,
    userIds: options.userIds,
  };
}

test("unlink scopes deletion to the current user and rejects another user's Steam account", async () => {
  const ownerId = randomUUID();
  const otherId = randomUUID();
  const steamId = "76561198000000000";
  const fixture = makeMockDatabase({
    userIds: [ownerId, otherId],
    accounts: new Map([
      [ownerId, [{ provider: "steam", providerUserId: steamId }, { provider: "faceit", providerUserId: "faceit-1" }]],
      [otherId, [{ provider: "telegram", providerUserId: "telegram-1" }]],
    ]),
    steamCaches: new Set([steamId]),
  });

  const result = await unlinkProviderAccount(otherId, "steam", fixture.database);
  assert.deepEqual(result, {
    ok: false,
    statusCode: 404,
    code: "provider_not_linked",
  });
  assert.equal(fixture.statements.some(({ sql }) =>
    sql.includes("DELETE FROM provider_accounts")
  ), false);
  assert.deepEqual(fixture.accounts.get(ownerId), [
    { provider: "steam", providerUserId: steamId },
    { provider: "faceit", providerUserId: "faceit-1" },
  ]);
});

test("unlink keeps the FRAGSCOPE user and FACEIT identity while clearing only Steam caches", async () => {
  const userId = randomUUID();
  const steamId = "76561198000000000";
  const fixture = makeMockDatabase({
    userIds: [userId],
    accounts: new Map([
      [userId, [{ provider: "steam", providerUserId: steamId }, { provider: "faceit", providerUserId: "faceit-1" }]],
    ]),
    steamCaches: new Set([steamId]),
  });

  assert.deepEqual(await unlinkProviderAccount(userId, "steam", fixture.database), {
    ok: true,
  });
  assert.deepEqual(fixture.accounts.get(userId), [
    { provider: "faceit", providerUserId: "faceit-1" },
  ]);
  assert.equal(fixture.steamCaches.has(steamId), false);
  assert.equal(fixture.statements.some(({ sql, values }) =>
    sql.includes("DELETE FROM provider_accounts") &&
    values[0] === userId &&
    values[1] === "steam"
  ), true);
  assert.equal(fixture.statements.some(({ sql }) => sql.includes("DELETE FROM users")), false);
  assert.equal(fixture.statements.some(({ sql }) => sql.includes("DELETE FROM matches")), false);
  assert.equal(fixture.statements.some(({ sql, values }) =>
    sql.includes("DELETE FROM steam_cs2_statistics") && values[0] === steamId
  ), true);
  assert.equal(fixture.statements.some(({ sql, values }) =>
    sql.includes("DELETE FROM steam_profiles") && values[0] === steamId
  ), true);
  assert.equal(fixture.statements.some(({ sql, values }) =>
    sql.includes("DELETE FROM provider_sync_state") &&
    values[0] === userId
  ), true);
  assert.equal(fixture.statements.at(-1)?.sql, "COMMIT");
});

test("unlink refuses to remove the final sign-in identity", async () => {
  const userId = randomUUID();
  const fixture = makeMockDatabase({
    userIds: [userId],
    accounts: new Map([
      [userId, [{ provider: "steam", providerUserId: "76561198000000000" }]],
    ]),
    steamCaches: new Set(["76561198000000000"]),
  });

  assert.deepEqual(
    await unlinkProviderAccount(userId, "steam", fixture.database),
    {
      ok: false,
      statusCode: 409,
      code: "cannot_unlink_final_auth_provider",
    },
  );
  assert.equal(fixture.accounts.get(userId)?.length, 1);
  assert.equal(fixture.statements.at(-1)?.sql, "ROLLBACK");
});

test("Telegram unlink preserves FACEIT and the FRAGSCOPE user and disables queued delivery", async () => {
  const userId = randomUUID();
  const telegramPreferences = new Map([[userId, true]]);
  const queuedTelegramDeliveryUserIds = new Set([userId]);
  const fixture = makeMockDatabase({
    userIds: [userId],
    accounts: new Map([
      [userId, [
        { provider: "telegram", providerUserId: "123456789" },
        { provider: "faceit", providerUserId: "faceit-1" },
      ]],
    ]),
    steamCaches: new Set(),
    telegramPreferences,
    queuedTelegramDeliveryUserIds,
  });

  assert.deepEqual(await unlinkProviderAccount(userId, "telegram", fixture.database), {
    ok: true,
  });
  assert.deepEqual(fixture.accounts.get(userId), [
    { provider: "faceit", providerUserId: "faceit-1" },
  ]);
  assert.equal(fixture.userIds.includes(userId), true);
  assert.equal(telegramPreferences.get(userId), false);
  assert.equal(queuedTelegramDeliveryUserIds.has(userId), false);
  assert.equal(fixture.statements.some(({ sql, values }) =>
    sql.includes("UPDATE telegram_link_codes") && values[0] === userId
  ), true);
});

test("PostgreSQL Steam unlink preserves the account and FACEIT identity and permits relinking", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const userId = randomUUID();
  const steamId = `7656119${String(Date.now()).slice(-10)}`;
  const faceitId = `test-faceit-${randomUUID()}`;
  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    await pool.query(
      `INSERT INTO provider_accounts
         (user_id, provider, provider_user_id, display_name, verified_at)
       VALUES
         ($1, 'steam', $2, 'Steam User', NOW()),
         ($1, 'faceit', $3, 'FACEIT User', NOW())`,
      [userId, steamId, faceitId],
    );
    await pool.query(
      `INSERT INTO steam_profiles (steam_id, persona_name)
       VALUES ($1, 'Steam User')`,
      [steamId],
    );
    await pool.query(
      `INSERT INTO steam_cs2_statistics (steam_id, statistics)
       VALUES ($1, '{}'::jsonb)`,
      [steamId],
    );

    assert.deepEqual(await unlinkProviderAccount(userId, "steam"), { ok: true });
    const user = await pool.query("SELECT id FROM users WHERE id = $1", [userId]);
    assert.equal(user.rowCount, 1);
    const accounts = await pool.query(
      "SELECT provider FROM provider_accounts WHERE user_id = $1 ORDER BY provider",
      [userId],
    );
    assert.deepEqual(accounts.rows.map((row) => row.provider), ["faceit"]);
    assert.equal((await pool.query(
      "SELECT steam_id FROM steam_profiles WHERE steam_id = $1",
      [steamId],
    )).rowCount, 0);
    assert.equal((await pool.query(
      "SELECT steam_id FROM steam_cs2_statistics WHERE steam_id = $1",
      [steamId],
    )).rowCount, 0);
    assert.equal((await pool.query(
      "SELECT user_id FROM provider_sync_state WHERE user_id = $1 AND provider = 'steam'",
      [userId],
    )).rowCount, 0);
    assert.deepEqual(
      await linkProviderAccount(userId, "steam", steamId, "Steam User", null),
      { ok: true },
    );
  } finally {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.query("DELETE FROM steam_profiles WHERE steam_id = $1", [steamId]);
    await pool.query("DELETE FROM steam_cs2_statistics WHERE steam_id = $1", [steamId]);
    await pool.end();
  }
});
