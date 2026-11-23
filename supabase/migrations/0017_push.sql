-- ============================================================================
-- PhysioFlow — 0017_push.sql
-- Web Push subscriptions: one row per browser/device a user has enabled push
-- notifications on. The server sends OS-level notifications to these endpoints
-- (admin alerts + patient updates) so the installed PWA notifies on the lock
-- screen even when closed.
-- ============================================================================

create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index if not exists push_subs_user_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

-- A user manages only their own subscriptions. The server (service role)
-- bypasses RLS to read every recipient's endpoints when sending.
drop policy if exists push_subs_own on public.push_subscriptions;
create policy push_subs_own on public.push_subscriptions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant all on public.push_subscriptions to authenticated, service_role;
