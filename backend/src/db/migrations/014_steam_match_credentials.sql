CREATE TABLE IF NOT EXISTS steam_match_credentials (
  provider_account_id UUID PRIMARY KEY
    REFERENCES provider_accounts(id) ON DELETE CASCADE,
  ciphertext BYTEA NOT NULL,
  iv BYTEA NOT NULL CHECK (octet_length(iv) = 12),
  auth_tag BYTEA NOT NULL CHECK (octet_length(auth_tag) = 16),
  encryption_version SMALLINT NOT NULL DEFAULT 1
    CHECK (encryption_version = 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
