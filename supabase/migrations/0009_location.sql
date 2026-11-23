-- ============================================================================
-- PhysioFlow — 0009_location.sql
-- Capture address + optional GPS coordinates on bookings and patients, so the
-- clinic can open a patient's location in Google Maps.
-- ============================================================================

alter table public.appointment_requests
  add column if not exists address   text,
  add column if not exists latitude  double precision,
  add column if not exists longitude double precision;

alter table public.patients
  add column if not exists latitude  double precision,
  add column if not exists longitude double precision;
