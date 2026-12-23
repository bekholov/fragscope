CREATE TABLE IF NOT EXISTS telegram_link_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash CHAR(64) NOT NULL UNIQUE
    CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS telegram_link_codes_user_idx
  ON telegram_link_codes(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS telegram_link_attempts (
  telegram_user_id VARCHAR(20) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  blocked_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS telegram_bot_state (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  update_offset BIGINT NOT NULL DEFAULT 0 CHECK (update_offset >= 0)
);

INSERT INTO telegram_bot_state (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;
