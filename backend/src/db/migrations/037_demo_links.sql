-- A demo can also come by the short-lived download link FACEIT gives a player.
-- Its size is not known beforehand and it is not kept in parts.
ALTER TABLE demo_uploads ALTER COLUMN byte_size DROP NOT NULL;
ALTER TABLE demo_uploads ALTER COLUMN part_count DROP NOT NULL;
-- Opens the file for anyone who has it, so it is removed when the work ends.
ALTER TABLE demo_uploads ADD COLUMN IF NOT EXISTS source_url TEXT;
ALTER TABLE demo_uploads ADD COLUMN IF NOT EXISTS downloaded_bytes BIGINT;
