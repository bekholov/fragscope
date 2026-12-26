import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { findOrCreateProviderUser } from "../src/db/identity.js";
import { pool } from "../src/db/pool.js";
import { getInvite, recordInvite, rewardInvites, tellInviters } from "../src/statistics/invites.js";

test("a friend who plays brings the inviter clips once", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const unique = String(Date.now()).slice(-9);
  const steam = (digit: number) => `7656118${unique}${digit}`;
  const users: string[] = [];
  const codes: string[] = [];
  const signUp = async (digit: number) => {
    const id = await findOrCreateProviderUser("steam", steam(digit), `Friend ${digit}`, null);
    users.push(id);
    return id;
  };
  const bonus = async (userId: string) => (await pool.query<{ n: number }>(
    "SELECT COALESCE(SUM(bonus_highlights), 0)::int AS n FROM user_monthly_usage WHERE user_id = $1",
    [userId],
  )).rows[0].n;
  const saveCodes = (userId: string) => pool.query(
    `INSERT INTO steam_match_credentials (provider_account_id, ciphertext, iv, auth_tag)
     SELECT id, 'x', decode(repeat('00', 12), 'hex'), decode(repeat('00', 16), 'hex') FROM provider_accounts WHERE user_id = $1 AND provider = 'steam'`,
    [userId],
  );
  const play = async (userId: string, digit: number) => {
    const [job, demo, parse] = [randomUUID(), randomUUID(), randomUUID()];
    const code = `invite-${unique}-${randomUUID().slice(0, 8)}`;
    codes.push(code);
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
      [demo, userId, match.rows[0].id, code, randomUUID(), "d".repeat(64)],
    );
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, parsed_at)
       VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 2, 0, NOW())`,
      [parse, job, demo, userId, "d".repeat(64)],
    );
    await pool.query(
      "INSERT INTO faceit_demo_players (parse_id, steam_id, player_name) VALUES ($1, $2, 'P')",
      [parse, steam(digit)],
    );
  };

  try {
    const inviter = await signUp(0);
    const { url } = await getInvite(inviter);
    assert.equal((await getInvite(inviter)).url, url, "the link stays the same");
    const code = new URL(url).searchParams.get("invite")!;

    await recordInvite(inviter, code);
    const old = await signUp(8);
    await pool.query("UPDATE users SET created_at = NOW() - INTERVAL '1 day' WHERE id = $1", [old]);
    await recordInvite(old, code);
    await recordInvite(old, "nothing!");
    assert.equal((await getInvite(inviter)).joined, 0, "neither yourself nor an old account");

    const friend = await signUp(1);
    await recordInvite(friend, code);
    await play(friend, 1);
    await rewardInvites();
    assert.equal(await bonus(inviter), 0, "match codes are still missing");
    await saveCodes(friend);
    await Promise.all([rewardInvites(), rewardInvites()]);
    assert.equal(await bonus(inviter), 2);
    const { joined, rewarded } = await getInvite(inviter);
    assert.deepEqual([joined, rewarded], [1, 1]);

    // Nobody is told until they connect Telegram, then only once.
    const told: string[] = [];
    const call = async (_method: string, payload: Record<string, unknown>) => {
      if (payload.chat_id === `9${unique}`) told.push(String(payload.text));
    };
    await tellInviters(call, () => {});
    assert.equal(told.length, 0);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'telegram', $2, NOW())`,
      [inviter, `9${unique}`],
    );
    await tellInviters(call, () => {});
    await tellInviters(call, () => {});
    assert.equal(told.length, 1);
    assert.match(told[0], /Friend 1.*2 ta klip/);

    // Deleting the account and coming back does not count again.
    await pool.query("DELETE FROM users WHERE id = $1", [friend]);
    const again = await signUp(1);
    await recordInvite(again, code);
    await saveCodes(again);
    await play(again, 1);
    await rewardInvites();
    assert.equal(await bonus(inviter), 2);

    // Past five friends the rest wait for the next month.
    for (const digit of [2, 3, 4, 5, 6, 7]) {
      const next = await signUp(digit);
      await recordInvite(next, code);
      await saveCodes(next);
      await play(next, digit);
    }
    await rewardInvites();
    assert.equal(await bonus(inviter), 10);
    assert.equal(
      (await pool.query(
        "SELECT 1 FROM user_invites WHERE inviter_user_id = $1 AND rewarded_at IS NULL", [inviter],
      )).rowCount,
      2,
    );
  } finally {
    await pool.query("DELETE FROM matches WHERE provider_match_id = ANY($1)", [codes]);
    await pool.query("DELETE FROM users WHERE id = ANY($1)", [users]);
    await pool.query("DELETE FROM invite_rewards WHERE given_at > NOW() - INTERVAL '1 minute'");
    await pool.end();
  }
});
