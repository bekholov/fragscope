ALTER TABLE steam_match_credentials
  ADD COLUMN IF NOT EXISTS next_sync_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sync_error_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS sync_failures INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_by VARCHAR(128),
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS steam_match_credentials_sync_idx
  ON steam_match_credentials(next_sync_at);
