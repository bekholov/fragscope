-- The person's own weekly newspaper, sent once for each week that had a match.
CREATE TABLE IF NOT EXISTS weekly_papers (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_ends DATE NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, week_ends)
);

ALTER TABLE telegram_bot_users
  ADD COLUMN IF NOT EXISTS paper_enabled BOOLEAN NOT NULL DEFAULT TRUE;
