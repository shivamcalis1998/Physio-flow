-- ============================================================================
-- PhysioFlow — 0001_init.sql
-- Core schema: extensions, enums, tables, indexes, triggers, helper functions.
-- Idempotent where practical. Run via Supabase SQL editor or `supabase db push`.
-- ============================================================================

create extension if not exists pgcrypto;      -- gen_random_uuid()
create extension if not exists btree_gist;     -- exclusion constraint for appointments

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('admin', 'patient');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.treatment_status as enum ('active', 'inactive', 'completed', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_type as enum ('initial_assessment', 'follow_up', 'treatment', 'review', 'teleconsult');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.appointment_status as enum ('scheduled', 'completed', 'cancelled', 'missed', 'rescheduled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_status as enum ('active', 'completed', 'paused', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.completion_status as enum ('done', 'partial', 'skipped');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.difficulty_level as enum ('beginner', 'intermediate', 'advanced');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.media_type as enum ('none', 'image', 'video');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.progress_metric as enum ('pain', 'rom', 'strength', 'balance', 'mobility', 'walking', 'function');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.reminder_type as enum ('appointment', 'follow_up', 'missed', 'inactivity', 'plan_review', 'documentation', 'reassessment', 'custom');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.reminder_status as enum ('pending', 'done', 'dismissed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.notification_type as enum ('appointment_reminder', 'exercise_reminder', 'follow_up', 'new_plan', 'reassessment', 'system');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- updated_at helper
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- profiles — display info mirror of auth.users (NO role here, by design)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  avatar_url  text,
  phone       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- user_roles — AUTHORITATIVE role source (separate table avoids escalation via
-- profile edits and avoids RLS recursion). Never writable by normal clients.
-- ----------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       public.app_role not null default 'patient',
  created_at timestamptz not null default now()
);

-- SECURITY DEFINER role checks (bypass RLS safely, no recursion).
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = uid and r.role = 'admin'
  );
$$;

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role from public.user_roles where user_id = auth.uid()),
    'patient'::public.app_role
  );
$$;

-- ----------------------------------------------------------------------------
-- New-user trigger: create profile + default 'patient' role on signup.
-- Admin elevation is done out-of-band by the bootstrap script (service role).
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'patient')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- patients
-- ----------------------------------------------------------------------------
create sequence if not exists public.patient_code_seq;

create table if not exists public.patients (
  id                      uuid primary key default gen_random_uuid(),
  patient_code            text unique,
  profile_id              uuid references public.profiles(id) on delete set null, -- the patient's login (if invited)
  full_name               text not null,
  date_of_birth           date,
  gender                  text,
  phone                   text,
  email                   text,
  address                 text,
  emergency_contact_name  text,
  emergency_contact_phone text,
  medical_history         text,
  previous_surgeries      text,
  previous_injuries       text,
  diagnosis               text,
  main_complaint          text,
  pain_location           text,
  initial_pain_score      smallint check (initial_pain_score between 0 and 10),
  planned_sessions        integer check (planned_sessions >= 0),
  registration_date       date not null default current_date,
  treatment_status        public.treatment_status not null default 'active',
  created_by              uuid references auth.users(id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create unique index if not exists patients_profile_id_key on public.patients(profile_id) where profile_id is not null;
create index if not exists patients_status_idx on public.patients(treatment_status);
create index if not exists patients_name_idx on public.patients(lower(full_name));
create index if not exists patients_diagnosis_idx on public.patients(lower(coalesce(diagnosis,'')));

-- Auto patient code: PF-0001
create or replace function public.set_patient_code()
returns trigger
language plpgsql
as $$
begin
  if new.patient_code is null then
    new.patient_code := 'PF-' || lpad(nextval('public.patient_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_patient_code on public.patients;
create trigger trg_patient_code before insert on public.patients
  for each row execute function public.set_patient_code();

drop trigger if exists trg_patients_updated on public.patients;
create trigger trg_patients_updated before update on public.patients
  for each row execute function public.set_updated_at();

-- Helper: does the current auth user own this patient record?
create or replace function public.owns_patient(p_patient uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.patients p
    where p.id = p_patient and p.profile_id = auth.uid()
  );
$$;

-- ----------------------------------------------------------------------------
-- appointments (single provider → overlap guard)
-- ----------------------------------------------------------------------------
create table if not exists public.appointments (
  id               uuid primary key default gen_random_uuid(),
  patient_id       uuid not null references public.patients(id) on delete cascade,
  starts_at        timestamptz not null,
  ends_at          timestamptz not null,
  type             public.appointment_type not null default 'treatment',
  status           public.appointment_status not null default 'scheduled',
  notes            text,
  created_by       uuid references auth.users(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint appointments_time_ck check (ends_at > starts_at)
);

create index if not exists appointments_patient_idx on public.appointments(patient_id);
create index if not exists appointments_starts_idx on public.appointments(starts_at);
create index if not exists appointments_status_idx on public.appointments(status);

-- Prevent double-booking for active (scheduled/rescheduled) appointments.
-- Cancelled/missed/completed do not block the slot.
alter table public.appointments drop constraint if exists appointments_no_overlap;
alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (
    tstzrange(starts_at, ends_at) with &&
  ) where (status in ('scheduled', 'rescheduled'));

drop trigger if exists trg_appointments_updated on public.appointments;
create trigger trg_appointments_updated before update on public.appointments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- treatment_sessions (append-only clinical history — never overwrite)
-- ----------------------------------------------------------------------------
create table if not exists public.treatment_sessions (
  id               uuid primary key default gen_random_uuid(),
  patient_id       uuid not null references public.patients(id) on delete cascade,
  appointment_id   uuid references public.appointments(id) on delete set null,
  session_date     date not null default current_date,
  session_number   integer,
  subjective       text,
  objective        text,
  pain_score       smallint check (pain_score between 0 and 10),
  rom              text,
  muscle_strength  text,
  exercises_performed text,
  sets_reps        text,
  manual_therapy   text,
  modalities       text,
  patient_response text,
  observations     text,
  improvements     text,
  next_plan        text,
  created_by       uuid references auth.users(id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists sessions_patient_idx on public.treatment_sessions(patient_id);
create index if not exists sessions_date_idx on public.treatment_sessions(session_date);

drop trigger if exists trg_sessions_updated on public.treatment_sessions;
create trigger trg_sessions_updated before update on public.treatment_sessions
  for each row execute function public.set_updated_at();

-- Auto session_number per patient (append sequence, does not overwrite history)
create or replace function public.set_session_number()
returns trigger
language plpgsql
as $$
begin
  if new.session_number is null then
    select coalesce(max(session_number), 0) + 1
      into new.session_number
    from public.treatment_sessions
    where patient_id = new.patient_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_session_number on public.treatment_sessions;
create trigger trg_session_number before insert on public.treatment_sessions
  for each row execute function public.set_session_number();

-- ----------------------------------------------------------------------------
-- clinical_assessments (structured snapshots; initial vs follow-up)
-- ----------------------------------------------------------------------------
create table if not exists public.clinical_assessments (
  id               uuid primary key default gen_random_uuid(),
  patient_id       uuid not null references public.patients(id) on delete cascade,
  assessment_date  date not null default current_date,
  is_initial       boolean not null default false,
  pain_score       smallint check (pain_score between 0 and 10),
  rom              jsonb,
  muscle_strength  jsonb,
  balance_score    smallint,
  mobility_score   smallint,
  walking_ability  text,
  functional_score smallint,
  notes            text,
  created_by       uuid references auth.users(id),
  created_at       timestamptz not null default now()
);
create index if not exists assessments_patient_idx on public.clinical_assessments(patient_id);

-- ----------------------------------------------------------------------------
-- progress_records (metric time-series feeding charts)
-- ----------------------------------------------------------------------------
create table if not exists public.progress_records (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients(id) on delete cascade,
  recorded_on  date not null default current_date,
  metric       public.progress_metric not null,
  value        numeric not null,
  unit         text,
  notes        text,
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now()
);
create index if not exists progress_patient_metric_idx on public.progress_records(patient_id, metric, recorded_on);

-- ----------------------------------------------------------------------------
-- exercise categories + library
-- ----------------------------------------------------------------------------
create table if not exists public.exercise_categories (
  id        text primary key,     -- slug e.g. 'knee_rehab'
  name      text not null,
  sort      integer not null default 100
);

create table if not exists public.exercise_library (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  category          text references public.exercise_categories(id) on delete set null,
  description       text,
  instructions      text,
  target_muscles    text,
  starting_position text,
  default_sets      integer,
  default_reps      integer,
  default_duration  text,
  default_frequency text,
  precautions       text,
  media_url         text,
  media_type        public.media_type not null default 'none',
  difficulty        public.difficulty_level not null default 'beginner',
  is_custom         boolean not null default true,
  created_by        uuid references auth.users(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists exercises_category_idx on public.exercise_library(category);
create index if not exists exercises_name_idx on public.exercise_library(lower(name));

drop trigger if exists trg_exercises_updated on public.exercise_library;
create trigger trg_exercises_updated before update on public.exercise_library
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- patient exercise plans + items + completion
-- ----------------------------------------------------------------------------
create table if not exists public.patient_exercise_plans (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients(id) on delete cascade,
  title        text not null,
  notes        text,
  start_date   date,
  end_date     date,
  status       public.plan_status not null default 'active',
  published    boolean not null default false,
  created_by   uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists plans_patient_idx on public.patient_exercise_plans(patient_id);

drop trigger if exists trg_plans_updated on public.patient_exercise_plans;
create trigger trg_plans_updated before update on public.patient_exercise_plans
  for each row execute function public.set_updated_at();

create table if not exists public.exercise_plan_items (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references public.patient_exercise_plans(id) on delete cascade,
  exercise_id  uuid references public.exercise_library(id) on delete set null,
  sets         integer,
  reps         integer,
  duration     text,
  frequency    text,
  instructions text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists plan_items_plan_idx on public.exercise_plan_items(plan_id);

create table if not exists public.exercise_completion_records (
  id                  uuid primary key default gen_random_uuid(),
  plan_item_id        uuid not null references public.exercise_plan_items(id) on delete cascade,
  patient_id          uuid not null references public.patients(id) on delete cascade,
  completed_on        date not null default current_date,
  status              public.completion_status not null default 'done',
  difficulty_feedback smallint check (difficulty_feedback between 1 and 5),
  discomfort          smallint check (discomfort between 0 and 10),
  notes               text,
  created_at          timestamptz not null default now(),
  unique (plan_item_id, completed_on)
);
create index if not exists completion_patient_idx on public.exercise_completion_records(patient_id, completed_on);

-- ----------------------------------------------------------------------------
-- reminders (admin workflow) + notifications (per recipient)
-- ----------------------------------------------------------------------------
create table if not exists public.reminders (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid references public.patients(id) on delete cascade,
  type        public.reminder_type not null default 'custom',
  title       text not null,
  message     text,
  due_at      timestamptz,
  status      public.reminder_status not null default 'pending',
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists reminders_due_idx on public.reminders(due_at);
create index if not exists reminders_status_idx on public.reminders(status);

drop trigger if exists trg_reminders_updated on public.reminders;
create trigger trg_reminders_updated before update on public.reminders
  for each row execute function public.set_updated_at();

create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  type         public.notification_type not null default 'system',
  title        text not null,
  body         text,
  link         text,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_recipient_idx on public.notifications(recipient_id, created_at desc);

-- ----------------------------------------------------------------------------
-- patient_documents + shared_reports (private storage references)
-- ----------------------------------------------------------------------------
create table if not exists public.patient_documents (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients(id) on delete cascade,
  uploaded_by uuid references auth.users(id),
  file_path   text not null,           -- object path in the 'patient-documents' bucket
  file_name   text not null,
  mime_type   text,
  size_bytes  bigint,
  category    text,
  is_shared   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists documents_patient_idx on public.patient_documents(patient_id);

create table if not exists public.shared_reports (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients(id) on delete cascade,
  title       text not null,
  type        text,                    -- 'progress' | 'treatment_summary' | 'exercise_prescription' | ...
  file_path   text,                    -- object path in the 'reports' bucket (optional; some generated on demand)
  is_shared   boolean not null default true,
  notes       text,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);
create index if not exists reports_patient_idx on public.shared_reports(patient_id);

-- ----------------------------------------------------------------------------
-- practice_settings (singleton)
-- ----------------------------------------------------------------------------
create table if not exists public.practice_settings (
  id                        boolean primary key default true,  -- single-row lock
  therapist_name            text,
  qualifications            text,
  clinic_name               text,
  clinic_address            text,
  contact_phone             text,
  contact_email             text,
  working_hours             jsonb,
  default_appointment_mins  integer not null default 45,
  notification_prefs        jsonb,
  logo_url                  text,
  updated_at                timestamptz not null default now(),
  constraint practice_settings_singleton check (id = true)
);

drop trigger if exists trg_settings_updated on public.practice_settings;
create trigger trg_settings_updated before update on public.practice_settings
  for each row execute function public.set_updated_at();

insert into public.practice_settings (id, therapist_name, clinic_name, default_appointment_mins)
values (true, 'Khushboo', 'PhysioFlow Physiotherapy', 45)
on conflict (id) do nothing;
