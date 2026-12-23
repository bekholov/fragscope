import assert from "node:assert/strict";
import { createHash, randomInt, randomUUID } from "node:crypto";
import test from "node:test";
import { unlinkProviderAccount } from "../src/auth/providerAccounts.js";
import { config } from "../src/config.js";
import { pool } from "../src/db/pool.js";
import {
  consumeTelegramLinkCode,
  createTelegramLinkCode,
} from "../src/highlights/telegramLinking.js";

function telegramUserId(): string {
  return `${Date.now()}${randomInt(100000, 999999)}`;
}

test("PostgreSQL Telegram linking expires, consumes, and uniquely owns link codes", async (context) => {
  if (
    process.env.RUN_DATABASE_TESTS !== "true" ||
    !config.TELEGRAM_BOT_TOKEN
  ) {
    context.skip("Requires RUN_DATABASE_TESTS=true and Telegram bot configuration");
    return;
  }

  const firstUserId = randomUUID();
  const secondUserId = randomUUID();
  const linkedTelegramId = telegramUserId();
  const expiredTelegramId = telegramUserId();
  const bruteForceTelegramId = telegramUserId();
  try {
    await pool.query(
      "INSERT INTO users (id) VALUES ($1), ($2)",
      [firstUserId, secondUserId],
    );

    const firstCode = await createTelegramLinkCode(firstUserId);
    assert.equal(
      await consumeTelegramLinkCode(
        linkedTelegramId,
        firstCode.code,
        "telegram-user",
      ),
      "linked",
    );
    assert.equal(
      await consumeTelegramLinkCode(
        linkedTelegramId,
        firstCode.code,
        "telegram-user",
      ),
      "invalid_code",
    );

    const duplicateCode = await createTelegramLinkCode(secondUserId);
    assert.equal(
      await consumeTelegramLinkCode(
        linkedTelegramId,
        duplicateCode.code,
        "another-user",
      ),
      "telegram_account_already_linked",
    );
    assert.equal(
      await consumeTelegramLinkCode(
        linkedTelegramId,
        duplicateCode.code,
        "another-user",
      ),
      "invalid_code",
    );

    const expiredCode = await createTelegramLinkCode(secondUserId);
    const codeHash = createHash("sha256")
      .update(expiredCode.code, "utf8")
      .digest("hex");
    await pool.query(
      `UPDATE telegram_link_codes
       SET created_at = NOW() - INTERVAL '1 hour',
           expires_at = NOW() - INTERVAL '1 second'
       WHERE code_hash = $1`,
      [codeHash],
    );
    assert.equal(
      await consumeTelegramLinkCode(
        expiredTelegramId,
        expiredCode.code,
        "expired-user",
      ),
      "invalid_code",
    );

    for (let attempt = 0; attempt < 4; attempt += 1) {
      assert.equal(
        await consumeTelegramLinkCode(
          bruteForceTelegramId,
          "B".repeat(43),
          null,
        ),
        "invalid_code",
      );
    }
    assert.equal(
      await consumeTelegramLinkCode(
        bruteForceTelegramId,
        "B".repeat(43),
        null,
      ),
      "rate_limited",
    );

    const accounts = await pool.query(
      `SELECT user_id, provider_user_id, display_name, verified_at
       FROM provider_accounts
       WHERE provider = 'telegram' AND provider_user_id = $1`,
      [linkedTelegramId],
    );
    assert.equal(accounts.rowCount, 1);
    assert.equal(accounts.rows[0].user_id, firstUserId);
    assert.equal(accounts.rows[0].display_name, "telegram-user");
    assert.ok(accounts.rows[0].verified_at);
    const expiredRecord = await pool.query(
      "SELECT consumed_at FROM telegram_link_codes WHERE code_hash = $1",
      [codeHash],
    );
    assert.equal(expiredRecord.rowCount, 1);
    assert.equal(expiredRecord.rows[0].consumed_at, null);
  } finally {
    await pool.query(
      "DELETE FROM telegram_link_attempts WHERE telegram_user_id = ANY($1::varchar[])",
      [[linkedTelegramId, expiredTelegramId, bruteForceTelegramId]],
    );
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[firstUserId, secondUserId]]);
  }
});

test("PostgreSQL Telegram unlink preserves FRAGSCOPE and FACEIT accounts and disables delivery", async (context) => {
  if (
    process.env.RUN_DATABASE_TESTS !== "true" ||
    !config.TELEGRAM_BOT_TOKEN
  ) {
    context.skip("Requires RUN_DATABASE_TESTS=true and Telegram bot configuration");
    return;
  }

  const userId = randomUUID();
  const telegramId = telegramUserId();
  const faceitId = `telegram-unlink-faceit-${randomUUID()}`;
  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    await pool.query(
      `INSERT INTO provider_accounts
         (user_id, provider, provider_user_id, display_name, verified_at)
       VALUES
         ($1, 'telegram', $2, 'Telegram User', NOW()),
         ($1, 'faceit', $3, 'FACEIT User', NOW())`,
      [userId, telegramId, faceitId],
    );
    await pool.query(
      `INSERT INTO telegram_notification_preferences (user_id, clips_enabled)
       VALUES ($1, TRUE)`,
      [userId],
    );
    const oldCode = await createTelegramLinkCode(userId);

    assert.deepEqual(await unlinkProviderAccount(userId, "telegram"), { ok: true });

    assert.equal(
      (await pool.query("SELECT id FROM users WHERE id = $1", [userId])).rowCount,
      1,
    );
    const accounts = await pool.query(
      "SELECT provider FROM provider_accounts WHERE user_id = $1",
      [userId],
    );
    assert.deepEqual(accounts.rows.map((row) => row.provider), ["faceit"]);
    assert.equal(
      (await pool.query(
        "SELECT clips_enabled FROM telegram_notification_preferences WHERE user_id = $1",
        [userId],
      )).rows[0].clips_enabled,
      false,
    );
    assert.equal(
      await consumeTelegramLinkCode(telegramId, oldCode.code, "Telegram User"),
      "invalid_code",
    );

    const newCode = await createTelegramLinkCode(userId);
    assert.equal(
      await consumeTelegramLinkCode(telegramId, newCode.code, "Telegram User"),
      "linked",
    );
    assert.equal(
      (await pool.query(
        `SELECT provider_user_id FROM provider_accounts
         WHERE user_id = $1 AND provider = 'telegram'`,
        [userId],
      )).rows[0].provider_user_id,
      telegramId,
    );
    assert.equal(
      (await pool.query(
        "SELECT clips_enabled FROM telegram_notification_preferences WHERE user_id = $1",
        [userId],
      )).rows[0].clips_enabled,
      false,
    );
  } finally {
    await pool.query(
      "DELETE FROM telegram_link_attempts WHERE telegram_user_id = $1",
      [telegramId],
    );
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.end();
  }
});
