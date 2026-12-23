CREATE TABLE IF NOT EXISTS faceit_demo_acquisitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  provider_match_id VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'downloading', 'validating', 'downloaded', 'unavailable', 'failed', 'expired')),
  storage_id UUID UNIQUE,
  file_size_bytes BIGINT CHECK (file_size_bytes IS NULL OR file_size_bytes > 0),
  sha256 CHAR(64) CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 4 CHECK (max_attempts > 0),
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  lease_expires_at TIMESTAMPTZ,
  locked_by VARCHAR(128),
  error_code VARCHAR(64),
  download_started_at TIMESTAMPTZ,
  downloaded_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, match_id),
  CHECK (
    status <> 'downloaded' OR (
      storage_id IS NOT NULL
      AND file_size_bytes IS NOT NULL
      AND sha256 IS NOT NULL
      AND downloaded_at IS NOT NULL
      AND expires_at IS NOT NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS faceit_demo_acquisitions_queue_idx
  ON faceit_demo_acquisitions(status, next_run_at, created_at)
  WHERE status IN ('queued', 'downloading', 'validating');

CREATE INDEX IF NOT EXISTS faceit_demo_acquisitions_user_idx
  ON faceit_demo_acquisitions(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS faceit_demo_acquisitions_expiry_idx
  ON faceit_demo_acquisitions(expires_at)
  WHERE status = 'downloaded';
