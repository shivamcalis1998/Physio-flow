-- ============================================================================
-- PhysioFlow — 0014_google.sql
-- Google Calendar integration: store the admin's OAuth tokens (service-role
-- access only) and track which calendar event each appointment maps to.
-- ============================================================================

create table if not exists public.google_integration (
  admin_user_id   uuid primary key references auth.users(id) on delete cascade,
  refresh_token   text,
  access_token    text,
  token_expiry    timestamptz,
  calendar_id     text not null default 'primary',
  connected_email text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

drop trigger if exists trg_google_updated on public.google_integration;
create trigger trg_google_updated before update on public.google_integration
  for each row execute function public.set_updated_at();

-- RLS ON with NO policies → only the service role (trusted server code) can
-- read/write these tokens. Never exposed to any browser client.
alter table public.google_integration enable row level security;
revoke all on public.google_integration from anon, authenticated;

-- Track the Google Calendar event id for each appointment (for update/delete).
alter table public.appointments
  add column if not exists google_event_id text;
