-- ============================================================================
-- PhysioFlow — 0008_programs.sql
-- Treatment Programs: a gated, day-by-day rehab course.
--   • Admin ACCEPTS a request → patient becomes accepted + a program starts.
--   • Program has one daily exercise routine (program_exercises).
--   • Admin marks each day Completed/Skipped (program_days) → current_day advances.
--   • Admin can Complete the program; patient can then request a new one.
-- ============================================================================

do $$ begin
  create type public.program_status as enum ('active', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.day_status as enum ('completed', 'skipped');
exception when duplicate_object then null; end $$;

-- A patient is "accepted" only after the admin accepts them (gates the portal).
alter table public.patients
  add column if not exists accepted boolean not null default false;

-- Treatment program (course)
create table if not exists public.treatment_programs (
  id            uuid primary key default gen_random_uuid(),
  patient_id    uuid not null references public.patients(id) on delete cascade,
  request_id    uuid references public.appointment_requests(id) on delete set null,
  title         text not null default 'Treatment program',
  notes         text,
  status        public.program_status not null default 'active',
  current_day   integer not null default 1,
  started_on    date not null default current_date,
  completed_on  date,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists programs_patient_idx on public.treatment_programs(patient_id);
create index if not exists programs_status_idx on public.treatment_programs(status);

drop trigger if exists trg_programs_updated on public.treatment_programs;
create trigger trg_programs_updated before update on public.treatment_programs
  for each row execute function public.set_updated_at();

-- The daily exercise routine for a program
create table if not exists public.program_exercises (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references public.treatment_programs(id) on delete cascade,
  exercise_id  uuid references public.exercise_library(id) on delete set null,
  sets         integer,
  reps         integer,
  duration     text,
  frequency    text,
  instructions text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists program_ex_idx on public.program_exercises(program_id);

-- One row per logged day (created when the admin marks it)
create table if not exists public.program_days (
  id           uuid primary key default gen_random_uuid(),
  program_id   uuid not null references public.treatment_programs(id) on delete cascade,
  day_number   integer not null,
  status       public.day_status not null,
  performed_on date not null default current_date,
  notes        text,
  marked_by    uuid references auth.users(id),
  created_at   timestamptz not null default now(),
  unique (program_id, day_number)
);
create index if not exists program_days_idx on public.program_days(program_id, day_number);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.treatment_programs enable row level security;
alter table public.program_exercises  enable row level security;
alter table public.program_days        enable row level security;

drop policy if exists programs_admin_all on public.treatment_programs;
create policy programs_admin_all on public.treatment_programs
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists programs_select_own on public.treatment_programs;
create policy programs_select_own on public.treatment_programs
  for select using (public.owns_patient(patient_id));

drop policy if exists prog_ex_admin_all on public.program_exercises;
create policy prog_ex_admin_all on public.program_exercises
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists prog_ex_select_own on public.program_exercises;
create policy prog_ex_select_own on public.program_exercises
  for select using (
    exists (
      select 1 from public.treatment_programs tp
      where tp.id = program_id and public.owns_patient(tp.patient_id)
    )
  );

drop policy if exists prog_days_admin_all on public.program_days;
create policy prog_days_admin_all on public.program_days
  for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists prog_days_select_own on public.program_days;
create policy prog_days_select_own on public.program_days
  for select using (
    exists (
      select 1 from public.treatment_programs tp
      where tp.id = program_id and public.owns_patient(tp.patient_id)
    )
  );

grant all on public.treatment_programs, public.program_exercises, public.program_days
  to authenticated, service_role;
