-- ============================================================================
-- PhysioFlow — 0012_billing.sql
-- Remember a per-day charge on each patient (used by the period/billing report).
-- ============================================================================

alter table public.patients
  add column if not exists day_rate numeric;
