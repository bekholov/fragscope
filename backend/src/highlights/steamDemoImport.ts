import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import type { DemoParserOutput } from "./demoEventModel.js";
import { DemoAcquisitionError } from "./errors.js";
import { parseDemoInChildProcess } from "./parserProcess.js";
import { LocalPrivateDemoStorage } from "./storage.js";

export type SteamDemoImportResult = {
  status: "imported" | "already_imported";
  acquisitionId: string;
  providerMatchId: string;
  mapName: string | null;
};

type SteamDemoImportOptions = {
  storage?: LocalPrivateDemoStorage;
  parse?: (filePath: string) => Promise<DemoParserOutput>;
};

/**
 * Stores a local Steam demo for the user who linked this SteamID and leaves it
 * ready for the parser worker. The demo must contain that player.
 */
export async function importSteamDemo(
  demoPath: string,
  steamId: string,
  options: SteamDemoImportOptions = {},
): Promise<SteamDemoImportResult> {
  const storage = options.storage ??
    new LocalPrivateDemoStorage(config.DEMO_STORAGE_DIR || undefined);
  const parse = options.parse ?? ((filePath: string) =>
    parseDemoInChildProcess(
      filePath,
      new AbortController().signal,
      config.DEMO_PARSER_TIMEOUT_MS,
    ));

  const account = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM provider_accounts
     WHERE provider = 'steam' AND provider_user_id = $1
       AND verified_at IS NOT NULL`,
    [steamId],
  );
  const userId = account.rows[0]?.user_id;
  if (!userId) throw new DemoAcquisitionError("steam_account_not_linked", false);

  const file = await stat(demoPath).catch(() => null);
  if (!file?.isFile()) throw new DemoAcquisitionError("demo_file_not_found", false);

  const storageId = randomUUID();
  const stored = await storage.put(userId, storageId, createReadStream(demoPath), {
    maxBytes: config.DEMO_MAX_FILE_SIZE_BYTES,
    expectedBytes: file.size,
    onDownloaded: async () => {},
  });

  let kept = false;
  try {
    const demo = await parse(await storage.verifyStoredDemo(
      userId,
      storageId,
      stored.byteSize,
      stored.sha256,
    ));
    if (!demo.players.some((player) => player.steamId === steamId)) {
      throw new DemoAcquisitionError("player_not_in_demo", false);
    }

    // A local file carries no Steam match id, so its content identifies it.
    const providerMatchId = `demo-${stored.sha256}`;
    const acquisition = await saveSteamDemo({
      userId,
      steamId,
      storageId,
      providerMatchId,
      mapName: demo.mapName,
      ...stored,
    });
    kept = acquisition.inserted;
    return {
      status: kept ? "imported" : "already_imported",
      acquisitionId: acquisition.id,
      providerMatchId,
      mapName: demo.mapName,
    };
  } finally {
    if (!kept) await storage.delete(userId, storageId);
  }
}

async function saveSteamDemo(demo: {
  userId: string;
  steamId: string;
  storageId: string;
  providerMatchId: string;
  mapName: string | null;
  byteSize: number;
  sha256: string;
}): Promise<{ id: string; inserted: boolean }> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const match = await client.query<{ id: string }>(
      `INSERT INTO matches (provider, provider_match_id, map)
       VALUES ('steam', $1, $2)
       ON CONFLICT (provider, provider_match_id) DO UPDATE SET
         map = COALESCE(EXCLUDED.map, matches.map), updated_at = NOW()
       RETURNING id`,
      [demo.providerMatchId, demo.mapName],
    );
    const matchId = match.rows[0].id;
    await client.query(
      `INSERT INTO match_players (match_id, provider, provider_player_id, map)
       VALUES ($1, 'steam', $2, $3)
       ON CONFLICT (match_id, provider, provider_player_id) DO NOTHING`,
      [matchId, demo.steamId, demo.mapName],
    );
    // A demo that was removed after its retention period can be stored again.
    const saved = await client.query<{ id: string }>(
      `INSERT INTO faceit_demo_acquisitions
         (user_id, match_id, provider_match_id, status, storage_id,
          file_size_bytes, sha256, downloaded_at, expires_at)
       VALUES ($1, $2, $3, 'downloaded', $4, $5, $6, NOW(),
               NOW() + ($7::int * INTERVAL '1 day'))
       ON CONFLICT (user_id, match_id) DO UPDATE SET
         status = 'downloaded',
         storage_id = EXCLUDED.storage_id,
         file_size_bytes = EXCLUDED.file_size_bytes,
         sha256 = EXCLUDED.sha256,
         downloaded_at = EXCLUDED.downloaded_at,
         expires_at = EXCLUDED.expires_at,
         error_code = NULL,
         updated_at = NOW()
       WHERE faceit_demo_acquisitions.status <> 'downloaded'
       RETURNING id`,
      [
        demo.userId,
        matchId,
        demo.providerMatchId,
        demo.storageId,
        demo.byteSize,
        demo.sha256,
        config.DEMO_RETENTION_DAYS,
      ],
    );
    const existing = saved.rowCount ? null : await client.query<{ id: string }>(
      "SELECT id FROM faceit_demo_acquisitions WHERE user_id = $1 AND match_id = $2",
      [demo.userId, matchId],
    );
    await client.query("COMMIT");
    return {
      id: (existing ?? saved).rows[0].id,
      inserted: existing === null,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
