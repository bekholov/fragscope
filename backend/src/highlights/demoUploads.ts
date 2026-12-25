import { isSwitchedOn } from "../admin/siteSwitches.js";
import { config } from "../config.js";
import { pool } from "../db/pool.js";
import { demoFileKind } from "./demoArchive.js";
import { uploadPartBytes, type DemoPartStore } from "./demoUploadParts.js";

export const uploadsPerDay = 10;

export type DemoUploadStatus = "uploading" | "queued" | "processing" | "completed" | "failed";
export type DemoUpload = {
  id: string;
  status: DemoUploadStatus;
  error_code: string | null;
  part_bytes: number;
  part_count: number;
};

export class DemoUploadError extends Error {
  constructor(readonly code: string, readonly statusCode: number) {
    super(code);
  }
}

const answer = (row: Omit<DemoUpload, "part_bytes">): DemoUpload => ({
  id: row.id,
  status: row.status,
  error_code: row.error_code,
  part_bytes: uploadPartBytes,
  part_count: row.part_count,
});

export async function startDemoUpload(
  userId: string,
  byteSize: number,
  store: DemoPartStore,
): Promise<DemoUpload> {
  if (byteSize > config.DEMO_UPLOAD_MAX_BYTES) {
    throw new DemoUploadError("file_too_large", 413);
  }
  if (!(await isSwitchedOn("demo_uploads"))) throw new DemoUploadError("uploads_paused", 409);
  const steam = await pool.query(
    `SELECT 1 FROM provider_accounts
     WHERE user_id = $1 AND provider = 'steam' AND verified_at IS NOT NULL`,
    [userId],
  );
  // Steam says which player of the demo this person is.
  if (!steam.rowCount) throw new DemoUploadError("steam_account_not_linked", 409);
  const recent = await pool.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count FROM demo_uploads
     WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 day'`,
    [userId],
  );
  if (recent.rows[0].count >= uploadsPerDay) {
    throw new DemoUploadError("daily_upload_limit_reached", 429);
  }
  // A new file replaces one whose sending was left halfway.
  await cancelDemoUpload(userId, null, store);
  const saved = await pool.query<Omit<DemoUpload, "part_bytes">>(
    `INSERT INTO demo_uploads (user_id, byte_size, part_count)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) WHERE status IN ('uploading', 'queued', 'processing') DO NOTHING
     RETURNING id, status, error_code, part_count`,
    [userId, byteSize, Math.ceil(byteSize / uploadPartBytes)],
  );
  if (!saved.rows[0]) throw new DemoUploadError("upload_in_progress", 409);
  return answer(saved.rows[0]);
}

export async function saveDemoUploadPart(
  userId: string,
  uploadId: string,
  part: number,
  bytes: Buffer,
  store: DemoPartStore,
): Promise<void> {
  const found = await pool.query<{ byte_size: string; part_count: number }>(
    `SELECT byte_size, part_count FROM demo_uploads
     WHERE id = $1 AND user_id = $2 AND status = 'uploading'`,
    [uploadId, userId],
  );
  const upload = found.rows[0];
  if (!upload || part >= upload.part_count) throw new DemoUploadError("upload_not_found", 404);
  const expected = Math.min(uploadPartBytes, Number(upload.byte_size) - part * uploadPartBytes);
  if (bytes.length !== expected) throw new DemoUploadError("upload_part_size", 400);
  if (part === 0 && !demoFileKind(bytes)) {
    throw new DemoUploadError("unsupported_demo_file", 415);
  }
  await store.write(uploadId, part, bytes);
  const saved = await pool.query(
    `UPDATE demo_uploads
     SET received_parts = CASE WHEN $3::int = ANY(received_parts)
           THEN received_parts ELSE array_append(received_parts, $3::int) END,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND status = 'uploading'`,
    [uploadId, userId, part],
  );
  if (!saved.rowCount) {
    // Cancelled while this part was on its way.
    await store.remove(uploadId, upload.part_count);
    throw new DemoUploadError("upload_not_found", 404);
  }
}

export async function finishDemoUpload(userId: string, uploadId: string): Promise<DemoUpload> {
  const saved = await pool.query<Omit<DemoUpload, "part_bytes">>(
    `UPDATE demo_uploads SET status = 'queued', updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND status = 'uploading'
       AND cardinality(received_parts) = part_count
     RETURNING id, status, error_code, part_count`,
    [uploadId, userId],
  );
  if (!saved.rows[0]) throw new DemoUploadError("upload_incomplete", 409);
  return answer(saved.rows[0]);
}

/** Stops the sending of one upload, or of whichever is being sent. */
export async function cancelDemoUpload(
  userId: string,
  uploadId: string | null,
  store: DemoPartStore,
): Promise<void> {
  const cancelled = await pool.query<{ id: string; part_count: number }>(
    `UPDATE demo_uploads
     SET status = 'failed', error_code = 'upload_cancelled', updated_at = NOW()
     WHERE user_id = $1 AND ($2::uuid IS NULL OR id = $2::uuid) AND status = 'uploading'
     RETURNING id, part_count`,
    [userId, uploadId],
  );
  for (const upload of cancelled.rows) await removeParts(upload, store);
}

/** If this fails the worker tries again later: has_parts stays set. */
export async function removeParts(
  upload: { id: string; part_count: number },
  store: DemoPartStore,
): Promise<void> {
  try {
    await store.remove(upload.id, upload.part_count);
    await pool.query("UPDATE demo_uploads SET has_parts = FALSE WHERE id = $1", [upload.id]);
  } catch {
    console.error(JSON.stringify({ stage: "demo_upload_cleanup", code: "parts_not_removed" }));
  }
}

export async function latestDemoUpload(userId: string): Promise<DemoUpload | null> {
  const found = await pool.query<Omit<DemoUpload, "part_bytes">>(
    `SELECT id, status, error_code, part_count FROM demo_uploads
     WHERE user_id = $1 AND created_at > NOW() - INTERVAL '1 day'
     ORDER BY created_at DESC LIMIT 1`,
    [userId],
  );
  return found.rows[0] ? answer(found.rows[0]) : null;
}
