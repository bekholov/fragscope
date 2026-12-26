import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

test("questions to the admin are counted, found again and forgotten", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const { pool } = await import("../src/db/pool.js");
  const { forgetOldSupport, supportStore } = await import("../src/highlights/supportStore.js");
  const { telegramBotStore } = await import("../src/highlights/telegramBotStore.js");
  const { adminStore } = await import("../src/highlights/telegramAdmin.js");
  const person = `9${Date.now()}`;
  const chatId = `-100${Date.now()}`;
  const userId = randomUUID();
  const waiting = async () => (await adminStore.overview()).supportWaiting;
  const groupBefore = await supportStore.group();
  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    await supportStore.setGroup(chatId);
    assert.equal(await supportStore.group(), chatId);

    assert.equal((await telegramBotStore.user(person, "ru")).asking, false);
    await supportStore.listen(person, 60);
    assert.equal((await telegramBotStore.user(person, "ru")).asking, true);
    await supportStore.listen(person, 0);
    assert.equal((await telegramBotStore.user(person, "ru")).asking, false);

    const before = await waiting();
    await supportStore.save({ chatId, groupMessageIds: [11, 12], telegramUserId: person, userMessageId: 5 });
    assert.equal(await supportStore.sentLastHour(person), 1);
    assert.equal(await waiting(), before + 1);
    assert.deepEqual(await supportStore.thread(chatId, 12), {
      telegramUserId: person, userMessageId: 5, language: "ru",
    });
    assert.equal(await supportStore.thread("-1", 12), null);
    await supportStore.setAnswered(person);
    assert.equal(await waiting(), before);
    // A call for help puts the question back among those that wait.
    await supportStore.save({ chatId, groupMessageIds: [13], telegramUserId: person, userMessageId: 5 });
    assert.equal(await waiting(), before + 1);
    await supportStore.setAnswered(person);

    await pool.query(
      "UPDATE support_messages SET created_at = NOW() - INTERVAL '91 days' WHERE telegram_user_id = $1",
      [person],
    );
    await forgetOldSupport();
    assert.equal(await supportStore.thread(chatId, 12), null);

    const facts = await supportStore.facts(userId);
    assert.equal(facts.clip, null);
    assert.equal(facts.syncError, null);
    assert.equal(facts.lastMatchAt, null);
  } finally {
    await pool.query("DELETE FROM support_messages WHERE telegram_user_id = $1", [person]);
    await pool.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [person]);
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    if (groupBefore) await supportStore.setGroup(groupBefore);
    else await pool.query("DELETE FROM support_group");
    await pool.end();
  }
});
