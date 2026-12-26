import { randomBytes } from "node:crypto";
import { pool } from "../db/pool.js";
import { findUserHighlightVideo } from "./videoService.js";

export type SharedClip = {
  shareId: string;
  userId: string;
  video: NonNullable<Awaited<ReturnType<typeof findUserHighlightVideo>>>;
  momentType: string;
  mapName: string | null;
  roundNumber: number;
  killCount: number;
  headshotCount: number;
  playerName: string | null;
  width: number;
  height: number;
};

export const sharePath = (shareId: string) => `/k/${shareId}`;

/** Opens the clip to anyone with the link. Asking again gives the same link. */
export async function shareClip(userId: string, videoId: string): Promise<string | null> {
  const result = await pool.query<{ share_id: string }>(
    `UPDATE highlight_videos
     SET share_id = COALESCE(share_id, $3)
     WHERE id = $1 AND user_id = $2
     RETURNING share_id`,
    [videoId, userId, randomBytes(12).toString("base64url")],
  );
  return result.rows[0] ? sharePath(result.rows[0].share_id) : null;
}

/** Closes the link. A later share gets a new one, so the old never works again. */
export async function unshareClip(userId: string, videoId: string): Promise<boolean> {
  const result = await pool.query(
    "UPDATE highlight_videos SET share_id = NULL WHERE id = $1 AND user_id = $2",
    [videoId, userId],
  );
  return Boolean(result.rowCount);
}

export async function findSharedClip(shareId: string): Promise<SharedClip | null> {
  if (!/^[A-Za-z0-9_-]{16}$/.test(shareId)) return null;
  const result = await pool.query(
    `SELECT video.id, video.user_id, video.width, video.height,
            moment.moment_type, moment.round_number, moment.kill_count,
            moment.headshot_count, parsed.map_name, player.player_name
     FROM highlight_videos video
     JOIN users ON users.id = video.user_id AND users.blocked_at IS NULL
     JOIN faceit_demo_moments moment ON moment.id = video.moment_id
     JOIN faceit_demo_parses parsed ON parsed.id = moment.parse_id
     LEFT JOIN faceit_demo_players player
       ON player.parse_id = parsed.id
      AND player.steam_id = moment.player_steam_id
     WHERE video.share_id = $1`,
    [shareId],
  );
  const row = result.rows[0];
  if (!row) return null;
  const video = await findUserHighlightVideo(String(row.user_id), String(row.id));
  if (!video) return null;
  return {
    shareId,
    userId: String(row.user_id),
    video,
    momentType: String(row.moment_type),
    mapName: row.map_name,
    roundNumber: Number(row.round_number),
    killCount: Number(row.kill_count),
    headshotCount: Number(row.headshot_count),
    playerName: row.player_name,
    width: Number(row.width),
    height: Number(row.height),
  };
}
