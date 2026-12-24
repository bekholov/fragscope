CREATE TABLE IF NOT EXISTS moment_commentaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moment_id UUID NOT NULL REFERENCES faceit_demo_moments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language VARCHAR(2) NOT NULL CHECK (language IN ('uz', 'ru', 'en')),
  title TEXT NOT NULL CHECK (title <> ''),
  commentary TEXT NOT NULL CHECK (commentary <> ''),
  tip TEXT NOT NULL CHECK (tip <> ''),
  model VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (moment_id, user_id, language)
);

-- One row per user and UTC day. Failed calls count too, because they cost money.
CREATE TABLE IF NOT EXISTS ai_commentary_usage (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  calls INTEGER NOT NULL CHECK (calls > 0),
  PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS ai_commentary_usage_day_idx
  ON ai_commentary_usage(day);

CREATE TABLE IF NOT EXISTS telegram_bot_users (
  telegram_user_id VARCHAR(20) PRIMARY KEY CHECK (telegram_user_id ~ '^[0-9]+$'),
  language VARCHAR(2) NOT NULL CHECK (language IN ('uz', 'ru', 'en')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Telegram's own id of an uploaded clip: the bot can send it again at once.
ALTER TABLE telegram_video_deliveries
  ADD COLUMN IF NOT EXISTS telegram_file_id TEXT;
