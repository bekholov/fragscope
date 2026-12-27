-- The person decides before each clip whether their teammates are heard.
ALTER TABLE highlight_render_jobs
  ADD COLUMN IF NOT EXISTS with_voices BOOLEAN NOT NULL DEFAULT FALSE;
