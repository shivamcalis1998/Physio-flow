-- ============================================================================
-- PhysioFlow — 0025_body_map_conditions.sql
-- Record the condition/diagnosis per marked structure on a body-map point
-- (e.g. tendinitis, sprain, osteoarthritis). pain_type (from 0023) holds the
-- pain quality (sharp/dull/…), pain_score the 0–10 level.
-- ============================================================================

alter table public.body_map_points
  add column if not exists condition text;
