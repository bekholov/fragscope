ALTER TABLE faceit_demo_parses
  ALTER COLUMN tick_rate DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS total_ticks BIGINT
    CHECK (total_ticks IS NULL OR total_ticks > 0);

ALTER TABLE faceit_demo_kill_events
  ALTER COLUMN timestamp_ms DROP NOT NULL;

ALTER TABLE faceit_demo_moments
  ALTER COLUMN timestamp_ms DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS clip_start_tick BIGINT
    CHECK (clip_start_tick IS NULL OR clip_start_tick >= 0),
  ADD COLUMN IF NOT EXISTS clip_end_tick BIGINT
    CHECK (clip_end_tick IS NULL OR clip_end_tick >= 0),
  ADD COLUMN IF NOT EXISTS clip_start_ms BIGINT
    CHECK (clip_start_ms IS NULL OR clip_start_ms >= 0),
  ADD COLUMN IF NOT EXISTS clip_end_ms BIGINT
    CHECK (clip_end_ms IS NULL OR clip_end_ms >= 0);

ALTER TABLE faceit_demo_moments
  DROP CONSTRAINT IF EXISTS faceit_demo_moments_kill_count_check;

ALTER TABLE faceit_demo_moments
  ADD CONSTRAINT faceit_demo_moments_kill_count_check CHECK (kill_count >= 0);

CREATE UNIQUE INDEX IF NOT EXISTS faceit_demo_moments_id_parse_idx
  ON faceit_demo_moments(id, parse_id);

CREATE TABLE IF NOT EXISTS faceit_demo_moment_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  moment_id UUID NOT NULL,
  parse_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scoring_version VARCHAR(32) NOT NULL,
  score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
  factors JSONB NOT NULL,
  weights JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (moment_id, scoring_version),
  UNIQUE (id, user_id),
  FOREIGN KEY (moment_id, parse_id)
    REFERENCES faceit_demo_moments(id, parse_id) ON DELETE CASCADE,
  FOREIGN KEY (parse_id, user_id)
    REFERENCES faceit_demo_parses(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS faceit_demo_moment_scores_rank_idx
  ON faceit_demo_moment_scores(user_id, score DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_code VARCHAR(32) NOT NULL UNIQUE,
  display_name VARCHAR(80) NOT NULL,
  monthly_highlight_limit INTEGER NOT NULL CHECK (monthly_highlight_limit >= 0),
  max_storage_bytes BIGINT NOT NULL CHECK (max_storage_bytes >= 0),
  max_concurrent_renders SMALLINT NOT NULL CHECK (max_concurrent_renders >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status VARCHAR(16) NOT NULL CHECK (
    status IN ('active', 'trialing', 'past_due', 'cancelled', 'expired')
  ),
  billing_provider VARCHAR(16) NOT NULL DEFAULT 'manual'
    CHECK (billing_provider IN ('manual', 'stripe')),
  billing_external_id VARCHAR(255),
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (period_end IS NULL OR period_end > period_start)
);

CREATE UNIQUE INDEX IF NOT EXISTS user_subscriptions_provider_id_idx
  ON user_subscriptions(billing_provider, billing_external_id)
  WHERE billing_external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS user_subscriptions_active_user_idx
  ON user_subscriptions(user_id, status, period_end);

CREATE TABLE IF NOT EXISTS user_monthly_usage (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  reserved_highlights INTEGER NOT NULL DEFAULT 0
    CHECK (reserved_highlights >= 0),
  completed_highlights INTEGER NOT NULL DEFAULT 0
    CHECK (completed_highlights >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, period_start)
);

CREATE TABLE IF NOT EXISTS user_video_storage_usage (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  stored_video_bytes BIGINT NOT NULL DEFAULT 0
    CHECK (stored_video_bytes >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS highlight_render_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  highlight_job_id UUID NOT NULL,
  moment_id UUID NOT NULL,
  parse_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_provider VARCHAR(16) NOT NULL DEFAULT 'faceit'
    CHECK (source_provider = 'faceit'),
  status VARCHAR(16) NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'blocked', 'cancelled')),
  stage VARCHAR(16) NOT NULL DEFAULT 'capture'
    CHECK (stage IN ('capture', 'encoding', 'validating', 'publishing')),
  progress SMALLINT NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts > 0),
  next_run_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_at TIMESTAMPTZ,
  lease_expires_at TIMESTAMPTZ,
  locked_by VARCHAR(128),
  error_code VARCHAR(64),
  entitlement_error_code VARCHAR(64),
  entitlement_reserved BOOLEAN NOT NULL DEFAULT FALSE,
  quota_period_start DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE (moment_id),
  UNIQUE (id, user_id, moment_id),
  FOREIGN KEY (highlight_job_id, user_id)
    REFERENCES highlight_jobs(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (moment_id, parse_id)
    REFERENCES faceit_demo_moments(id, parse_id) ON DELETE CASCADE,
  FOREIGN KEY (parse_id, user_id)
    REFERENCES faceit_demo_parses(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS highlight_render_jobs_queue_idx
  ON highlight_render_jobs(status, next_run_at, created_at)
  WHERE status IN ('queued', 'processing');

CREATE INDEX IF NOT EXISTS highlight_render_jobs_user_idx
  ON highlight_render_jobs(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS highlight_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  render_job_id UUID NOT NULL,
  moment_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_provider VARCHAR(16) NOT NULL CHECK (source_provider = 'faceit'),
  storage_id UUID NOT NULL UNIQUE,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  sha256 CHAR(64) NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
  width SMALLINT NOT NULL CHECK (width > 0),
  height SMALLINT NOT NULL CHECK (height > 0),
  video_codec VARCHAR(32) NOT NULL CHECK (video_codec <> ''),
  audio_codec VARCHAR(32),
  capture_adapter_version VARCHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (render_job_id),
  UNIQUE (id, user_id),
  FOREIGN KEY (render_job_id, user_id, moment_id)
    REFERENCES highlight_render_jobs(id, user_id, moment_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS highlight_videos_user_created_idx
  ON highlight_videos(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION require_video_before_render_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'completed' AND NOT EXISTS (
    SELECT 1
    FROM highlight_videos video
    WHERE video.render_job_id = NEW.id
      AND video.user_id = NEW.user_id
      AND video.moment_id = NEW.moment_id
      AND video.file_size_bytes > 0
  ) THEN
    RAISE EXCEPTION 'render job cannot complete without a validated video record';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS highlight_render_job_requires_video
  ON highlight_render_jobs;

CREATE TRIGGER highlight_render_job_requires_video
  BEFORE UPDATE OF status ON highlight_render_jobs
  FOR EACH ROW
  EXECUTE FUNCTION require_video_before_render_completion();

CREATE OR REPLACE FUNCTION require_videos_before_highlight_completion()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'completed' AND (
    NOT EXISTS (
      SELECT 1
      FROM highlight_render_jobs render_job
      WHERE render_job.highlight_job_id = NEW.id
        AND render_job.user_id = NEW.user_id
    )
    OR EXISTS (
      SELECT 1
      FROM highlight_render_jobs render_job
      LEFT JOIN highlight_videos video
        ON video.render_job_id = render_job.id
       AND video.user_id = render_job.user_id
      WHERE render_job.highlight_job_id = NEW.id
        AND render_job.user_id = NEW.user_id
        AND (render_job.status <> 'completed' OR video.id IS NULL)
    )
  ) THEN
    RAISE EXCEPTION 'highlight job cannot complete before all videos are validated';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS highlight_job_requires_all_videos
  ON highlight_jobs;

CREATE TRIGGER highlight_job_requires_all_videos
  BEFORE UPDATE OF status ON highlight_jobs
  FOR EACH ROW
  EXECUTE FUNCTION require_videos_before_highlight_completion();
