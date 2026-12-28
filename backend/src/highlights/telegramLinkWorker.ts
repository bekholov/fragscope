import { withHeartbeat } from "../background/heartbeat.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import {
  logWorkerError,
  telegramApiRequest,
  TelegramBotApiError,
  type TelegramApiMethod,
  type TelegramUpload,
} from "./telegramApi.js";
import {
  adminStore,
  runBroadcast,
  type AdminDependencies,
  type BroadcastProgress,
} from "./telegramAdmin.js";
import {
  handleTelegramUpdate,
  telegramSiteUrl,
  type TelegramUpdate,
} from "./telegramBot.js";
import { rewardInvites, tellInviters } from "../statistics/invites.js";
import { sendWeeklyPapers } from "../statistics/weeklyPaper.js";
import { trimStorage, warnAboutStorage } from "./clipStorage.js";
import { closeEndedPlans } from "./subscriptions.js";
import { updateProgressMessages } from "./telegramProgress.js";
import { forgetOldSupport, supportStore } from "./supportStore.js";
import { telegramBotStore } from "./telegramBotStore.js";

export { logWorkerError, telegramApiRequest, TelegramBotApiError };

function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", finish);
      resolve();
    }, milliseconds);
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    signal.addEventListener("abort", finish, { once: true });
    if (signal.aborted) finish();
  });
}

const progressPollMs = 4000;

// Runs one thing at a time, in the order asked for.
export function oneAtATime(): <T>(run: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return (run) => {
    const next = last.then(run);
    last = next.catch(() => {});
    return next;
  };
}

export async function runTelegramLinkWorker(settings: {
  token: string;
  pollMs: number;
  signal: AbortSignal;
  fetcher?: typeof fetch;
}): Promise<void> {
  const fetcher = settings.fetcher ?? fetch;
  const lockClient = await pool.connect();
  // The lock lives in this connection. Without it another bot may start, so
  // this one has to stop.
  const lockLost = new AbortController();
  const onLockLost = () => lockLost.abort();
  lockClient.on("error", onLockLost);
  const options = {
    ...settings,
    signal: AbortSignal.any([settings.signal, lockLost.signal]),
  };
  const lock = await lockClient.query<{ acquired: boolean }>(
    "SELECT pg_try_advisory_lock(68123, 1) AS acquired",
  );
  if (!lock.rows[0]?.acquired) {
    lockClient.off("error", onLockLost);
    lockClient.release();
    throw new Error("telegram_link_worker_already_running");
  }

  // Runs beside the update loop, so the bot keeps answering meanwhile.
  let broadcasting: Promise<void> | null = null;
  let progressUpdates: Promise<void> | null = null;
  const finished = new AbortController();
  try {
    const state = await pool.query<{ update_offset: string | number }>(
      "SELECT update_offset FROM telegram_bot_state WHERE id = 1",
    );
    let offset = Number(state.rows[0]?.update_offset ?? 0);
    let nextAttemptCleanupAt = Date.now();
    const call = (
      method: TelegramApiMethod,
      payload: Record<string, unknown>,
      upload?: TelegramUpload,
    ) => telegramApiRequest(
      options.token,
      method,
      payload,
      fetcher,
      AbortSignal.timeout(upload ? 60_000 : 15_000),
      upload,
    );
    const onSendError = (error: unknown) =>
      logWorkerError("telegram_link_worker_send_message", error, options.token);
    const siteUrl = telegramSiteUrl(config);
    const fileIds = new Map<string, string>();
    const launchBroadcast = (load: () => Promise<BroadcastProgress | null>) => {
      const run = async () => {
        const broadcast = await load();
        if (!broadcast) return;
        await runBroadcast(broadcast, {
          store: adminStore,
          call,
          setBlocked: (id) => telegramBotStore.setBlocked(id, true),
          onError: onSendError,
          signal: options.signal,
        });
      };
      broadcasting = run().catch(onSendError).finally(() => { broadcasting = null; });
    };
    const admin: AdminDependencies = {
      ids: new Set(config.TELEGRAM_ADMIN_IDS),
      store: adminStore,
      panelUrl: siteUrl ? `${siteUrl}/admin.html` : null,
      drafts: new Map(),
      async startBroadcast(broadcast) {
        if (broadcasting) return false;
        launchBroadcast(() => adminStore.createBroadcast(broadcast));
        return true;
      },
    };
    launchBroadcast(() => adminStore.unfinishedBroadcast());
    const inTurn = oneAtATime();
    let nextInvitesAt = 0;
    const keepProgressCurrent = async () => {
      const signal = AbortSignal.any([options.signal, finished.signal]);
      while (!signal.aborted) {
        try {
          await updateProgressMessages({ call, onError: onSendError, siteUrl, inTurn });
        } catch (error) {
          logWorkerError("telegram_link_worker_progress", error, options.token);
        }
        if (Date.now() >= nextInvitesAt) {
          nextInvitesAt = Date.now() + 60_000;
          try {
            await rewardInvites();
            await tellInviters(call, onSendError);
          } catch (error) {
            logWorkerError("telegram_link_worker_invites", error, options.token);
          }
          try {
            await closeEndedPlans();
            await warnAboutStorage(call, onSendError, siteUrl);
            await trimStorage();
          } catch (error) {
            logWorkerError("telegram_link_worker_storage", error, options.token);
          }
          try {
            await sendWeeklyPapers(call, onSendError);
          } catch (error) {
            logWorkerError("telegram_link_worker_papers", error, options.token);
          }
        }
        await delay(progressPollMs, signal);
      }
    };
    progressUpdates = keepProgressCurrent();

    while (!options.signal.aborted) {
      if (Date.now() >= nextAttemptCleanupAt) {
        try {
          await pool.query(
            `DELETE FROM telegram_link_attempts
             WHERE window_started_at < NOW() - INTERVAL '1 day'
               AND (blocked_until IS NULL OR blocked_until <= NOW())`,
          );
          await forgetOldSupport();
        } catch (error) {
          logWorkerError("telegram_link_worker_attempt_cleanup", error, options.token);
        }
        nextAttemptCleanupAt = Date.now() + 6 * 60 * 60 * 1000;
      }

      let updates: TelegramUpdate[];
      try {
        updates = await telegramApiRequest<TelegramUpdate[]>(
          options.token,
          "getUpdates",
          {
            offset,
            timeout: 20,
            allowed_updates: ["message", "callback_query", "my_chat_member", "chat_member"],
          },
          fetcher,
          AbortSignal.any([options.signal, AbortSignal.timeout(30_000)]),
        );
      } catch (error) {
        if (options.signal.aborted) break;
        logWorkerError("telegram_link_worker_get_updates", error, options.token);
        if (
          error instanceof TelegramBotApiError &&
          (error.httpStatus === 409 || error.telegramErrorCode === 409)
        ) {
          throw error;
        }
        await delay(Math.max(options.pollMs, 10_000), options.signal);
        continue;
      }

      for (const update of updates) {
        if (options.signal.aborted) break;
        try {
          await inTurn(() => handleTelegramUpdate(update, {
            store: telegramBotStore,
            support: supportStore,
            siteUrl,
            call,
            onSendError,
            admin,
            fileIds,
          }));
        } catch (error) {
          logWorkerError("telegram_link_worker_process_update", error, options.token);
          await delay(Math.max(options.pollMs, 10_000), options.signal);
          break;
        }
        const updateId = Number(update.update_id);
        if (Number.isSafeInteger(updateId) && updateId >= 0) {
          const nextOffset = Math.max(offset, updateId + 1);
          try {
            await pool.query(
              `UPDATE telegram_bot_state
               SET update_offset = GREATEST(update_offset, $1)
               WHERE id = 1`,
              [nextOffset],
            );
            offset = nextOffset;
          } catch (error) {
            logWorkerError("telegram_link_worker_persist_offset", error, options.token);
            await delay(Math.max(options.pollMs, 10_000), options.signal);
            break;
          }
        }
      }
    }
  } finally {
    finished.abort();
    await broadcasting;
    await progressUpdates;
    let unlocked = false;
    try {
      if (!lockLost.signal.aborted) {
        await lockClient.query("SELECT pg_advisory_unlock(68123, 1)");
        unlocked = true;
      }
    } finally {
      lockClient.off("error", onLockLost);
      // Closing the connection gives the lock back as well.
      lockClient.release(!unlocked);
    }
  }
  if (lockLost.signal.aborted) throw new Error("telegram_link_worker_connection_lost");
}

if (process.argv[1]?.endsWith("telegramLinkWorker.ts") || process.argv[1]?.endsWith("telegramLinkWorker.js")) {
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  process.once("SIGTERM", () => controller.abort());
  if (!config.TELEGRAM_BOT_TOKEN) {
    console.error(JSON.stringify({
      stage: "telegram_link_worker_startup",
      code: "telegram_bot_not_configured",
    }));
    process.exitCode = 1;
  } else {
    try {
      const token = config.TELEGRAM_BOT_TOKEN;
      await withHeartbeat("bot", () => runTelegramLinkWorker({
        token,
        pollMs: 2000,
        signal: controller.signal,
      }));
    } catch {
      console.error(JSON.stringify({
        stage: "telegram_link_worker_startup",
        code: "worker_startup_failed",
      }));
      process.exitCode = 1;
    } finally {
      await pool.end();
    }
  }
}
