-- When the current attempt began. It stays after the clip is finished, so the
-- time a clip usually takes can be measured without the wait in the queue.
ALTER TABLE highlight_render_jobs
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;

-- Bot messages that show a clip being made and are edited as it moves on.
CREATE TABLE IF NOT EXISTS telegram_progress_messages (
  telegram_user_id VARCHAR(20) NOT NULL CHECK (telegram_user_id ~ '^[0-9]+$'),
  message_id BIGINT NOT NULL,
  is_photo BOOLEAN NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  moment_id UUID NOT NULL REFERENCES faceit_demo_moments(id) ON DELETE CASCADE,
  shown_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (telegram_user_id, message_id)
);
