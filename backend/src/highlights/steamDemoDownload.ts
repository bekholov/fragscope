import { createReadStream } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pool } from "../db/pool.js";
import {
  type AcquisitionOptions,
  acquireDemo,
  type ClaimedDemoAcquisition,
} from "./acquisitionWorker.js";
import { DemoAcquisitionError, DemoDeferredError } from "./errors.js";
import { playedAt } from "./steamMatchInfo.js";
import { RenderError, resolveAdapterCommand, runProcess } from "./renderWorker.js";

const downloadTimeoutMs = 15 * 60_000;
// Steam can list a match shortly before its demo is ready.
const demoReadyGraceMs = 60 * 60_000;
// Conditions of the worker computer, not of the demo.
const deferredCodes = new Set([
  "demo_steam_not_running",
  "demo_steam_not_signed_in",
  "demo_steam_check_failed",
  "demo_game_already_running",
  "demo_tool_not_found",
  "render_tool_not_found",
]);

export type SteamDemoFetcher = (
  shareCode: string,
  outputPath: string,
  signal: AbortSignal,
) => Promise<void>;

export function createAdapterFetcher(adapter: string): SteamDemoFetcher {
  const [command, args] = resolveAdapterCommand(adapter);
  return async (shareCode, outputPath, signal) => {
    await runProcess(command, args, {
      timeoutMs: downloadTimeoutMs,
      signal,
      stdin: JSON.stringify({
        protocol: "nishon-cs2-demo-download-v1",
        shareCode,
        outputPath,
      }),
      errorCodePrefix: "demo_",
    });
  };
}

async function isStillLinked(job: ClaimedDemoAcquisition): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1
     FROM match_players mp
     JOIN provider_accounts pa
       ON pa.user_id = $1
      AND pa.provider = 'steam'
      AND pa.provider_user_id = mp.provider_player_id
      AND pa.verified_at IS NOT NULL
     WHERE mp.match_id = $2 AND mp.provider = 'steam'`,
    [job.user_id, job.match_id],
  );
  return result.rowCount !== 0;
}

// Only the page shows this time, so a match without it is still worth keeping.
async function savePlayedAt(matchId: string, infoPath: string): Promise<void> {
  const time = await readFile(infoPath).then(playedAt, () => null);
  if (!time) return;
  await pool.query(
    "UPDATE matches SET finished_at = $2, updated_at = NOW() WHERE id = $1 AND provider = 'steam'",
    [matchId, time],
  );
}

export async function processSteamDemoAcquisition(
  job: ClaimedDemoAcquisition,
  options: AcquisitionOptions & { fetchDemo: SteamDemoFetcher },
): Promise<void> {
  await acquireDemo(job, options, async (onValidating) => {
    if (!(await isStillLinked(job))) return null;
    const directory = await mkdtemp(join(tmpdir(), "nishon-demo-"));
    try {
      const demoPath = join(directory, "match.dem");
      try {
        await options.fetchDemo(job.provider_match_id, demoPath, options.signal);
      } catch (error) {
        if (options.signal.aborted) throw new DemoDeferredError("worker_shutdown", 0);
        const code = error instanceof RenderError ? error.code : "demo_download_failed";
        if (deferredCodes.has(code)) throw new DemoDeferredError(code, 5 * 60);
        if (code === "demo_link_expired") {
          if (Date.now() - job.created_at.getTime() < demoReadyGraceMs) {
            throw new DemoDeferredError(code, 10 * 60);
          }
          return null;
        }
        throw new DemoAcquisitionError(code, true);
      }
      await savePlayedAt(job.match_id, `${demoPath}.info`);
      return await options.storage.put(
        job.user_id,
        job.storage_id,
        createReadStream(demoPath),
        {
          maxBytes: options.maxBytes,
          expectedBytes: (await stat(demoPath)).size,
          onDownloaded: onValidating,
        },
      );
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
}
