import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { runTelegramDeliveryWorker } from "./telegramDeliveryWorker.js";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

try {
  await runTelegramDeliveryWorker({
    pollMs: config.VIDEO_WORKER_POLL_MS,
    // Longer than the upload timeout, or another worker sends the clip twice.
    leaseSeconds: Math.max(120, config.DEMO_JOB_LEASE_SECONDS),
    retryBaseSeconds: config.DEMO_RETRY_BASE_SECONDS,
    signal: controller.signal,
  });
} catch {
  console.error(JSON.stringify({
    stage: "telegram_delivery_worker_startup",
    code: "worker_startup_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
