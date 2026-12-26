import { withHeartbeat } from "../background/heartbeat.js";
import { watchSteam } from "../background/steamWatch.js";
import { stopSignal } from "../background/stopSignal.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { runVideoRenderWorker } from "./renderWorker.js";

const signal = stopSignal();

try {
  await withHeartbeat("recorder", () => Promise.all([runVideoRenderWorker({
    concurrency: config.VIDEO_WORKER_CONCURRENCY,
    pollMs: config.VIDEO_WORKER_POLL_MS,
    leaseSeconds: config.DEMO_JOB_LEASE_SECONDS,
    retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
    signal,
  }), watchSteam({ signal, open: process.env.OPEN_STEAM === "true" })]));
} catch {
  console.error(JSON.stringify({
    stage: "video_render_worker_startup",
    code: "worker_startup_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
