-- ============================================================================
-- PhysioFlow — 0007_patient_link.sql
-- Auto-link a patient's LOGIN to their patient RECORD by matching email.
--
-- So when a patient signs in (Google or email/password) using the same email
-- Khushboo entered on their record, their portal instantly shows their data —
-- no manual invite step required.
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

  if v_role = 'admin' then
    update public.user_roles set role = 'admin' where user_id = new.id;
  else
    -- Link this login to an existing patient record with the same email.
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

-- One-time backfill: link any already-existing logins to patient records by email.
update public.patients p
set profile_id = u.id
from auth.users u
where p.profile_id is null
  and p.email is not null
  and lower(p.email) = lower(u.email)
  and not exists (select 1 from public.patients p2 where p2.profile_id = u.id);
