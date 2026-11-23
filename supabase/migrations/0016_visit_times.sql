-- ============================================================================
-- PhysioFlow — 0016_visit_times.sql
-- Record the actual visit timing (start/end clock time) on a completed program
-- day. Shown to the patient in their day-by-day history and on the billing
-- report. Both are optional; a day can still be marked without times.
-- ============================================================================

alter table public.program_days
  add column if not exists started_at time,
  add column if not exists ended_at   time;
