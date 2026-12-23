CREATE TABLE IF NOT EXISTS steam_cs2_statistics (
  steam_id VARCHAR(32) PRIMARY KEY,
  statistics JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
