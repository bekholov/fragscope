ALTER TABLE highlight_jobs
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS highlight_jobs_id_user_idx
  ON highlight_jobs(id, user_id);

CREATE UNIQUE INDEX IF NOT EXISTS faceit_demo_acquisitions_id_user_idx
  ON faceit_demo_acquisitions(id, user_id);

CREATE INDEX IF NOT EXISTS highlight_jobs_processing_lease_idx
  ON highlight_jobs(status, lease_expires_at, next_run_at)
  WHERE status IN ('queued', 'processing');

CREATE TABLE IF NOT EXISTS faceit_demo_parses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  highlight_job_id UUID NOT NULL,
  acquisition_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  demo_sha256 CHAR(64) NOT NULL CHECK (demo_sha256 ~ '^[0-9a-f]{64}$'),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  parser_name VARCHAR(64) NOT NULL,
  parser_version VARCHAR(32) NOT NULL,
  map_name VARCHAR(128),
  tick_rate SMALLINT NOT NULL CHECK (tick_rate > 0),
  round_count INTEGER NOT NULL DEFAULT 0 CHECK (round_count >= 0),
  kill_count INTEGER NOT NULL DEFAULT 0 CHECK (kill_count >= 0),
  parsed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (highlight_job_id),
  UNIQUE (acquisition_id),
  UNIQUE (id, user_id),
  FOREIGN KEY (highlight_job_id, user_id)
    REFERENCES highlight_jobs(id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (acquisition_id, user_id)
    REFERENCES faceit_demo_acquisitions(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS faceit_demo_parses_user_idx
  ON faceit_demo_parses(user_id, parsed_at DESC);

CREATE TABLE IF NOT EXISTS faceit_demo_players (
  parse_id UUID NOT NULL REFERENCES faceit_demo_parses(id) ON DELETE CASCADE,
  steam_id VARCHAR(20) NOT NULL CHECK (steam_id ~ '^[0-9]{17}$'),
  player_name VARCHAR(128),
  team_number SMALLINT CHECK (team_number IS NULL OR team_number IN (2, 3)),
  PRIMARY KEY (parse_id, steam_id)
);

CREATE TABLE IF NOT EXISTS faceit_demo_rounds (
  parse_id UUID NOT NULL REFERENCES faceit_demo_parses(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number > 0),
  start_tick BIGINT NOT NULL CHECK (start_tick >= 0),
  end_tick BIGINT CHECK (end_tick IS NULL OR end_tick >= start_tick),
  winner_team VARCHAR(16)
    CHECK (winner_team IS NULL OR winner_team IN ('CT', 'TERRORIST')),
  PRIMARY KEY (parse_id, round_number)
);

CREATE TABLE IF NOT EXISTS faceit_demo_kill_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parse_id UUID NOT NULL REFERENCES faceit_demo_parses(id) ON DELETE CASCADE,
  event_index INTEGER NOT NULL CHECK (event_index >= 0),
  round_number INTEGER,
  tick BIGINT NOT NULL CHECK (tick >= 0),
  timestamp_ms BIGINT NOT NULL CHECK (timestamp_ms >= 0),
  killer_steam_id VARCHAR(20),
  victim_steam_id VARCHAR(20),
  assister_steam_id VARCHAR(20),
  killer_team VARCHAR(16)
    CHECK (killer_team IS NULL OR killer_team IN ('CT', 'TERRORIST')),
  victim_team VARCHAR(16)
    CHECK (victim_team IS NULL OR victim_team IN ('CT', 'TERRORIST')),
  weapon VARCHAR(64),
  is_headshot BOOLEAN,
  UNIQUE (parse_id, event_index),
  FOREIGN KEY (parse_id, round_number)
    REFERENCES faceit_demo_rounds(parse_id, round_number),
  FOREIGN KEY (parse_id, killer_steam_id)
    REFERENCES faceit_demo_players(parse_id, steam_id),
  FOREIGN KEY (parse_id, victim_steam_id)
    REFERENCES faceit_demo_players(parse_id, steam_id),
  FOREIGN KEY (parse_id, assister_steam_id)
    REFERENCES faceit_demo_players(parse_id, steam_id)
);

CREATE INDEX IF NOT EXISTS faceit_demo_kill_events_round_idx
  ON faceit_demo_kill_events(parse_id, round_number, tick);

CREATE TABLE IF NOT EXISTS faceit_demo_moments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parse_id UUID NOT NULL REFERENCES faceit_demo_parses(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL,
  moment_key VARCHAR(160) NOT NULL,
  moment_type VARCHAR(32) NOT NULL CHECK (moment_type IN (
    'double_kill', 'triple_kill', 'quad_kill', 'ace',
    'awp_multi_kill', 'ak47_multi_kill', 'headshot_streak',
    'clutch_1v1', 'clutch_1v2', 'clutch_1v3', 'clutch_1v4', 'clutch_1v5'
  )),
  player_steam_id VARCHAR(20) NOT NULL,
  weapon VARCHAR(64),
  kill_count SMALLINT NOT NULL CHECK (kill_count > 0),
  headshot_count SMALLINT NOT NULL CHECK (headshot_count >= 0),
  tick BIGINT NOT NULL CHECK (tick >= 0),
  timestamp_ms BIGINT NOT NULL CHECK (timestamp_ms >= 0),
  detection_status VARCHAR(16) NOT NULL DEFAULT 'detected'
    CHECK (detection_status = 'detected'),
  UNIQUE (parse_id, moment_key),
  FOREIGN KEY (parse_id, round_number)
    REFERENCES faceit_demo_rounds(parse_id, round_number),
  FOREIGN KEY (parse_id, player_steam_id)
    REFERENCES faceit_demo_players(parse_id, steam_id)
);

CREATE INDEX IF NOT EXISTS faceit_demo_moments_parse_time_idx
  ON faceit_demo_moments(parse_id, timestamp_ms);

CREATE INDEX IF NOT EXISTS faceit_demo_moments_type_idx
  ON faceit_demo_moments(moment_type, parse_id);
