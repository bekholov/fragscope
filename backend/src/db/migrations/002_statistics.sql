CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(32) NOT NULL,
  provider_match_id VARCHAR(255) NOT NULL,
  mode VARCHAR(64),
  map VARCHAR(128),
  status VARCHAR(32),
  region VARCHAR(64),
  competition_name VARCHAR(255),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  result VARCHAR(64),
  score JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_match JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, provider_match_id)
);

CREATE INDEX IF NOT EXISTS matches_provider_finished_idx
  ON matches(provider, finished_at DESC);

CREATE TABLE IF NOT EXISTS match_players (
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL,
  provider_player_id VARCHAR(255) NOT NULL,
  kills INTEGER,
  deaths INTEGER,
  assists INTEGER,
  headshots INTEGER,
  headshot_percentage NUMERIC(6,2),
  kd_ratio NUMERIC(6,2),
  map VARCHAR(128),
  result VARCHAR(64),
  raw_stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(match_id, provider, provider_player_id)
);

CREATE INDEX IF NOT EXISTS match_players_player_idx
  ON match_players(provider, provider_player_id);

CREATE TABLE IF NOT EXISTS player_statistics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(32) NOT NULL,
  provider_player_id VARCHAR(255) NOT NULL,
  period VARCHAR(16) NOT NULL,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  win_rate NUMERIC(6,2),
  kills INTEGER NOT NULL DEFAULT 0,
  deaths INTEGER NOT NULL DEFAULT 0,
  assists INTEGER NOT NULL DEFAULT 0,
  kd_ratio NUMERIC(6,2),
  headshots INTEGER NOT NULL DEFAULT 0,
  headshot_percentage NUMERIC(6,2),
  elo INTEGER,
  level INTEGER,
  recent_form JSONB NOT NULL DEFAULT '[]'::jsonb,
  trend NUMERIC(8,2),
  raw_statistics JSONB NOT NULL DEFAULT '{}'::jsonb,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, provider_player_id, period)
);

CREATE TABLE IF NOT EXISTS map_statistics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider VARCHAR(32) NOT NULL,
  provider_player_id VARCHAR(255) NOT NULL,
  period VARCHAR(16) NOT NULL,
  map VARCHAR(128) NOT NULL,
  matches INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  win_rate NUMERIC(6,2),
  kd_ratio NUMERIC(6,2),
  headshot_percentage NUMERIC(6,2),
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, provider_player_id, period, map)
);

CREATE TABLE IF NOT EXISTS provider_sync_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'idle',
  last_synced_at TIMESTAMPTZ,
  next_sync_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  stale_after_seconds INTEGER NOT NULL DEFAULT 900,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, provider)
);
