-- A demo a person sends from the website, in parts. The parts are kept outside
-- the database until the parser worker puts them together.
CREATE TABLE IF NOT EXISTS demo_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  byte_size BIGINT NOT NULL CHECK (byte_size > 0),
  part_count INTEGER NOT NULL CHECK (part_count > 0),
  received_parts INTEGER[] NOT NULL DEFAULT '{}',
  status VARCHAR(16) NOT NULL DEFAULT 'uploading'
    CHECK (status IN ('uploading', 'queued', 'processing', 'completed', 'failed')),
  error_code VARCHAR(64),
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_expires_at TIMESTAMPTZ,
  -- Set while the parts still take up space.
  has_parts BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS demo_uploads_one_active
  ON demo_uploads (user_id)
  WHERE status IN ('uploading', 'queued', 'processing');

CREATE INDEX IF NOT EXISTS demo_uploads_by_user
  ON demo_uploads (user_id, created_at DESC);
