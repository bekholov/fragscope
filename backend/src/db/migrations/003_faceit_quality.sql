ALTER TABLE match_players
  ADD COLUMN IF NOT EXISTS won BOOLEAN,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

ALTER TABLE matches
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sync_error TEXT;

ALTER TABLE faceit_profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS steam_id VARCHAR(32),
  ADD COLUMN IF NOT EXISTS public_profile BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

ALTER TABLE provider_accounts
  ADD COLUMN IF NOT EXISTS linkage_status VARCHAR(32) NOT NULL DEFAULT 'unverified';

CREATE INDEX IF NOT EXISTS faceit_profiles_nickname_idx
  ON faceit_profiles(nickname);

CREATE INDEX IF NOT EXISTS matches_finished_at_idx
  ON matches(provider, finished_at DESC);

CREATE INDEX IF NOT EXISTS player_statistics_calculated_at_idx
  ON player_statistics(provider, provider_player_id, calculated_at DESC);

CREATE INDEX IF NOT EXISTS map_statistics_lookup_idx
  ON map_statistics(provider, provider_player_id, period, map);
