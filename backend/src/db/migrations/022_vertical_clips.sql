-- A second copy of each new clip, 9:16, for TikTok, Reels and Shorts.
-- Older clips have none: it is made from the recording, which is not kept.
ALTER TABLE highlight_videos
  ADD COLUMN IF NOT EXISTS vertical_storage_id UUID,
  ADD COLUMN IF NOT EXISTS vertical_file_size_bytes BIGINT
    CHECK (vertical_file_size_bytes > 0),
  ADD COLUMN IF NOT EXISTS vertical_sha256 CHAR(64)
    CHECK (vertical_sha256 ~ '^[0-9a-f]{64}$');

ALTER TABLE highlight_videos
  DROP CONSTRAINT IF EXISTS highlight_videos_vertical_complete;
ALTER TABLE highlight_videos
  ADD CONSTRAINT highlight_videos_vertical_complete
  CHECK (num_nonnulls(vertical_storage_id, vertical_file_size_bytes, vertical_sha256) IN (0, 3));

CREATE UNIQUE INDEX IF NOT EXISTS highlight_videos_vertical_storage_idx
  ON highlight_videos(vertical_storage_id)
  WHERE vertical_storage_id IS NOT NULL;

-- Which copy the person asked for last, and Telegram's id of the vertical one.
ALTER TABLE telegram_video_deliveries
  ADD COLUMN IF NOT EXISTS send_vertical BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS telegram_vertical_file_id TEXT;
