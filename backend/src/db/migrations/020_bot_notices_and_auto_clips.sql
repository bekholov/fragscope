-- The bot reports a failed clip once. Failures from before this change are old news.
ALTER TABLE highlight_render_jobs
  ADD COLUMN IF NOT EXISTS is_automatic BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS failure_notified_at TIMESTAMPTZ;

UPDATE highlight_render_jobs SET failure_notified_at = NOW()
WHERE status IN ('failed', 'blocked') AND failure_notified_at IS NULL;

-- The best moment of each new match becomes a clip without being asked for.
ALTER TABLE telegram_notification_preferences
  ADD COLUMN IF NOT EXISTS auto_clips_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Progress of a message to everyone, so a restarted bot continues after the
-- last person it reached.
CREATE TABLE IF NOT EXISTS telegram_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id VARCHAR(20) NOT NULL,
  message_id BIGINT NOT NULL,
  audience VARCHAR(3) NOT NULL CHECK (audience IN ('all', 'uz', 'ru', 'en')),
  last_user_id VARCHAR(20),
  sent INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);
