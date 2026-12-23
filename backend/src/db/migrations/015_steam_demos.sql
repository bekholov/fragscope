ALTER TABLE highlight_jobs
  DROP CONSTRAINT IF EXISTS highlight_jobs_source_provider_check;
ALTER TABLE highlight_jobs
  ADD CONSTRAINT highlight_jobs_source_provider_check
    CHECK (source_provider IN ('faceit', 'steam'));

ALTER TABLE highlight_render_jobs
  DROP CONSTRAINT IF EXISTS highlight_render_jobs_source_provider_check;
ALTER TABLE highlight_render_jobs
  ADD CONSTRAINT highlight_render_jobs_source_provider_check
    CHECK (source_provider IN ('faceit', 'steam'));

ALTER TABLE highlight_videos
  DROP CONSTRAINT IF EXISTS highlight_videos_source_provider_check;
ALTER TABLE highlight_videos
  ADD CONSTRAINT highlight_videos_source_provider_check
    CHECK (source_provider IN ('faceit', 'steam'));
