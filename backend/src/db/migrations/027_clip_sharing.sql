-- Address of a clip its owner has opened to anyone with the link. No value
-- means the clip is private.
ALTER TABLE highlight_videos
  ADD COLUMN IF NOT EXISTS share_id TEXT
    CHECK (share_id ~ '^[A-Za-z0-9_-]{16}$');

CREATE UNIQUE INDEX IF NOT EXISTS highlight_videos_share_idx
  ON highlight_videos(share_id)
  WHERE share_id IS NOT NULL;
