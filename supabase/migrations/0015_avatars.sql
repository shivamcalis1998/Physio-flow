-- ============================================================================
-- PhysioFlow — 0015_avatars.sql
-- Capture the Google profile picture on sign-up, and backfill it for anyone
-- who already signed in with Google.
-- ============================================================================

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
  insert into public.profiles (id, full_name, avatar_url, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', new.email),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture'),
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

  if v_role = 'admin' then
    update public.user_roles set role = 'admin' where user_id = new.id;
  else
    update public.patients
       set profile_id = new.id
     where profile_id is null
       and new.email is not null
       and lower(email) = lower(new.email)
       and id = (
         select p.id from public.patients p
         where p.profile_id is null and lower(p.email) = lower(new.email)
         order by p.created_at
         limit 1
       );
  end if;

  return new;
end;
$$;

-- Backfill avatars for existing Google-linked accounts.
update public.profiles p
set avatar_url = coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture')
from auth.users u
where p.id = u.id
  and (p.avatar_url is null or p.avatar_url = '')
  and coalesce(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture') is not null;
