import { withHeartbeat } from "../background/heartbeat.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { runDemoUploadWorker } from "./demoUploadWorker.js";
import { runDemoProcessingWorker } from "./processingWorker.js";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

try {
  await withHeartbeat("parser", () => Promise.all([runDemoUploadWorker({
    pollMs: config.DEMO_WORKER_POLL_MS,
    signal: controller.signal,
  }), runDemoProcessingWorker({
    concurrency: config.DEMO_WORKER_CONCURRENCY,
    pollMs: config.DEMO_WORKER_POLL_MS,
    leaseSeconds: config.DEMO_JOB_LEASE_SECONDS,
    retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
    parserTimeoutMs: config.DEMO_PARSER_TIMEOUT_MS,
    signal: controller.signal,
  })]));
} catch {
  console.error(JSON.stringify({
    stage: "faceit_demo_parser_worker_startup",
    code: "worker_startup_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
