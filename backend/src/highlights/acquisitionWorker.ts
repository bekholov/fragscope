import { randomUUID } from "node:crypto";
import { pool } from "../db/pool.js";
import {
  getAllowedDemoUrls,
} from "./demoUrl.js";
import { downloadFaceitDemo, isRetryableDemoError } from "./downloader.js";
import { DemoAcquisitionError, DemoDeferredError } from "./errors.js";
import type { PrivateDemoStorage, StoredDemoInfo } from "./storage.js";

export type ClaimedDemoAcquisition = {
  id: string;
  user_id: string;
  match_id: string;
  provider_match_id: string;
  storage_id: string;
  attempts: number;
  max_attempts: number;
  created_at: Date;
};

export type AcquisitionOptions = {
  workerId: string;
  storage: PrivateDemoStorage;
  maxBytes: number;
  leaseSeconds: number;
  retryBaseSeconds: number;
  retentionDays: number;
  signal: AbortSignal;
};

export function getDemoRetryDelayMs(
  attempt: number,
  baseSeconds: number,
): number {
  return Math.min(baseSeconds * 1000 * 2 ** Math.max(0, attempt - 1), 15 * 60 * 1000);
}

export async function claimNextDemoAcquisition(
  workerId: string,
  leaseSeconds: number,
  retryBaseSeconds = 10,
  provider: "faceit" | "steam" = "faceit",
): Promise<ClaimedDemoAcquisition | null> {
  await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET status = 'failed',
         error_code = 'retry_limit_exceeded',
         locked_at = NULL,
         lease_expires_at = NULL,
         locked_by = NULL,
         storage_id = NULL,
         updated_at = NOW()
     WHERE status IN ('downloading', 'validating')
       AND lease_expires_at <= NOW()
       AND attempts >= max_attempts`,
  );

  const result = await pool.query<ClaimedDemoAcquisition>(
    `WITH candidate AS (
       SELECT queued.id
       FROM faceit_demo_acquisitions queued
       JOIN matches match
         ON match.id = queued.match_id
        AND match.provider = $4
       WHERE queued.next_run_at <= NOW()
         AND (
           queued.status = 'queued'
           OR (
             queued.status IN ('downloading', 'validating')
             AND queued.lease_expires_at <= NOW()
             AND queued.attempts < queued.max_attempts
           )
         )
       ORDER BY queued.next_run_at, queued.created_at
       FOR UPDATE OF queued SKIP LOCKED
       LIMIT 1
     )
     UPDATE faceit_demo_acquisitions AS acquisition
     SET status = 'downloading',
         attempts = acquisition.attempts + 1,
         storage_id = gen_random_uuid(),
         next_run_at = NOW() + (
           LEAST(
             $2::int * 1000 * POWER(2, acquisition.attempts),
             900000
           )::bigint * INTERVAL '1 millisecond'
         ),
         locked_at = NOW(),
         lease_expires_at = NOW() + ($1::int * INTERVAL '1 second'),
         locked_by = $3,
         download_started_at = COALESCE(acquisition.download_started_at, NOW()),
         error_code = NULL,
         updated_at = NOW()
     FROM candidate
     WHERE acquisition.id = candidate.id
     RETURNING acquisition.id, acquisition.user_id, acquisition.match_id,
               acquisition.provider_match_id, acquisition.storage_id,
               acquisition.attempts, acquisition.max_attempts,
               acquisition.created_at`,
    [leaseSeconds, retryBaseSeconds, workerId, provider],
  );
  return result.rows[0] ?? null;
}

export async function renewDemoAcquisitionLease(
  jobId: string,
  workerId: string,
  leaseSeconds: number,
): Promise<boolean> {
  const result = await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET lease_expires_at = NOW() + ($3::int * INTERVAL '1 second'),
         updated_at = NOW()
     WHERE id = $1
       AND locked_by = $2
       AND status IN ('downloading', 'validating')`,
    [jobId, workerId, leaseSeconds],
  );
  return result.rowCount === 1;
}

async function getAuthorizedDemoUrls(
  job: ClaimedDemoAcquisition,
  workerId: string,
  allowedHosts: ReadonlySet<string>,
): Promise<URL[]> {
  const result = await pool.query<{ demo_urls: unknown }>(
    `SELECT m.demo_urls
     FROM faceit_demo_acquisitions d
     JOIN matches m
       ON m.id = d.match_id
      AND m.provider = 'faceit'
      AND m.provider_match_id = d.provider_match_id
     JOIN match_players mp
       ON mp.match_id = m.id
      AND mp.provider = 'faceit'
     JOIN provider_accounts pa
       ON pa.user_id = d.user_id
      AND pa.provider = 'faceit'
      AND pa.provider_user_id = mp.provider_player_id
      AND pa.linkage_status = 'verified'
     WHERE d.id = $1
       AND d.user_id = $2
       AND d.locked_by = $3
       AND d.status = 'downloading'
     LIMIT 1`,
    [job.id, job.user_id, workerId],
  );
  if (!result.rowCount) return [];

  const value = result.rows[0].demo_urls;
  let urls: unknown = value;
  if (typeof value === "string") {
    try {
      urls = JSON.parse(value) as unknown;
    } catch {
      urls = [];
    }
  }
  return getAllowedDemoUrls(urls, allowedHosts);
}

async function markUnavailable(job: ClaimedDemoAcquisition, workerId: string) {
  await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET status = 'unavailable',
         error_code = 'demo_source_unavailable',
         storage_id = NULL,
         locked_at = NULL,
         lease_expires_at = NULL,
         locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND locked_by = $2`,
    [job.id, workerId],
  );
}

async function markValidating(
  job: ClaimedDemoAcquisition,
  workerId: string,
  leaseSeconds: number,
): Promise<void> {
  const result = await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET status = 'validating',
         lease_expires_at = NOW() + ($3::int * INTERVAL '1 second'),
         updated_at = NOW()
     WHERE id = $1 AND locked_by = $2 AND status = 'downloading'`,
    [job.id, workerId, leaseSeconds],
  );
  if (result.rowCount !== 1) {
    throw new DemoAcquisitionError("worker_lease_lost", false);
  }
}

async function markDownloading(
  job: ClaimedDemoAcquisition,
  workerId: string,
): Promise<void> {
  const result = await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET status = 'downloading', updated_at = NOW()
     WHERE id = $1 AND locked_by = $2
       AND status IN ('downloading', 'validating')`,
    [job.id, workerId],
  );
  if (result.rowCount !== 1) {
    throw new DemoAcquisitionError("worker_lease_lost", false);
  }
}

async function markDownloaded(
  job: ClaimedDemoAcquisition,
  workerId: string,
  file: { byteSize: number; sha256: string },
  retentionDays: number,
): Promise<boolean> {
  const result = await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET status = 'downloaded',
         file_size_bytes = $3,
         sha256 = $4,
         downloaded_at = NOW(),
         expires_at = NOW() + ($5::int * INTERVAL '1 day'),
         locked_at = NULL,
         lease_expires_at = NULL,
         locked_by = NULL,
         error_code = NULL,
         updated_at = NOW()
     WHERE id = $1 AND locked_by = $2 AND status = 'validating'
       AND storage_id = $6`,
    [
      job.id,
      workerId,
      file.byteSize,
      file.sha256,
      retentionDays,
      job.storage_id,
    ],
  );
  return result.rowCount === 1;
}

async function recordAttemptFailure(
  job: ClaimedDemoAcquisition,
  workerId: string,
  error: unknown,
  retryBaseSeconds: number,
  storageCleaned: boolean,
): Promise<void> {
  if (storageCleaned && error instanceof DemoDeferredError) {
    await pool.query(
      `UPDATE faceit_demo_acquisitions
       SET status = 'queued',
           attempts = GREATEST(0, attempts - 1),
           next_run_at = NOW() + ($3::int * INTERVAL '1 second'),
           storage_id = NULL, file_size_bytes = NULL, sha256 = NULL,
           error_code = $4,
           locked_at = NULL, lease_expires_at = NULL, locked_by = NULL,
           updated_at = NOW()
       WHERE id = $1 AND locked_by = $2`,
      [job.id, workerId, error.delaySeconds, error.code],
    );
    return;
  }
  const retryable = isRetryableDemoError(error);
  const shouldRetry =
    storageCleaned && retryable && job.attempts < job.max_attempts;
  const code =
    !storageCleaned
      ? "storage_cleanup_failed"
      : error instanceof DemoAcquisitionError
      ? error.code
      : "demo_download_failed";
  const delayMs = shouldRetry
    ? getDemoRetryDelayMs(job.attempts, retryBaseSeconds)
    : 0;

  await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET status = $3::varchar,
         next_run_at = CASE
           WHEN $3::varchar = 'queued'
             THEN NOW() + ($4::bigint * INTERVAL '1 millisecond')
           ELSE next_run_at
         END,
         storage_id = CASE WHEN $6 THEN NULL ELSE storage_id END,
         file_size_bytes = CASE WHEN $6 THEN NULL ELSE file_size_bytes END,
         sha256 = CASE WHEN $6 THEN NULL ELSE sha256 END,
         error_code = $5,
         locked_at = NULL,
         lease_expires_at = NULL,
         locked_by = NULL,
         updated_at = NOW()
     WHERE id = $1 AND locked_by = $2`,
    [
      job.id,
      workerId,
      shouldRetry ? "queued" : "failed",
      delayMs,
      code.slice(0, 64),
      storageCleaned,
    ],
  );
}

export async function processDemoAcquisition(
  job: ClaimedDemoAcquisition,
  options: AcquisitionOptions & { allowedHosts: ReadonlySet<string> },
): Promise<void> {
  await acquireDemo(job, options, async (onValidating) => {
    const urls = await getAuthorizedDemoUrls(
      job,
      options.workerId,
      options.allowedHosts,
    );
    if (urls.length === 0) return null;

    let downloaded: { byteSize: number; sha256: string } | null = null;
    let lastError: unknown = null;
    for (const [index, url] of urls.entries()) {
      if (index > 0) await markDownloading(job, options.workerId);
      try {
        downloaded = await downloadFaceitDemo({
          url,
          allowedHosts: options.allowedHosts,
          storage: options.storage,
          userId: job.user_id,
          storageId: job.storage_id,
          maxBytes: options.maxBytes,
          signal: options.signal,
          onValidating,
        });
        break;
      } catch (error) {
        if (
          lastError === null ||
          (!isRetryableDemoError(lastError) && isRetryableDemoError(error))
        ) {
          lastError = error;
        }
      }
    }

    if (!downloaded) throw lastError ?? new DemoAcquisitionError("demo_download_failed", true);
    return downloaded;
  });
}

/** Runs one claimed job. `obtain` stores the demo, or returns null when it does not exist. */
export async function acquireDemo(
  job: ClaimedDemoAcquisition,
  options: AcquisitionOptions,
  obtain: (onValidating: () => Promise<void>) => Promise<StoredDemoInfo | null>,
): Promise<void> {
  try {
    const downloaded = await obtain(() =>
      markValidating(job, options.workerId, options.leaseSeconds));
    if (!downloaded) {
      await markUnavailable(job, options.workerId);
      return;
    }
    if (
      !(await markDownloaded(
        job,
        options.workerId,
        downloaded,
        options.retentionDays,
      ))
    ) {
      await options.storage.delete(job.user_id, job.storage_id);
    }
  } catch (error) {
    let storageCleaned = true;
    try {
      await options.storage.delete(job.user_id, job.storage_id);
    } catch {
      storageCleaned = false;
      console.error(JSON.stringify({
        stage: "demo_storage_cleanup",
        code: "storage_cleanup_failed",
        jobId: job.id,
      }));
    }
    await recordAttemptFailure(
      job,
      options.workerId,
      error,
      options.retryBaseSeconds,
      storageCleaned,
    );
  }
}

export async function expireDownloadedDemos(
  storage: PrivateDemoStorage,
): Promise<void> {
  const expired = await pool.query<{
    id: string;
    user_id: string;
    storage_id: string;
  }>(
    `WITH expired AS (
       SELECT id
       FROM faceit_demo_acquisitions
       WHERE status = 'downloaded' AND expires_at <= NOW()
       ORDER BY expires_at
       FOR UPDATE SKIP LOCKED
       LIMIT 50
     )
     UPDATE faceit_demo_acquisitions AS d
     SET status = 'expired',
         updated_at = NOW()
     FROM expired
     WHERE d.id = expired.id
     RETURNING d.id, d.user_id, d.storage_id`,
  );

  for (const row of expired.rows) {
    await removeExpiredFile(storage, row.id, row.user_id, row.storage_id);
  }

  const pendingCleanup = await pool.query<{
    id: string;
    user_id: string;
    storage_id: string;
  }>(
    `SELECT id, user_id, storage_id
     FROM faceit_demo_acquisitions
     WHERE status = 'expired' AND storage_id IS NOT NULL
     ORDER BY updated_at
     LIMIT 50`,
  );
  for (const row of pendingCleanup.rows) {
    await removeExpiredFile(storage, row.id, row.user_id, row.storage_id);
  }

  const failed = await pool.query<{
    id: string;
    user_id: string;
    storage_id: string;
  }>(
    `SELECT id, user_id, storage_id
     FROM faceit_demo_acquisitions
     WHERE status = 'failed' AND storage_id IS NOT NULL
     ORDER BY updated_at
     LIMIT 50`,
  );
  for (const row of failed.rows) {
    await storage.delete(row.user_id, row.storage_id);
    await pool.query(
      `UPDATE faceit_demo_acquisitions
       SET storage_id = NULL, updated_at = NOW()
       WHERE id = $1 AND status = 'failed' AND storage_id = $2`,
      [row.id, row.storage_id],
    );
  }
}

export async function removeUntrackedDemoFiles(
  storage: PrivateDemoStorage,
): Promise<void> {
  const result = await pool.query<{
    user_id: string;
    storage_id: string;
  }>(
    `SELECT user_id, storage_id
     FROM faceit_demo_acquisitions
     WHERE storage_id IS NOT NULL`,
  );
  const referenced = new Set(
    result.rows.map((row) => `${row.user_id}:${row.storage_id}`),
  );
  await storage.removeUntrackedFiles(
    referenced,
    new Date(Date.now() - 60 * 60 * 1000),
  );
}

async function removeExpiredFile(
  storage: PrivateDemoStorage,
  id: string,
  userId: string,
  storageId: string,
): Promise<void> {
  await storage.delete(userId, storageId);
  await pool.query(
    `UPDATE faceit_demo_acquisitions
     SET storage_id = NULL,
         file_size_bytes = NULL,
         sha256 = NULL,
         downloaded_at = NULL,
         expires_at = NULL,
         updated_at = NOW()
     WHERE id = $1 AND status = 'expired' AND storage_id = $2`,
    [id, storageId],
  );
}

/** Keeps the lease while `run` works, and aborts it when the lease is lost. */
export async function withAcquisitionLease(
  job: ClaimedDemoAcquisition,
  workerId: string,
  leaseSeconds: number,
  run: (signal: AbortSignal) => Promise<void>,
): Promise<void> {
  const controller = new AbortController();
  const heartbeat = setInterval(() => {
    void renewDemoAcquisitionLease(job.id, workerId, leaseSeconds)
      .then((renewed) => {
        if (!renewed) {
          controller.abort(new DemoAcquisitionError("worker_lease_lost", false));
        }
      })
      .catch(() => {
        controller.abort(new DemoAcquisitionError("worker_lease_check_failed", true));
      });
  }, Math.max(1000, Math.floor(leaseSeconds * 1000 / 3)));
  try {
    await run(controller.signal);
  } finally {
    clearInterval(heartbeat);
  }
}

export async function runDemoAcquisitionWorker(
  options: {
    concurrency: number;
    pollMs: number;
    leaseSeconds: number;
    maxBytes: number;
    retryBaseSeconds: number;
    retentionDays: number;
    allowedHosts: ReadonlySet<string>;
    storage: PrivateDemoStorage;
    signal: AbortSignal;
  },
): Promise<void> {
  if (options.allowedHosts.size === 0) {
    throw new Error("FACEIT_DEMO_ALLOWED_HOSTS must contain verified exact hosts");
  }

  let lastCleanup = 0;
  const workerLoop = async (slot: number) => {
    const workerId = `demo-${process.pid}-${slot}-${randomUUID()}`;
    while (!options.signal.aborted) {
      try {
        const job = await claimNextDemoAcquisition(
          workerId,
          options.leaseSeconds,
          options.retryBaseSeconds,
        );
        if (job) {
          await withAcquisitionLease(
            job,
            workerId,
            options.leaseSeconds,
            (signal) => processDemoAcquisition(job, { ...options, workerId, signal }),
          );
        } else {
          await new Promise((resolve) => setTimeout(resolve, options.pollMs));
        }

        if (Date.now() - lastCleanup > 60_000) {
          lastCleanup = Date.now();
          await expireDownloadedDemos(options.storage);
          await removeUntrackedDemoFiles(options.storage);
        }
      } catch (error) {
        if (!options.signal.aborted) {
          const code = error instanceof Error ? error.message : "worker_error";
          console.error(JSON.stringify({ stage: "demo_worker_loop", code }));
          await new Promise((resolve) => setTimeout(resolve, options.pollMs));
        }
      }
    }
  };

  await Promise.all(
    Array.from({ length: options.concurrency }, (_, index) =>
      workerLoop(index + 1),
    ),
  );
}
