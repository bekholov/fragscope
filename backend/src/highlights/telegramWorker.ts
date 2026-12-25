import { withHeartbeat } from "../background/heartbeat.js";
import { pool } from "../db/pool.js";
import { runTelegramDeliveryWorker, telegramDeliveryOptions } from "./telegramDeliveryWorker.js";

const controller = new AbortController();
process.once("SIGINT", () => controller.abort());
process.once("SIGTERM", () => controller.abort());

try {
  await withHeartbeat("sender", () => runTelegramDeliveryWorker({
    ...telegramDeliveryOptions(),
    signal: controller.signal,
  }));
} catch {
  console.error(JSON.stringify({
    stage: "telegram_delivery_worker_startup",
    code: "worker_startup_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
