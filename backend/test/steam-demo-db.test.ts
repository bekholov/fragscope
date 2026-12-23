import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { access, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { after } from "node:test";
import { pool } from "../src/db/pool.js";
import type { DemoParserOutput } from "../src/highlights/demoEventModel.js";
import { listUserFaceitDemoMoments } from "../src/highlights/momentService.js";
import {
  claimNextDemoParseJob,
  enqueueDownloadedDemos,
} from "../src/highlights/processingWorker.js";
import { importSteamDemo } from "../src/highlights/steamDemoImport.js";
import { LocalPrivateDemoStorage } from "../src/highlights/storage.js";

after(() => pool.end());

test("PostgreSQL Steam demos are imported once and only for their own player", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }

  const root = await mkdtemp(join(tmpdir(), "fragscope-steam-demo-"));
  const storage = new LocalPrivateDemoStorage(join(root, "demos"));
  const demoPath = join(root, "match.dem");
  await writeFile(demoPath, `PBDEMS2\0${randomUUID()}`);
  const steamId = `7656119${Math.floor(1e9 + Math.random() * 8e9)}`;
  const userId = randomUUID();
  const storedFiles = async () =>
    (await readdir(join(root, "demos", userId)).catch(() => [])).length;
  const parse = (playerSteamId: string) => async (): Promise<DemoParserOutput> => ({
    mapName: "de_inferno",
    tickRate: 64,
    matchStartTick: 0,
    totalTicks: 1000,
    players: [{ steamId: playerSteamId, name: "Player", teamNumber: 2 }],
    rounds: [],
    kills: [],
    aliveSnapshots: [],
  });
  let providerMatchId: string | undefined;

  try {
    await assert.rejects(
      importSteamDemo(demoPath, steamId, { storage, parse: parse(steamId) }),
      { code: "steam_account_not_linked" },
    );
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    // Steam login records verified_at and leaves linkage_status at its default.
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'steam', $2, NOW())`,
      [userId, steamId],
    );

    await assert.rejects(
      importSteamDemo(demoPath, steamId, { storage, parse: parse("76561198000000009") }),
      { code: "player_not_in_demo" },
    );
    assert.equal(await storedFiles(), 0);

    const options = { storage, parse: parse(steamId) };
    const first = await importSteamDemo(demoPath, steamId, options);
    providerMatchId = first.providerMatchId;
    assert.equal(first.status, "imported");
    const second = await importSteamDemo(demoPath, steamId, options);
    assert.equal(second.status, "already_imported");
    assert.equal(second.acquisitionId, first.acquisitionId);
    assert.equal(await storedFiles(), 1);

    await enqueueDownloadedDemos();
    const job = await claimNextDemoParseJob("steam-test", 60);
    assert.equal(job?.acquisition_id, first.acquisitionId);
    await access(join(root, "demos", userId, `${job!.storage_id}.dem`));

    const listed = await listUserFaceitDemoMoments(userId);
    assert.equal(listed.processing[0]?.source_provider, "steam");

    // An unverified Steam account must not reach the demo.
    await pool.query(
      "UPDATE provider_accounts SET verified_at = NULL WHERE user_id = $1",
      [userId],
    );
    assert.equal((await listUserFaceitDemoMoments(userId)).processing.length, 0);
    await pool.query(
      "UPDATE provider_accounts SET verified_at = NOW() WHERE user_id = $1",
      [userId],
    );

    await pool.query(
      `UPDATE faceit_demo_acquisitions
       SET status = 'expired', storage_id = NULL WHERE id = $1`,
      [first.acquisitionId],
    );
    const restored = await importSteamDemo(demoPath, steamId, options);
    assert.equal(restored.status, "imported");
    assert.equal(restored.acquisitionId, first.acquisitionId);
  } finally {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
    if (providerMatchId) {
      await pool.query(
        "DELETE FROM matches WHERE provider = 'steam' AND provider_match_id = $1",
        [providerMatchId],
      );
    }
    await rm(root, { recursive: true, force: true });
  }
});
