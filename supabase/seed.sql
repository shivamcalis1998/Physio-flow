-- ============================================================================
-- PhysioFlow — seed.sql
-- Exercise categories + a starter exercise library. Safe to run repeatedly.
-- Does NOT create the admin account (that is done by scripts/bootstrap-admin).
-- ============================================================================

insert into public.exercise_categories (id, name, sort) values
  ('knee_rehab',        'Knee Rehabilitation', 10),
  ('tkr_rehab',         'TKR Rehabilitation', 20),
  ('hip_rehab',         'Hip Rehabilitation', 30),
  ('shoulder_rehab',    'Shoulder Rehabilitation', 40),
  ('cervical_rehab',    'Cervical Rehabilitation', 50),
  ('lumbar_rehab',      'Lumbar Rehabilitation', 60),
  ('back_pain',         'Back Pain', 70),
  ('ankle_foot',        'Ankle & Foot Rehabilitation', 80),
  ('post_op',           'Post-operative Rehabilitation', 90),
  ('paralysis',         'Paralysis Rehabilitation', 100),
  ('neuro',             'Neurological Rehabilitation', 110),
  ('balance',           'Balance & Coordination', 120),
  ('strengthening',     'Strengthening', 130),
  ('stretching',        'Stretching', 140),
  ('mobility',          'Mobility', 150),
  ('gait',              'Gait Training', 160),
  ('posture',           'Posture Correction', 170),
  ('core',              'Core Strengthening', 180)
on conflict (id) do update set name = excluded.name, sort = excluded.sort;

-- Starter exercises (is_custom = false marks them as the built-in library).
insert into public.exercise_library
  (name, category, description, instructions, target_muscles, starting_position,
   default_sets, default_reps, default_duration, default_frequency, precautions, difficulty, is_custom)
values
  ('Quadriceps Sets (Static Quads)', 'knee_rehab',
   'Isometric strengthening of the quadriceps without moving the knee joint.',
   E'1. Sit or lie with the leg straight.\n2. Tighten the thigh muscle, pushing the back of the knee down.\n3. Hold 5 seconds, then relax.',
   'Quadriceps', 'Long sitting / supine, knee extended',
   3, 10, '5 sec hold', '2–3x daily', 'Stop if sharp pain. Avoid breath-holding.', 'beginner', false),

  ('Straight Leg Raise', 'knee_rehab',
   'Strengthens the quadriceps and hip flexors while protecting the knee.',
   E'1. Lie on your back, one knee bent, the other straight.\n2. Tighten the thigh and lift the straight leg to ~45°.\n3. Hold 3 sec and lower slowly.',
   'Quadriceps, Hip flexors', 'Supine, one knee bent',
   3, 10, NULL, 'Daily', 'Keep the knee locked straight throughout.', 'beginner', false),

  ('Heel Slides', 'tkr_rehab',
   'Restores knee flexion range of motion after total knee replacement.',
   E'1. Lie on your back.\n2. Slowly slide the heel toward the buttock, bending the knee.\n3. Hold briefly and slide back.',
   'Hamstrings, Quadriceps', 'Supine',
   2, 10, NULL, '2x daily', 'Move within a comfortable range; no forcing.', 'beginner', false),

  ('Clamshells', 'hip_rehab',
   'Activates the gluteus medius for hip stability.',
   E'1. Lie on your side, knees bent ~45°.\n2. Keep feet together and lift the top knee.\n3. Lower slowly with control.',
   'Gluteus medius', 'Side-lying, knees bent',
   3, 12, NULL, 'Daily', 'Avoid rolling the pelvis backward.', 'beginner', false),

  ('Pendulum Exercise', 'shoulder_rehab',
   'Gentle passive mobilisation for the shoulder.',
   E'1. Lean forward supporting yourself with the good arm.\n2. Let the affected arm hang.\n3. Gently swing in small circles and side-to-side.',
   'Rotator cuff (passive)', 'Standing, trunk flexed',
   1, 10, '1–2 min', '2–3x daily', 'Keep movements small and relaxed.', 'beginner', false),

  ('Chin Tucks', 'cervical_rehab',
   'Deep neck flexor activation and posture correction.',
   E'1. Sit tall.\n2. Draw the chin straight back (make a double chin).\n3. Hold 5 sec and release.',
   'Deep cervical flexors', 'Sitting upright',
   3, 10, '5 sec hold', 'Daily', 'Move gently; avoid dizziness.', 'beginner', false),

  ('Pelvic Tilts', 'lumbar_rehab',
   'Mobilises the lumbar spine and engages the core.',
   E'1. Lie on your back, knees bent.\n2. Flatten the low back by tilting the pelvis.\n3. Hold 5 sec and relax.',
   'Abdominals, Lumbar erectors', 'Supine, knees bent',
   3, 10, '5 sec hold', 'Daily', 'Keep movement pain-free.', 'beginner', false),

  ('Cat–Camel', 'back_pain',
   'Spinal mobility exercise through flexion and extension.',
   E'1. On hands and knees.\n2. Arch the back up (cat), then let it sag (camel).\n3. Move slowly between positions.',
   'Spinal erectors, Abdominals', 'Quadruped',
   2, 10, NULL, 'Daily', 'Avoid end-range if painful.', 'beginner', false),

  ('Ankle Pumps', 'ankle_foot',
   'Improves circulation and ankle mobility.',
   E'1. Point the toes away, then pull them up toward you.\n2. Repeat rhythmically.',
   'Gastrocnemius, Tibialis anterior', 'Sitting or supine',
   3, 20, NULL, 'Hourly if swollen', 'None.', 'beginner', false),

  ('Single-Leg Balance', 'balance',
   'Improves proprioception and standing balance.',
   E'1. Stand near a support.\n2. Lift one foot slightly off the floor.\n3. Hold, keeping the standing knee soft.',
   'Ankle stabilisers, Hip', 'Standing',
   3, 1, '20–30 sec', 'Daily', 'Stay near a wall or chair for safety.', 'intermediate', false),

  ('Bridging', 'core',
   'Strengthens glutes and the posterior chain.',
   E'1. Lie on your back, knees bent.\n2. Lift the hips to form a straight line.\n3. Hold 3 sec and lower.',
   'Gluteus maximus, Hamstrings, Core', 'Supine, knees bent',
   3, 12, NULL, 'Daily', 'Avoid over-arching the low back.', 'beginner', false),

  ('Hamstring Stretch', 'stretching',
   'Lengthens the hamstrings to improve flexibility.',
   E'1. Sit with one leg extended.\n2. Reach gently toward the toes.\n3. Hold the stretch without bouncing.',
   'Hamstrings', 'Long sitting',
   2, 1, '30 sec hold', 'Daily', 'Stretch to mild tension, not pain.', 'beginner', false),

  ('Heel-to-Toe Walking', 'gait',
   'Gait and balance training for a stable walking pattern.',
   E'1. Walk in a straight line placing the heel directly in front of the opposite toe.\n2. Use a wall for support if needed.',
   'Lower limb, Core', 'Standing',
   3, 10, NULL, 'Daily', 'Practise beside a wall.', 'intermediate', false)
on conflict do nothing;
