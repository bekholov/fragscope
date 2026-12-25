import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { withHeartbeat } from "../background/heartbeat.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { fetchNextMatchShareCode } from "../providers/steamMatchHistory.js";
import {
  claimNextDemoAcquisition,
  expireDownloadedDemos,
  removeUntrackedDemoFiles,
  withAcquisitionLease,
} from "./acquisitionWorker.js";
import {
  createAdapterFetcher,
  processSteamDemoAcquisition,
} from "./steamDemoDownload.js";
import { syncNextSteamAccount } from "./steamMatchSync.js";
import { LocalPrivateDemoStorage } from "./storage.js";

const controller = new AbortController();
const { signal } = controller;
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

async function repeat(stage: string, step: () => Promise<boolean>): Promise<void> {
  while (!signal.aborted) {
    let worked = false;
    try {
      worked = await step();
    } catch {
      console.error(JSON.stringify({ stage, code: "worker_error" }));
    }
    // Also spaces out Steam requests when many accounts are due.
    await delay(worked ? 1_000 : config.DEMO_WORKER_POLL_MS, undefined, { signal })
      .catch(() => undefined);
  }
}

const missing = ([
  "STEAM_API_KEY",
  "STEAM_MATCH_HISTORY_ENCRYPTION_KEY",
  "STEAM_DEMO_DOWNLOADER",
] as const).filter((name) => !config[name]);

try {
  if (missing.length > 0) {
    console.error(JSON.stringify({
      stage: "steam_worker_startup",
      code: "configuration_missing",
      settings: missing,
    }));
    process.exitCode = 1;
  } else {
    const storage = new LocalPrivateDemoStorage(config.DEMO_STORAGE_DIR || undefined);
    const fetchDemo = createAdapterFetcher(config.STEAM_DEMO_DOWNLOADER!);
    const workerId = `steam-${process.pid}-${randomUUID()}`;
    let lastCleanup = 0;

    await withHeartbeat("finder", () => Promise.all([
      repeat("steam_match_sync", () => syncNextSteamAccount({
        workerId,
        intervalSeconds: config.STEAM_MATCH_SYNC_INTERVAL_SECONDS,
        fetchNextCode: (cursor) =>
          fetchNextMatchShareCode(config.STEAM_API_KEY!, cursor),
      })),
      // Steam serves one download at a time, so there is a single slot.
      repeat("steam_demo_download", async () => {
        if (Date.now() - lastCleanup > 60_000) {
          lastCleanup = Date.now();
          await expireDownloadedDemos(storage);
          await removeUntrackedDemoFiles(storage);
        }
        const job = await claimNextDemoAcquisition(
          workerId,
          config.DEMO_JOB_LEASE_SECONDS,
          config.DEMO_RETRY_BASE_SECONDS,
          "steam",
        );
        if (!job) return false;
        await withAcquisitionLease(
          job,
          workerId,
          config.DEMO_JOB_LEASE_SECONDS,
          (leaseSignal) => processSteamDemoAcquisition(job, {
            workerId,
            storage,
            maxBytes: config.DEMO_MAX_FILE_SIZE_BYTES,
            leaseSeconds: config.DEMO_JOB_LEASE_SECONDS,
            retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
            retentionDays: config.DEMO_RETENTION_DAYS,
            signal: AbortSignal.any([signal, leaseSignal]),
            fetchDemo,
          }),
        );
        return true;
      }),
    ]));
  }
} finally {
  await pool.end();
}
