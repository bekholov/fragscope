-- A friend who signs up with someone's link and has a match analysed brings
-- that person extra clips.
CREATE TABLE IF NOT EXISTS invite_codes (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code VARCHAR(8) NOT NULL UNIQUE CHECK (code ~ '^[a-z2-9]{8}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_invites (
  friend_user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  inviter_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rewarded_at TIMESTAMPTZ,
  told_at TIMESTAMPTZ,
  CHECK (friend_user_id <> inviter_user_id)
);

CREATE INDEX IF NOT EXISTS user_invites_inviter_idx
  ON user_invites (inviter_user_id);

-- Outlives the friend's account, so one Steam account counts only once.
-- The Steam account cannot be read from the hash.
CREATE TABLE IF NOT EXISTS invite_rewards (
  account_hash CHAR(64) PRIMARY KEY CHECK (account_hash ~ '^[0-9a-f]{64}$'),
  inviter_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  given_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS invite_rewards_inviter_idx
  ON invite_rewards (inviter_user_id, given_at);
