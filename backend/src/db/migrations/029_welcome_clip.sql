-- One gift clip for everyone who finishes signing up. The row outlives the
-- account, so deleting it and signing up again does not give a second gift.
-- The Steam account cannot be read from the hash.
CREATE TABLE IF NOT EXISTS welcome_clips (
  account_hash CHAR(64) PRIMARY KEY CHECK (account_hash ~ '^[0-9a-f]{64}$'),
  given_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
