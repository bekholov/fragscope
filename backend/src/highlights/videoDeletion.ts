import type { PoolClient } from "pg";
import { pool } from "../db/pool.js";
import { createVideoStorage, type VideoStorage } from "./r2VideoStorage.js";

type VideoFiles = Pick<VideoStorage, "delete" | "deleteThumbnail">;
export type RemovedClip = {
  id: string;
  storage_id: string;
  thumbnail_storage_id: string | null;
  vertical_storage_id: string | null;
};

/** Takes the clip out of the database; its files go once that is committed. */
export async function removeClip(
  client: PoolClient,
  userId: string,
  videoId: string,
): Promise<RemovedClip | null> {
  const found = await client.query<RemovedClip & { render_job_id: string; bytes: string }>(
    `SELECT id, render_job_id, storage_id, thumbnail_storage_id, vertical_storage_id,
            file_size_bytes + COALESCE(thumbnail_file_size_bytes, 0)
              + COALESCE(vertical_file_size_bytes, 0) AS bytes
     FROM highlight_videos
     WHERE id = $1 AND user_id = $2
     FOR UPDATE`,
    [videoId, userId],
  );
  const video = found.rows[0];
  if (!video) return null;
  // The video record and its Telegram delivery go with the render job.
  await client.query(
    "DELETE FROM highlight_render_jobs WHERE id = $1 AND user_id = $2",
    [video.render_job_id, userId],
  );
  await client.query(
    `UPDATE user_video_storage_usage
     SET stored_video_bytes = GREATEST(0, stored_video_bytes - $2::bigint),
         updated_at = NOW()
     WHERE user_id = $1`,
    [userId, video.bytes],
  );
  return video;
}

/** Nothing points at the files any more, so a failure here only wastes space. */
export async function removeClipFiles(
  userId: string,
  clip: RemovedClip,
  storage: VideoFiles = createVideoStorage(),
): Promise<void> {
  try {
    await storage.delete(userId, clip.storage_id);
    if (clip.vertical_storage_id) await storage.delete(userId, clip.vertical_storage_id);
    if (clip.thumbnail_storage_id) {
      await storage.deleteThumbnail(userId, clip.thumbnail_storage_id);
    }
  } catch {
    console.error(JSON.stringify({
      stage: "highlight_video_delete", code: "storage_cleanup_failed", videoId: clip.id,
    }));
  }
}

/**
 * Deletes a clip and gives its space back. Its moment can become a clip again,
 * but the count stays: the recording has already been made.
 */
export async function deleteUserHighlightVideo(
  userId: string,
  videoId: string,
  storage: VideoFiles = createVideoStorage(),
): Promise<boolean> {
  const client = await pool.connect();
  let removed: RemovedClip | null;
  try {
    await client.query("BEGIN");
    removed = await removeClip(client, userId, videoId);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  if (!removed) return false;
  await removeClipFiles(userId, removed, storage);
  return true;
}
