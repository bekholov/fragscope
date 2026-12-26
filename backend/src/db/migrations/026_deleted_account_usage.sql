-- Clips a deleted account made this month, so that deleting and signing up
-- again does not give a new monthly limit. The account itself cannot be read
-- from the hash. Rows of past months are removed.
CREATE TABLE IF NOT EXISTS deleted_account_usage (
  account_hash CHAR(64) PRIMARY KEY CHECK (account_hash ~ '^[0-9a-f]{64}$'),
  period_start DATE NOT NULL,
  completed_highlights INTEGER NOT NULL CHECK (completed_highlights > 0)
);
