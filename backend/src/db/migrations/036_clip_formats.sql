-- The person picks the video before each clip: 16:9, 9:16 for TikTok, or both.
-- Both are two clips of the month. Clips asked for earlier had both for one.
ALTER TABLE highlight_render_jobs
  ADD COLUMN IF NOT EXISTS video_format VARCHAR(8) NOT NULL DEFAULT 'both'
    CHECK (video_format IN ('wide', 'vertical', 'both')),
  ADD COLUMN IF NOT EXISTS clip_cost SMALLINT NOT NULL DEFAULT 1
    CHECK (clip_cost IN (1, 2));
