-- Totals of one match, counted from the demo. Matches parsed earlier have none.
ALTER TABLE faceit_demo_players
  ADD COLUMN IF NOT EXISTS kills INTEGER CHECK (kills >= 0),
  ADD COLUMN IF NOT EXISTS deaths INTEGER CHECK (deaths >= 0),
  ADD COLUMN IF NOT EXISTS damage INTEGER CHECK (damage >= 0),
  ADD COLUMN IF NOT EXISTS rounds_won INTEGER CHECK (rounds_won >= 0);

ALTER TABLE faceit_demo_moments
  DROP CONSTRAINT IF EXISTS faceit_demo_moments_moment_type_check;
ALTER TABLE faceit_demo_moments
  ADD CONSTRAINT faceit_demo_moments_moment_type_check CHECK (moment_type IN (
    'double_kill', 'triple_kill', 'quad_kill', 'ace',
    'awp_multi_kill', 'ak47_multi_kill', 'headshot_streak',
    'clutch_1v1', 'clutch_1v2', 'clutch_1v3', 'clutch_1v4', 'clutch_1v5',
    'noscope', 'blind_kill', 'wallbang', 'smoke_kill'
  ));

-- One message about each analysed match, sent by the Telegram worker.
CREATE TABLE IF NOT EXISTS telegram_match_reports (
  highlight_job_id UUID PRIMARY KEY REFERENCES highlight_jobs(id) ON DELETE CASCADE,
  clip_state VARCHAR(16) NOT NULL
    CHECK (clip_state IN ('recording', 'limit', 'pick', 'none')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS telegram_match_reports_waiting_idx
  ON telegram_match_reports(next_attempt_at)
  WHERE finished_at IS NULL;
