-- ============================================================================
-- PhysioFlow — 0024_body_map_structures.sql
-- Let a body-map point reference a specific anatomical structure (from the
-- Anatomy Explorer), not just a region — so a patient's exact affected muscle /
-- bone / joint can be highlighted on the 3D model and shown in the portal.
-- ============================================================================

alter table public.body_map_points
  add column if not exists structure_id   text,
  add column if not exists structure_name text;
