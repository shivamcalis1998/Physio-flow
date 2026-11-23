-- ============================================================================
-- PhysioFlow — 0006_admin_rule.sql
-- Guarantee that ONE configured email is always the admin, and every other
-- account (however they sign up — Google or email/password) is a patient.
--
-- This makes the admin designation independent of how the account was created,
-- so signing in with Google using the admin email still resolves to admin.
-- ============================================================================

-- Small config table holding the admin email (editable without code changes).
create table if not exists public.app_config (
  key   text primary key,
  value text
);

insert into public.app_config (key, value)
values ('admin_email', 'swamikhushboo52@gmail.com')
on conflict (key) do update set value = excluded.value;

alter table public.app_config enable row level security;

drop policy if exists app_config_admin_read on public.app_config;
create policy app_config_admin_read on public.app_config
  for select using (public.is_admin());
-- No client write policy: only the service role / migrations change this.

-- Re-define the signup handler to assign the role based on the admin email.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_email text;
  v_role public.app_role;
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', new.email),
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;

  select value into v_admin_email from public.app_config where key = 'admin_email';

  if v_admin_email is not null and lower(new.email) = lower(v_admin_email) then
    v_role := 'admin';
  else
    v_role := 'patient';
  end if;

  insert into public.user_roles (user_id, role)
  values (new.id, v_role)
  on conflict (user_id) do nothing;

  -- If this is the admin email, make sure the role is admin even if a row existed.
  if v_role = 'admin' then
    update public.user_roles set role = 'admin' where user_id = new.id;
  end if;

  return new;
end;
$$;

-- Make sure the current admin account is correctly flagged right now.
update public.user_roles r
set role = 'admin'
from auth.users u
where r.user_id = u.id
  and lower(u.email) = lower((select value from public.app_config where key = 'admin_email'));

grant select on public.app_config to authenticated;
