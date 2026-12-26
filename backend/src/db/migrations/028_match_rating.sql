-- Counted from the demo for KAST and the rating. Matches parsed earlier have none.
ALTER TABLE faceit_demo_players
  ADD COLUMN IF NOT EXISTS assists INTEGER CHECK (assists >= 0),
  ADD COLUMN IF NOT EXISTS kast_rounds INTEGER CHECK (kast_rounds >= 0);
