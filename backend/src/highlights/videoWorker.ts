import { withHeartbeat } from "../background/heartbeat.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { runVideoRenderWorker } from "./renderWorker.js";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

try {
  await withHeartbeat("recorder", () => runVideoRenderWorker({
    concurrency: config.VIDEO_WORKER_CONCURRENCY,
    pollMs: config.VIDEO_WORKER_POLL_MS,
    leaseSeconds: config.DEMO_JOB_LEASE_SECONDS,
    retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
    signal: controller.signal,
  }));
} catch {
  console.error(JSON.stringify({
    stage: "video_render_worker_startup",
    code: "worker_startup_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
