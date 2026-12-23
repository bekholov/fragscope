CREATE TABLE IF NOT EXISTS highlight_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  source_provider VARCHAR(32) NOT NULL DEFAULT 'faceit'
    CHECK (source_provider = 'faceit'),
  provider_match_id VARCHAR(255) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'blocked', 'cancelled')),
  stage VARCHAR(24) NOT NULL DEFAULT 'preparing'
    CHECK (stage IN ('preparing', 'downloading', 'parsing', 'detecting', 'rendering', 'publishing')),
  progress SMALLINT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  locked_by VARCHAR(128),
  error_code VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE (user_id, match_id)
);

CREATE INDEX IF NOT EXISTS highlight_jobs_user_created_idx
  ON highlight_jobs(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS highlight_jobs_queue_idx
  ON highlight_jobs(status, next_run_at, created_at)
  WHERE status IN ('queued', 'processing');
