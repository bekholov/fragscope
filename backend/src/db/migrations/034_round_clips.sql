-- A round the player picks by hand may hold a single kill.
ALTER TABLE faceit_demo_moments
  DROP CONSTRAINT IF EXISTS faceit_demo_moments_moment_type_check;
ALTER TABLE faceit_demo_moments
  ADD CONSTRAINT faceit_demo_moments_moment_type_check CHECK (moment_type IN (
    'single_kill', 'double_kill', 'triple_kill', 'quad_kill', 'ace',
    'awp_multi_kill', 'ak47_multi_kill', 'headshot_streak',
    'clutch_1v1', 'clutch_1v2', 'clutch_1v3', 'clutch_1v4', 'clutch_1v5',
    'noscope', 'blind_kill', 'wallbang', 'smoke_kill'
  ));
