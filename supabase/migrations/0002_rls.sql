-- ============================================================================
-- PhysioFlow — 0002_rls.sql
-- Row Level Security. Model: ONE admin sees everything; each patient sees only
-- their own records and can never mutate clinical data or their own role.
--
-- Column-restricted patient self-edits (contact details only) are done through
-- the SECURITY DEFINER function patient_update_contact() — patients are NOT
-- granted UPDATE on the patients table directly.
-- ============================================================================

-- Enable RLS everywhere
alter table public.profiles                     enable row level security;
alter table public.user_roles                   enable row level security;
alter table public.patients                     enable row level security;
alter table public.appointments                 enable row level security;
alter table public.treatment_sessions           enable row level security;
alter table public.clinical_assessments         enable row level security;
alter table public.progress_records             enable row level security;
alter table public.exercise_categories          enable row level security;
alter table public.exercise_library             enable row level security;
alter table public.patient_exercise_plans       enable row level security;
alter table public.exercise_plan_items          enable row level security;
alter table public.exercise_completion_records  enable row level security;
alter table public.reminders                    enable row level security;
alter table public.notifications                enable row level security;
alter table public.patient_documents            enable row level security;
alter table public.shared_reports               enable row level security;
alter table public.practice_settings            enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- inserts handled by handle_new_user() trigger (security definer); admin may insert too
drop policy if exists profiles_insert_admin on public.profiles;
create policy profiles_insert_admin on public.profiles
  for insert with check (public.is_admin() or id = auth.uid());

-- ---------------------------------------------------------------------------
-- user_roles — readable by owner/admin; NEVER writable by clients.
-- (No insert/update/delete policy ⇒ all client writes denied. Only the
--  signup trigger and the service-role bootstrap script can write.)
-- ---------------------------------------------------------------------------
drop policy if exists roles_select on public.user_roles;
create policy roles_select on public.user_roles
  for select using (user_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------------
-- patients — admin full; patient read-only own.
-- ---------------------------------------------------------------------------
drop policy if exists patients_admin_all on public.patients;
create policy patients_admin_all on public.patients
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists patients_select_own on public.patients;
create policy patients_select_own on public.patients
  for select using (profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Generic admin-all + patient-select-own for clinical child tables
-- ---------------------------------------------------------------------------
drop policy if exists appts_admin_all on public.appointments;
create policy appts_admin_all on public.appointments
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists appts_select_own on public.appointments;
create policy appts_select_own on public.appointments
  for select using (public.owns_patient(patient_id));

drop policy if exists sessions_admin_all on public.treatment_sessions;
create policy sessions_admin_all on public.treatment_sessions
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists sessions_select_own on public.treatment_sessions;
create policy sessions_select_own on public.treatment_sessions
  for select using (public.owns_patient(patient_id));

drop policy if exists assess_admin_all on public.clinical_assessments;
create policy assess_admin_all on public.clinical_assessments
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists assess_select_own on public.clinical_assessments;
create policy assess_select_own on public.clinical_assessments
  for select using (public.owns_patient(patient_id));

drop policy if exists progress_admin_all on public.progress_records;
create policy progress_admin_all on public.progress_records
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists progress_select_own on public.progress_records;
create policy progress_select_own on public.progress_records
  for select using (public.owns_patient(patient_id));

-- ---------------------------------------------------------------------------
-- exercise library — admin manages; authenticated users may read
-- ---------------------------------------------------------------------------
drop policy if exists cats_admin_all on public.exercise_categories;
create policy cats_admin_all on public.exercise_categories
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists cats_read on public.exercise_categories;
create policy cats_read on public.exercise_categories
  for select using (auth.uid() is not null);

drop policy if exists ex_admin_all on public.exercise_library;
create policy ex_admin_all on public.exercise_library
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists ex_read on public.exercise_library;
create policy ex_read on public.exercise_library
  for select using (auth.uid() is not null);

-- ---------------------------------------------------------------------------
-- exercise plans / items — admin full; patient reads own PUBLISHED plans
-- ---------------------------------------------------------------------------
drop policy if exists plans_admin_all on public.patient_exercise_plans;
create policy plans_admin_all on public.patient_exercise_plans
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists plans_select_own on public.patient_exercise_plans;
create policy plans_select_own on public.patient_exercise_plans
  for select using (published and public.owns_patient(patient_id));

drop policy if exists items_admin_all on public.exercise_plan_items;
create policy items_admin_all on public.exercise_plan_items
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists items_select_own on public.exercise_plan_items;
create policy items_select_own on public.exercise_plan_items
  for select using (
    exists (
      select 1 from public.patient_exercise_plans pl
      where pl.id = plan_id
        and pl.published
        and public.owns_patient(pl.patient_id)
    )
  );

-- ---------------------------------------------------------------------------
-- completion records — admin reads all; patient manages OWN completions
-- ---------------------------------------------------------------------------
drop policy if exists comp_admin_all on public.exercise_completion_records;
create policy comp_admin_all on public.exercise_completion_records
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists comp_select_own on public.exercise_completion_records;
create policy comp_select_own on public.exercise_completion_records
  for select using (public.owns_patient(patient_id));

drop policy if exists comp_insert_own on public.exercise_completion_records;
create policy comp_insert_own on public.exercise_completion_records
  for insert with check (
    public.owns_patient(patient_id)
    and exists (
      select 1 from public.exercise_plan_items it
      join public.patient_exercise_plans pl on pl.id = it.plan_id
      where it.id = plan_item_id and pl.patient_id = exercise_completion_records.patient_id
    )
  );

drop policy if exists comp_update_own on public.exercise_completion_records;
create policy comp_update_own on public.exercise_completion_records
  for update using (public.owns_patient(patient_id))
  with check (public.owns_patient(patient_id));

drop policy if exists comp_delete_own on public.exercise_completion_records;
create policy comp_delete_own on public.exercise_completion_records
  for delete using (public.owns_patient(patient_id));

-- ---------------------------------------------------------------------------
-- reminders — admin only (patients receive notifications instead)
-- ---------------------------------------------------------------------------
drop policy if exists reminders_admin_all on public.reminders;
create policy reminders_admin_all on public.reminders
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- notifications — recipient reads/updates own (mark read); admin inserts
-- ---------------------------------------------------------------------------
drop policy if exists notif_select_own on public.notifications;
create policy notif_select_own on public.notifications
  for select using (recipient_id = auth.uid() or public.is_admin());

drop policy if exists notif_update_own on public.notifications;
create policy notif_update_own on public.notifications
  for update using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

drop policy if exists notif_admin_write on public.notifications;
create policy notif_admin_write on public.notifications
  for insert with check (public.is_admin());

drop policy if exists notif_admin_delete on public.notifications;
create policy notif_admin_delete on public.notifications
  for delete using (public.is_admin() or recipient_id = auth.uid());

-- ---------------------------------------------------------------------------
-- documents & shared reports — admin full; patient reads own SHARED items
-- ---------------------------------------------------------------------------
drop policy if exists docs_admin_all on public.patient_documents;
create policy docs_admin_all on public.patient_documents
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists docs_select_shared on public.patient_documents;
create policy docs_select_shared on public.patient_documents
  for select using (is_shared and public.owns_patient(patient_id));

drop policy if exists reports_admin_all on public.shared_reports;
create policy reports_admin_all on public.shared_reports
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists reports_select_shared on public.shared_reports;
create policy reports_select_shared on public.shared_reports
  for select using (is_shared and public.owns_patient(patient_id));

-- ---------------------------------------------------------------------------
-- practice_settings — authenticated read; admin writes
-- ---------------------------------------------------------------------------
drop policy if exists settings_read on public.practice_settings;
create policy settings_read on public.practice_settings
  for select using (auth.uid() is not null);
drop policy if exists settings_admin_write on public.practice_settings;
create policy settings_admin_write on public.practice_settings
  for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Patient self-service: update ONLY permitted contact fields (no clinical edits)
-- ---------------------------------------------------------------------------
create or replace function public.patient_update_contact(
  p_phone text,
  p_address text,
  p_emergency_contact_name text,
  p_emergency_contact_phone text
)
returns public.patients
language plpgsql
security definer
set search_path = public
as $$
declare
  rec public.patients;
begin
  update public.patients
     set phone = p_phone,
         address = p_address,
         emergency_contact_name = p_emergency_contact_name,
         emergency_contact_phone = p_emergency_contact_phone,
         updated_at = now()
   where profile_id = auth.uid()
  returning * into rec;

  if rec.id is null then
    raise exception 'No patient record linked to the current user';
  end if;
  return rec;
end;
$$;

revoke all on function public.patient_update_contact(text, text, text, text) from public;
grant execute on function public.patient_update_contact(text, text, text, text) to authenticated;
