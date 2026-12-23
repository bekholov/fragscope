import { resolve } from "node:path";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { parseAllowedDemoHosts } from "./demoUrl.js";
import { runDemoAcquisitionWorker } from "./acquisitionWorker.js";
import {
  getDefaultDemoStorageRoot,
  LocalPrivateDemoStorage,
} from "./storage.js";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

const storageRoot = config.DEMO_STORAGE_DIR
  ? resolve(config.DEMO_STORAGE_DIR)
  : getDefaultDemoStorageRoot();
const storage = new LocalPrivateDemoStorage(storageRoot);

try {
  await runDemoAcquisitionWorker({
    concurrency: config.DEMO_WORKER_CONCURRENCY,
    pollMs: config.DEMO_WORKER_POLL_MS,
    leaseSeconds: config.DEMO_JOB_LEASE_SECONDS,
    maxBytes: config.DEMO_MAX_FILE_SIZE_BYTES,
    retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
    retentionDays: config.DEMO_RETENTION_DAYS,
    allowedHosts: parseAllowedDemoHosts(config.FACEIT_DEMO_ALLOWED_HOSTS),
    storage,
    signal: controller.signal,
  });
} catch (error) {
  console.error(JSON.stringify({
    stage: "demo_worker_startup",
    error: error instanceof Error ? error.message : "startup_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
