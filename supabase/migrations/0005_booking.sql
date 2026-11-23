-- ============================================================================
-- PhysioFlow — 0005_booking.sql
-- Public "request an appointment" inbox for prospective / new patients.
-- Anyone (even logged-out) may SUBMIT a request; only the admin can read/manage.
-- ============================================================================

do $$ begin
  create type public.request_status as enum ('new', 'contacted', 'scheduled', 'declined');
exception when duplicate_object then null; end $$;

create table if not exists public.appointment_requests (
  id              uuid primary key default gen_random_uuid(),
  full_name       text not null,
  phone           text,
  email           text,
  preferred_date  date,
  preferred_time  text,
  reason          text,
  source          text default 'web',
  status          public.request_status not null default 'new',
  admin_notes     text,
  converted_patient_id uuid references public.patients(id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists requests_status_idx on public.appointment_requests(status);
create index if not exists requests_created_idx on public.appointment_requests(created_at desc);

drop trigger if exists trg_requests_updated on public.appointment_requests;
create trigger trg_requests_updated before update on public.appointment_requests
  for each row execute function public.set_updated_at();

alter table public.appointment_requests enable row level security;

-- Anyone may submit a request (public booking form). They cannot read any back.
drop policy if exists requests_public_insert on public.appointment_requests;
create policy requests_public_insert on public.appointment_requests
  for insert to anon, authenticated with check (true);

-- Only the admin can read / update / delete requests.
drop policy if exists requests_admin_all on public.appointment_requests;
create policy requests_admin_all on public.appointment_requests
  for all using (public.is_admin()) with check (public.is_admin());

-- Grants (RLS still restricts; anon only has INSERT via the policy above).
grant insert on public.appointment_requests to anon, authenticated;
grant all on public.appointment_requests to service_role, authenticated;

-- Allow the PUBLIC booking page to read non-sensitive clinic contact details
-- (name, phone, email, hours). This replaces the authenticated-only read.
drop policy if exists settings_read on public.practice_settings;
create policy settings_read on public.practice_settings
  for select using (true);
grant select on public.practice_settings to anon;
