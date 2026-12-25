import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { readDemoServerName } from "./demoFileInfo.js";
import type { DemoParserOutput } from "./demoEventModel.js";
import { DemoAcquisitionError } from "./errors.js";
import { parseDemoInChildProcess } from "./parserProcess.js";
import { saveSteamMatch } from "./steamMatches.js";
import { LocalPrivateDemoStorage } from "./storage.js";

/** Starts the id of a match whose demo was recorded by a FACEIT server. */
export const faceitDemoPrefix = "faceit-";

export type SteamDemoImportResult = {
  status: "imported" | "already_imported";
  acquisitionId: string;
  providerMatchId: string;
  mapName: string | null;
};

export type DemoImportOptions = {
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
  options: DemoImportOptions = {},
): Promise<SteamDemoImportResult> {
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

  return importDemo(userId, steamId, createReadStream(demoPath), file.size, options);
}

/** Stores a demo of any origin as a match of the player with this SteamID. */
export async function importDemo(
  userId: string,
  steamId: string,
  source: Readable,
  expectedBytes: number | null,
  options: DemoImportOptions = {},
): Promise<SteamDemoImportResult> {
  const storage = options.storage ??
    new LocalPrivateDemoStorage(config.DEMO_STORAGE_DIR || undefined);
  const parse = options.parse ?? ((filePath: string) =>
    parseDemoInChildProcess(
      filePath,
      new AbortController().signal,
      config.DEMO_PARSER_TIMEOUT_MS,
    ));

  const storageId = randomUUID();
  const stored = await storage.put(userId, storageId, source, {
    maxBytes: config.DEMO_MAX_FILE_SIZE_BYTES,
    expectedBytes,
    onDownloaded: async () => {},
  });

  let kept = false;
  try {
    const path = await storage.verifyStoredDemo(
      userId,
      storageId,
      stored.byteSize,
      stored.sha256,
    );
    const demo = await parse(path);
    if (!demo.players.some((player) => player.steamId === steamId)) {
      throw new DemoAcquisitionError("player_not_in_demo", false);
    }

    // A file carries no match id, so its content identifies it. The player is
    // known by their SteamID, so FACEIT demos are kept as Steam matches too.
    const fromFaceit = /faceit/i.test(readDemoServerName(path) ?? "");
    const providerMatchId = `${fromFaceit ? faceitDemoPrefix : "demo-"}${stored.sha256}`;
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
    const matchId = await saveSteamMatch(client, demo);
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
