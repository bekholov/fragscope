ALTER TABLE highlight_videos
  ADD COLUMN IF NOT EXISTS thumbnail_storage_id UUID,
  ADD COLUMN IF NOT EXISTS thumbnail_file_size_bytes BIGINT
    CHECK (thumbnail_file_size_bytes IS NULL OR thumbnail_file_size_bytes > 0),
  ADD COLUMN IF NOT EXISTS thumbnail_sha256 CHAR(64)
    CHECK (thumbnail_sha256 IS NULL OR thumbnail_sha256 ~ '^[0-9a-f]{64}$');

CREATE UNIQUE INDEX IF NOT EXISTS highlight_videos_thumbnail_storage_idx
  ON highlight_videos(thumbnail_storage_id)
  WHERE thumbnail_storage_id IS NOT NULL;

-- Detected moments are library entries until the user explicitly creates a clip.
-- A parent highlight job may complete after parsing even if no render jobs exist.
CREATE OR REPLACE FUNCTION require_videos_before_highlight_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'completed' AND EXISTS (
    SELECT 1
    FROM highlight_render_jobs render_job
    LEFT JOIN highlight_videos video
      ON video.render_job_id = render_job.id
     AND video.user_id = render_job.user_id
    WHERE render_job.highlight_job_id = NEW.id
      AND render_job.user_id = NEW.user_id
      AND (render_job.status <> 'completed'
        OR video.id IS NULL
        OR video.thumbnail_storage_id IS NULL
        OR video.thumbnail_sha256 IS NULL)
  ) THEN
    RAISE EXCEPTION 'highlight job cannot complete before all videos and thumbnails are published';
  END IF;
  RETURN NEW;
END;
$$;
