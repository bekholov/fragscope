-- Qoplon's advice: the drill a player is on. One at a time; finished ones stay.
CREATE TABLE IF NOT EXISTS coach_drills (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL
    CHECK (kind IN ('together', 'opening', 'headshot', 'damage', 'useful')),
  goal INTEGER NOT NULL CHECK (goal >= 0),
  -- The usual number before the drill, to show what changed.
  before_value INTEGER,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS coach_drills_active_idx
  ON coach_drills(user_id) WHERE finished_at IS NULL;
CREATE INDEX IF NOT EXISTS coach_drills_user_idx ON coach_drills(user_id, id DESC);
