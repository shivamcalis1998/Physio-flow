-- ============================================================================
-- PhysioFlow — 0023_body_maps.sql
-- Patient Body Map: dated pain / affected-region assessments the physiotherapist
-- records on a 2D body chart (front/back, left/right). These are PATIENT-SPECIFIC
-- CLINICAL FINDINGS — kept separate from the educational Anatomy Explorer data,
-- and gated to admin (the patient may read their own).
--
-- Model:
--   body_map_assessments  — one dated assessment (header + overall summary)
--   body_map_points       — each marked region on that assessment
-- ============================================================================

create table if not exists public.body_map_assessments (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.patients(id) on delete cascade,
  assessment_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  summary         text,
  created_by      uuid references public.profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);
create index if not exists body_map_assessments_patient_idx
  on public.body_map_assessments(patient_id, assessment_date desc);

create table if not exists public.body_map_points (
  id             uuid primary key default gen_random_uuid(),
  assessment_id  uuid not null references public.body_map_assessments(id) on delete cascade,
  -- Free-text region slug (matches the Anatomy Explorer BodyRegion ids, e.g. 'knee').
  region         text not null,
  side           text not null default 'central' check (side in ('left', 'right', 'central')),
  body_view      text not null default 'front' check (body_view in ('front', 'back')),
  pain_score     int check (pain_score between 0 and 10),
  pain_type      text,   -- e.g. 'activity-related', 'constant', 'intermittent'
  note           text,
  -- Normalised marker position on the 2D body chart (0..1), so a saved map redraws.
  pos_x          real,
  pos_y          real,
  created_at     timestamptz not null default now()
);
create index if not exists body_map_points_assessment_idx
  on public.body_map_points(assessment_id);

-- ---------------------------------------------------------------------------
-- RLS: admin has full access; a patient may read only their own assessments.
-- ---------------------------------------------------------------------------
alter table public.body_map_assessments enable row level security;
alter table public.body_map_points      enable row level security;

drop policy if exists body_map_assess_admin_all on public.body_map_assessments;
create policy body_map_assess_admin_all on public.body_map_assessments
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists body_map_assess_select_own on public.body_map_assessments;
create policy body_map_assess_select_own on public.body_map_assessments
  for select using (
    patient_id in (select id from public.patients where profile_id = auth.uid())
  );

drop policy if exists body_map_points_admin_all on public.body_map_points;
create policy body_map_points_admin_all on public.body_map_points
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists body_map_points_select_own on public.body_map_points;
create policy body_map_points_select_own on public.body_map_points
  for select using (
    assessment_id in (
      select a.id
      from public.body_map_assessments a
      join public.patients p on p.id = a.patient_id
      where p.profile_id = auth.uid()
    )
  );

grant all on public.body_map_assessments to authenticated, service_role;
grant all on public.body_map_points      to authenticated, service_role;
