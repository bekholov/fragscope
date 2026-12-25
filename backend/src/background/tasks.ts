import { config } from "../config.js";
import { telegramApiRequest } from "../highlights/telegramApi.js";
import { runTelegramDeliveryWorker, telegramDeliveryOptions } from "../highlights/telegramDeliveryWorker.js";
import { runTelegramLinkWorker } from "../highlights/telegramLinkWorker.js";
import { r2Bucket } from "../storage/r2.js";
import { runDatabaseBackups } from "./databaseBackup.js";
import { withHeartbeat } from "./heartbeat.js";
import { runOwnerAlerts } from "./ownerAlerts.js";
import { keepRunning } from "./keepRunning.js";

type Log = {
  info: (details: object, message: string) => void;
  warn: (details: object, message: string) => void;
};

/**
 * Starts the jobs that share the API's process: the bot, the clip sender and
 * the daily backup. Everything that needs CS2 or demos runs on its own computer.
 */
export function startBackgroundTasks(signal: AbortSignal, log: Log): Promise<void> {
  const token = config.TELEGRAM_BOT_TOKEN;
  const tasks: Promise<void>[] = [];
  if (config.RUN_TELEGRAM_BOT && token) {
    const failed = (task: string) => (error: unknown) => log.warn(
      { task, code: error instanceof Error ? error.message : "unknown" },
      "background task stopped and will start again",
    );
    // While a new version starts, the old one still holds the bot. The new one
    // keeps trying until the old one has gone.
    tasks.push(
      keepRunning(
        (stop) => withHeartbeat("bot", () =>
          runTelegramLinkWorker({ token, pollMs: 2_000, signal: stop })),
        { signal, onError: failed("telegram_bot") },
      ),
      keepRunning(
        (stop) => withHeartbeat("sender", () =>
          runTelegramDeliveryWorker({ ...telegramDeliveryOptions(), signal: stop })),
        { signal, onError: failed("telegram_delivery") },
      ),
    );
  }
  if (token && config.TELEGRAM_ADMIN_IDS.length > 0) {
    tasks.push(runOwnerAlerts({
      signal,
      onError: (error) => log.warn(
        { task: "owner_alerts", code: error instanceof Error ? error.message : "unknown" },
        "owner alerts failed",
      ),
      send: async (text) => {
        for (const id of config.TELEGRAM_ADMIN_IDS) {
          await telegramApiRequest(
            token, "sendMessage", { chat_id: id, text }, fetch, AbortSignal.timeout(15_000),
          );
        }
      },
    }));
  }
  if (config.RUN_DATABASE_BACKUP && r2Bucket) {
    let warnedAt = 0;
    tasks.push(runDatabaseBackups({
      bucket: r2Bucket,
      signal,
      onDone: (name) => log.info({ name }, "database backup stored"),
      onError: (error) => {
        log.warn(
          { task: "database_backup", code: error instanceof Error ? error.message : "unknown" },
          "database backup failed",
        );
        // A backup that fails silently is noticed only when it is needed.
        if (!token || Date.now() - warnedAt < 24 * 60 * 60_000) return;
        warnedAt = Date.now();
        for (const id of config.TELEGRAM_ADMIN_IDS) {
          void telegramApiRequest(token, "sendMessage", {
            chat_id: id,
            text: "⚠️ Bazaning zaxira nusxasi olinmadi. Server har soatda qayta urinadi, sababi server jurnalida.",
          }, fetch, AbortSignal.timeout(15_000)).catch(() => undefined);
        }
      },
    }));
  }
  return Promise.all(tasks).then(() => undefined);
}
