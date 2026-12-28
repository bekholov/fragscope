-- Nishon Plus. Nothing changes until the owner turns the "plus" switch on:
-- until then every plan keeps its monthly clips and its old storage.

-- With the switch on, a plan with a window gives `window_clips` clips every
-- `window_days` days. Plans without one keep counting by the month.
ALTER TABLE subscription_plans
  ADD COLUMN IF NOT EXISTS window_days SMALLINT CHECK (window_days BETWEEN 1 AND 31),
  ADD COLUMN IF NOT EXISTS window_clips INTEGER CHECK (window_clips > 0),
  ADD COLUMN IF NOT EXISTS window_storage_bytes BIGINT CHECK (window_storage_bytes > 0);

ALTER TABLE subscription_plans
  DROP CONSTRAINT IF EXISTS subscription_plans_window_check;
ALTER TABLE subscription_plans
  ADD CONSTRAINT subscription_plans_window_check
    CHECK (num_nonnulls(window_days, window_clips, window_storage_bytes) IN (0, 3));

UPDATE subscription_plans
SET window_days = 2, window_clips = 1, window_storage_bytes = 500000000, updated_at = NOW()
WHERE plan_code = 'free';

INSERT INTO subscription_plans (
  plan_code, display_name, monthly_highlight_limit, max_storage_bytes,
  max_concurrent_renders, window_days, window_clips, window_storage_bytes
) VALUES ('plus', 'Plus', 300, 15000000000, 1, 1, 10, 15000000000)
ON CONFLICT (plan_code) DO NOTHING;

-- After Plus ends, clips above the free storage stay until this day.
ALTER TABLE user_subscriptions
  ADD COLUMN IF NOT EXISTS storage_grace_until TIMESTAMPTZ;

-- Clips taken from the plan on each day in Tashkent; bonus clips are not here.
CREATE TABLE IF NOT EXISTS user_clip_days (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  clips INTEGER NOT NULL DEFAULT 0 CHECK (clips >= 0),
  PRIMARY KEY (user_id, day)
);

ALTER TABLE user_monthly_usage
  ADD COLUMN IF NOT EXISTS bonus_used INTEGER NOT NULL DEFAULT 0 CHECK (bonus_used >= 0);

-- Where the clip was taken from, so that a failed one goes back there.
ALTER TABLE highlight_render_jobs
  ADD COLUMN IF NOT EXISTS quota_day DATE,
  ADD COLUMN IF NOT EXISTS bonus_clips SMALLINT NOT NULL DEFAULT 0
    CHECK (bonus_clips BETWEEN 0 AND 2);

ALTER TABLE deleted_account_usage
  ADD COLUMN IF NOT EXISTS clip_day DATE,
  ADD COLUMN IF NOT EXISTS day_clips INTEGER CHECK (day_clips >= 0);

-- A clip its owner marked is never deleted to make room.
ALTER TABLE highlight_videos
  ADD COLUMN IF NOT EXISTS is_kept BOOLEAN NOT NULL DEFAULT FALSE;

-- What the person was last told about their storage.
ALTER TABLE user_video_storage_usage
  ADD COLUMN IF NOT EXISTS warned_about VARCHAR(8)
    CHECK (warned_about IN ('grace', 'full', 'kept'));

INSERT INTO site_switches (name, enabled) VALUES ('plus', FALSE)
ON CONFLICT (name) DO NOTHING;
