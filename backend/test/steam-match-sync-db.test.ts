import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import {
  getSteamMatchCredentialsForUser,
  getSteamMatchCredentialsStatus,
  storeSteamMatchCredentials,
} from "../src/auth/steamMatchCredentials.js";
import { config } from "../src/config.js";
import { pool } from "../src/db/pool.js";
import { claimNextDemoAcquisition } from "../src/highlights/acquisitionWorker.js";
import { RenderError } from "../src/highlights/renderWorker.js";
import {
  processSteamDemoAcquisition,
  type SteamDemoFetcher,
} from "../src/highlights/steamDemoDownload.js";
import { syncNextSteamAccount } from "../src/highlights/steamMatchSync.js";
import { LocalPrivateDemoStorage } from "../src/highlights/storage.js";
import {
  SteamMatchHistoryError,
  type SteamMatchCursor,
} from "../src/providers/steamMatchHistory.js";

after(() => pool.end());

const shareCode = () =>
  `CSGO${randomBytes(13).toString("hex").slice(0, 25).replace(/.{5}/g, "-$&")}`;

test("PostgreSQL Steam matches are discovered, downloaded and retried", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  config.STEAM_MATCH_HISTORY_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const root = await mkdtemp(join(tmpdir(), "fragscope-steam-sync-"));
  const storage = new LocalPrivateDemoStorage(join(root, "demos"));
  const steamId = `7656119${Math.floor(1e9 + Math.random() * 8e9)}`;
  const userId = randomUUID();
  const [first, second, third] = [shareCode(), shareCode(), shareCode()];
  const store = (matchToken: string) =>
    storeSteamMatchCredentials(userId, { authenticationCode: "AAAA-BBBBB-CCCC", matchToken });
  const sync = (fetchNextCode: (cursor: SteamMatchCursor) => Promise<string | null>) =>
    syncNextSteamAccount({ workerId: "sync-test", intervalSeconds: 900, fetchNextCode });
  const queued = async () => (await pool.query(
    `SELECT provider_match_id FROM faceit_demo_acquisitions
     WHERE user_id = $1 ORDER BY provider_match_id`,
    [userId],
  )).rows.map((row) => row.provider_match_id);
  const makeDue = () => pool.query(
    "UPDATE faceit_demo_acquisitions SET next_run_at = NOW() WHERE user_id = $1",
    [userId],
  );
  const runDownload = async (fetchDemo: SteamDemoFetcher) => {
    const job = await claimNextDemoAcquisition("download-test", 60, 1, "steam");
    assert.ok(job);
    await processSteamDemoAcquisition(job, {
      workerId: "download-test",
      storage,
      maxBytes: 1024,
      leaseSeconds: 60,
      retryBaseSeconds: 1,
      retentionDays: 1,
      signal: new AbortController().signal,
      fetchDemo,
    });
    return (await pool.query(
      `SELECT status, attempts, error_code, next_run_at > NOW() + INTERVAL '4 minutes' AS delayed
       FROM faceit_demo_acquisitions WHERE id = $1`,
      [job.id],
    )).rows[0];
  };

  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'steam', $2, NOW())`,
      [userId, steamId],
    );
    await store(first);

    // Codes that Steam rejects must not queue any download.
    await sync(async () => { throw new SteamMatchHistoryError("steam_match_code_rejected"); });
    assert.deepEqual(await queued(), []);
    const failed = await getSteamMatchCredentialsStatus(userId);
    assert.equal(failed.syncErrorCode, "steam_match_code_rejected");
    assert.equal(failed.lastSyncedAt, null);
    assert.equal(await sync(async () => null), false);

    // New codes are checked at once, and the entered match is queued with later ones.
    await store(first);
    const requests: SteamMatchCursor[] = [];
    await sync(async (cursor) => {
      requests.push(cursor);
      return cursor.knownCode === first ? second : null;
    });
    assert.deepEqual(requests.map((cursor) => cursor.knownCode), [first, second]);
    assert.equal(requests[0].steamId, steamId);
    assert.deepEqual(await queued(), [first, second].sort());
    assert.equal((await getSteamMatchCredentialsForUser(userId)).matchToken, second);
    const synced = await getSteamMatchCredentialsStatus(userId);
    assert.equal(synced.syncErrorCode, null);
    assert.ok(synced.lastSyncedAt);
    assert.equal(await sync(async () => null), false);

    // Codes replaced during a check win over that check.
    await store(second);
    await sync(async () => {
      await store(first);
      return third;
    });
    assert.equal((await getSteamMatchCredentialsForUser(userId)).matchToken, first);
    assert.deepEqual(await queued(), [first, second].sort());

    // The FACEIT worker must not take Steam jobs.
    assert.equal(await claimNextDemoAcquisition("faceit-test", 60, 1), null);
    await pool.query(
      "DELETE FROM faceit_demo_acquisitions WHERE user_id = $1 AND provider_match_id = $2",
      [userId, second],
    );

    const waiting = await runDownload(async () => {
      throw new RenderError("demo_game_already_running", true);
    });
    assert.deepEqual(waiting, {
      status: "queued", attempts: 0, error_code: "demo_game_already_running", delayed: true,
    });

    await makeDue();
    const notReady = await runDownload(async () => {
      throw new RenderError("demo_link_expired", true);
    });
    assert.equal(notReady.status, "queued");

    await makeDue();
    const downloaded = await runDownload(async (code, outputPath) => {
      assert.equal(code, first);
      await writeFile(outputPath, "PBDEMS2\0demo");
    });
    assert.equal(downloaded.status, "downloaded");
    assert.equal((await readdir(join(root, "demos", userId))).length, 1);

    // An old match without a demo is given up, and so is an unlinked account.
    const requeue = () => pool.query(
      `UPDATE faceit_demo_acquisitions
       SET status = 'queued', next_run_at = NOW(), created_at = NOW() - INTERVAL '2 hours'
       WHERE user_id = $1`,
      [userId],
    );
    await requeue();
    const expired = await runDownload(async () => {
      throw new RenderError("demo_link_expired", true);
    });
    assert.equal(expired.status, "unavailable");
    await requeue();
    await pool.query(
      "UPDATE provider_accounts SET verified_at = NULL WHERE user_id = $1",
      [userId],
    );
    const unlinked = await runDownload(async () => assert.fail("must not download"));
    assert.equal(unlinked.status, "unavailable");
  } finally {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    await pool.query(
      "DELETE FROM matches WHERE provider = 'steam' AND provider_match_id = ANY($1::varchar[])",
      [[first, second, third]],
    );
    await rm(root, { recursive: true, force: true });
  }
});
