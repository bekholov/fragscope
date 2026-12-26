-- Teammates saved: an enemy who had just hit them was killed in time.
CREATE TABLE IF NOT EXISTS faceit_demo_saves (
  parse_id UUID NOT NULL REFERENCES faceit_demo_parses(id) ON DELETE CASCADE,
  event_index INTEGER NOT NULL CHECK (event_index >= 0),
  saver_steam_id VARCHAR(17) NOT NULL,
  saved_steam_id VARCHAR(17) NOT NULL,
  round_number INTEGER NOT NULL CHECK (round_number > 0),
  health_left SMALLINT NOT NULL CHECK (health_left > 0),
  reaction_ms INTEGER NOT NULL CHECK (reaction_ms >= 0),
  PRIMARY KEY (parse_id, event_index, saved_steam_id)
);

-- Matches analysed earlier were not looked at, which is not the same as no saves.
ALTER TABLE faceit_demo_parses
  ADD COLUMN IF NOT EXISTS saves_known BOOLEAN NOT NULL DEFAULT FALSE;
