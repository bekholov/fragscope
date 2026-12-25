-- When each background program was last alive, so the owner sees what stopped.
CREATE TABLE IF NOT EXISTS service_heartbeats (
  name VARCHAR(32) PRIMARY KEY,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Set once the owner was told that it stopped.
  alerted_at TIMESTAMPTZ
);

-- Parts of the site the owner turned off. A missing row means on.
CREATE TABLE IF NOT EXISTS site_switches (
  name VARCHAR(32) PRIMARY KEY,
  enabled BOOLEAN NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One message shown to everyone on the site.
CREATE TABLE IF NOT EXISTS site_notice (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL,
  uz TEXT NOT NULL,
  ru TEXT NOT NULL,
  en TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_actions (
  id BIGSERIAL PRIMARY KEY,
  admin_id VARCHAR(20) NOT NULL,
  action VARCHAR(32) NOT NULL,
  subject VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- A problem the owner has dealt with. It comes back if it happens again.
CREATE TABLE IF NOT EXISTS admin_hidden_problems (
  kind VARCHAR(16) NOT NULL,
  target_id UUID NOT NULL,
  hidden_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (kind, target_id)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;

ALTER TABLE user_monthly_usage
  ADD COLUMN IF NOT EXISTS bonus_highlights INTEGER NOT NULL DEFAULT 0
    CHECK (bonus_highlights >= 0);
