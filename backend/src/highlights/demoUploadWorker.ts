import { setTimeout as wait } from "node:timers/promises";
import { pool } from "../db/pool.js";
import { openDemoFile } from "./demoArchive.js";
import { createDemoPartStore, type DemoPartStore } from "./demoUploadParts.js";
import { removeParts } from "./demoUploads.js";
import { DemoAcquisitionError } from "./errors.js";
import { DemoParserProcessError } from "./parserProcess.js";
import { enqueueDownloadedDemos } from "./processingWorker.js";
import { importDemo, type DemoImportOptions } from "./steamDemoImport.js";

const leaseSeconds = 120;
const maxAttempts = 3;

type ClaimedUpload = {
  id: string;
  user_id: string;
  part_count: number;
  attempts: number;
  steam_id: string | null;
};

export async function claimDemoUpload(): Promise<ClaimedUpload | null> {
  const claimed = await pool.query<ClaimedUpload>(
    `UPDATE demo_uploads upload
     SET status = 'processing', attempts = upload.attempts + 1,
         lease_expires_at = NOW() + ($1::int * INTERVAL '1 second'), updated_at = NOW()
     WHERE upload.id = (
       SELECT id FROM demo_uploads
       WHERE (status = 'queued' AND (lease_expires_at IS NULL OR lease_expires_at <= NOW()))
          OR (status = 'processing' AND lease_expires_at <= NOW())
       ORDER BY updated_at
       FOR UPDATE SKIP LOCKED
       LIMIT 1
     )
     RETURNING upload.id, upload.user_id, upload.part_count, upload.attempts,
       (SELECT provider_user_id FROM provider_accounts
        WHERE user_id = upload.user_id AND provider = 'steam'
          AND verified_at IS NOT NULL) AS steam_id`,
    [leaseSeconds],
  );
  return claimed.rows[0] ?? null;
}

async function* readParts(upload: ClaimedUpload, store: DemoPartStore): AsyncGenerator<Buffer> {
  for (let part = 0; part < upload.part_count; part += 1) {
    try {
      yield await store.read(upload.id, part);
    } catch {
      throw new DemoAcquisitionError("upload_part_unavailable", true);
    }
  }
}

export async function processDemoUpload(
  upload: ClaimedUpload,
  store: DemoPartStore,
  options: DemoImportOptions = {},
): Promise<void> {
  const heartbeat = setInterval(() => {
    void pool.query(
      `UPDATE demo_uploads SET lease_expires_at = NOW() + ($2::int * INTERVAL '1 second')
       WHERE id = $1 AND status = 'processing' AND attempts = $3::int`,
      [upload.id, leaseSeconds, upload.attempts],
    ).catch(() => undefined);
  }, leaseSeconds * 1000 / 4);
  let status = "completed";
  let errorCode: string | null = null;
  try {
    if (upload.attempts > maxAttempts) {
      throw new DemoAcquisitionError("retry_limit_exceeded", false);
    }
    if (!upload.steam_id) throw new DemoAcquisitionError("steam_account_not_linked", false);
    await importDemo(
      upload.user_id, upload.steam_id, openDemoFile(readParts(upload, store)), null, options,
    );
    // The match is in the list by the time the sender hears it was added.
    await enqueueDownloadedDemos();
  } catch (error) {
    const known = error instanceof DemoAcquisitionError || error instanceof DemoParserProcessError;
    errorCode = known ? error.code : "demo_import_failed";
    status = (!known || error.retryable) && upload.attempts < maxAttempts ? "queued" : "failed";
  } finally {
    clearInterval(heartbeat);
  }
  const saved = await pool.query(
    `UPDATE demo_uploads
     SET status = $2::varchar, error_code = $3,
         lease_expires_at = CASE WHEN $2::varchar = 'queued'
           THEN NOW() + INTERVAL '30 seconds' END,
         updated_at = NOW()
     WHERE id = $1 AND status = 'processing' AND attempts = $4::int`,
    [upload.id, status, errorCode?.slice(0, 64) ?? null, upload.attempts],
  );
  if (saved.rowCount && status !== "queued") await removeParts(upload, store);
}

/** Ends uploads nobody is sending any more and frees the space of finished ones. */
export async function cleanDemoUploads(store: DemoPartStore): Promise<void> {
  await pool.query(
    `UPDATE demo_uploads
     SET status = 'failed', error_code = 'upload_abandoned', updated_at = NOW()
     WHERE status = 'uploading' AND updated_at < NOW() - INTERVAL '1 hour'`,
  );
  const left = await pool.query<{ id: string; part_count: number }>(
    `SELECT id, part_count FROM demo_uploads
     WHERE has_parts AND status IN ('completed', 'failed')
       AND updated_at < NOW() - INTERVAL '10 minutes'
     LIMIT 20`,
  );
  for (const upload of left.rows) await removeParts(upload, store);
  await pool.query(
    `DELETE FROM demo_uploads
     WHERE NOT has_parts AND status IN ('completed', 'failed')
       AND created_at < NOW() - INTERVAL '30 days'`,
  );
}

export async function runDemoUploadWorker(options: {
  pollMs: number;
  signal: AbortSignal;
}): Promise<void> {
  const store = createDemoPartStore();
  let cleanedAt = 0;
  while (!options.signal.aborted) {
    let busy = false;
    try {
      if (Date.now() - cleanedAt > 10 * 60_000) {
        cleanedAt = Date.now();
        await cleanDemoUploads(store);
      }
      const upload = await claimDemoUpload();
      if (upload) {
        busy = true;
        await processDemoUpload(upload, store);
      }
    } catch {
      console.error(JSON.stringify({ stage: "demo_upload_worker", code: "upload_worker_error" }));
    }
    if (!busy) await wait(options.pollMs, undefined, { signal: options.signal }).catch(() => undefined);
  }
}
