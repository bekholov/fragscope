import { planned, pool } from "../db/pool.js";

export async function listUserHighlightVideos(userId: string) {
  const result = await planned.query(
    `SELECT video.id AS video_id, video.moment_id, video.source_provider,
            video.file_size_bytes, video.duration_ms, video.width, video.height,
            video.thumbnail_storage_id, video.thumbnail_file_size_bytes,
            video.thumbnail_sha256, video.vertical_file_size_bytes,
            video.video_codec, video.audio_codec, video.created_at, video.share_id, video.is_kept,
            highlight.provider_match_id, parsed.map_name,
            moment.moment_type, moment.weapon, moment.kill_count,
            moment.headshot_count, moment.round_number, moment.timestamp_ms,
            moment.player_steam_id, player.player_name, score.score
     FROM highlight_videos video
     JOIN highlight_render_jobs render_job
       ON render_job.id = video.render_job_id
      AND render_job.user_id = video.user_id
      AND render_job.status = 'completed'
     JOIN faceit_demo_moments moment
       ON moment.id = video.moment_id
     JOIN faceit_demo_parses parsed
       ON parsed.id = render_job.parse_id
      AND parsed.user_id = video.user_id
     JOIN highlight_jobs highlight
       ON highlight.id = render_job.highlight_job_id
      AND highlight.user_id = video.user_id
     JOIN matches match
       ON match.id = highlight.match_id
      AND match.provider = highlight.source_provider
     JOIN match_players match_player
       ON match_player.match_id = match.id
      AND match_player.provider = match.provider
     JOIN provider_accounts account
       ON account.user_id = video.user_id
      AND account.provider = match.provider
      AND account.provider_user_id = match_player.provider_player_id
      AND (account.linkage_status = 'verified'
        OR (account.provider = 'steam' AND account.verified_at IS NOT NULL))
     LEFT JOIN faceit_demo_players player
       ON player.parse_id = parsed.id
      AND player.steam_id = moment.player_steam_id
     LEFT JOIN LATERAL (
       SELECT moment_score.score
       FROM faceit_demo_moment_scores moment_score
       WHERE moment_score.moment_id = moment.id
         AND moment_score.user_id = video.user_id
       ORDER BY moment_score.created_at DESC
       LIMIT 1
     ) score ON TRUE
     WHERE video.user_id = $1
     ORDER BY score.score DESC NULLS LAST, video.created_at DESC
     LIMIT 100`,
    [userId],
  );
  return result.rows.map((row) => ({
    video_id: String(row.video_id),
    moment_id: String(row.moment_id),
    source_provider: row.source_provider as "faceit" | "steam",
    file_size_bytes: Number(row.file_size_bytes),
    vertical_file_size_bytes: row.vertical_file_size_bytes === null
      ? null
      : Number(row.vertical_file_size_bytes),
    duration_ms: Number(row.duration_ms),
    width: Number(row.width),
    height: Number(row.height),
    video_codec: String(row.video_codec),
    audio_codec: typeof row.audio_codec === "string" ? row.audio_codec : null,
    created_at: row.created_at,
    provider_match_id: String(row.provider_match_id),
    map_name: typeof row.map_name === "string" ? row.map_name : null,
    moment_type: String(row.moment_type),
    weapon: typeof row.weapon === "string" ? row.weapon : null,
    kill_count: Number(row.kill_count),
    headshot_count: Number(row.headshot_count),
    round_number: Number(row.round_number),
    timestamp_ms: row.timestamp_ms === null ? null : Number(row.timestamp_ms),
    player_name: typeof row.player_name === "string" ? row.player_name : null,
    score: row.score === null || row.score === undefined ? null : Number(row.score),
    stream_url: `/api/player/highlights/videos/${encodeURIComponent(String(row.video_id))}`,
    is_kept: row.is_kept === true,
    share_path: typeof row.share_id === "string" ? `/k/${row.share_id}` : null,
    thumbnail_url: row.thumbnail_storage_id
      ? `/api/player/highlights/videos/${encodeURIComponent(String(row.video_id))}/thumbnail`
      : null,
  }));
}

export async function findUserHighlightVideo(
  userId: string,
  videoId: string,
): Promise<{
  videoId: string;
  storageId: string;
  fileSizeBytes: number;
  sha256: string;
  thumbnailStorageId: string | null;
  thumbnailFileSizeBytes: number | null;
  thumbnailSha256: string | null;
  vertical: { storageId: string; fileSizeBytes: number; sha256: string } | null;
} | null> {
  const result = await pool.query(
    `SELECT video.id, video.storage_id, video.file_size_bytes, video.sha256,
            video.thumbnail_storage_id, video.thumbnail_file_size_bytes,
            video.thumbnail_sha256, video.vertical_storage_id,
            video.vertical_file_size_bytes, video.vertical_sha256
     FROM highlight_videos video
     JOIN highlight_render_jobs render_job
       ON render_job.id = video.render_job_id
      AND render_job.user_id = video.user_id
      AND render_job.status = 'completed'
     WHERE video.id = $1 AND video.user_id = $2`,
    [videoId, userId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    videoId: String(row.id),
    storageId: String(row.storage_id),
    fileSizeBytes: Number(row.file_size_bytes),
    sha256: String(row.sha256),
    thumbnailStorageId: typeof row.thumbnail_storage_id === "string"
      ? row.thumbnail_storage_id
      : null,
    thumbnailFileSizeBytes: row.thumbnail_file_size_bytes === null
      ? null
      : Number(row.thumbnail_file_size_bytes),
    thumbnailSha256: typeof row.thumbnail_sha256 === "string"
      ? row.thumbnail_sha256
      : null,
    vertical: row.vertical_storage_id === null ? null : {
      storageId: String(row.vertical_storage_id),
      fileSizeBytes: Number(row.vertical_file_size_bytes),
      sha256: String(row.vertical_sha256),
    },
  };
}
