-- ============================================================================
-- PhysioFlow — 0003_storage.sql
-- Private storage buckets and access policies.
--   exercise-media      : public-read (demo images/videos), admin-write
--   patient-documents    : private; admin full, patient read own shared files
--   reports              : private; admin full, patient read own shared reports
--
-- Object path convention: '<patient_id>/<filename>' so ownership is derived
-- from the first path segment.
-- ============================================================================

insert into storage.buckets (id, name, public)
values ('exercise-media', 'exercise-media', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('patient-documents', 'patient-documents', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('reports', 'reports', false)
on conflict (id) do nothing;

-- ----- exercise-media (public read, admin write) ---------------------------
drop policy if exists "exercise media read" on storage.objects;
create policy "exercise media read" on storage.objects
  for select using (bucket_id = 'exercise-media');

drop policy if exists "exercise media admin write" on storage.objects;
create policy "exercise media admin write" on storage.objects
  for insert with check (bucket_id = 'exercise-media' and public.is_admin());

drop policy if exists "exercise media admin update" on storage.objects;
create policy "exercise media admin update" on storage.objects
  for update using (bucket_id = 'exercise-media' and public.is_admin());

drop policy if exists "exercise media admin delete" on storage.objects;
create policy "exercise media admin delete" on storage.objects
  for delete using (bucket_id = 'exercise-media' and public.is_admin());

-- Helper: first path segment (patient id) owned by current user?
create or replace function public.storage_owns_patient_path(p_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.patients p
    where p.profile_id = auth.uid()
      and p.id::text = split_part(p_name, '/', 1)
  );
$$;

-- ----- patient-documents (private) -----------------------------------------
drop policy if exists "documents admin all" on storage.objects;
create policy "documents admin all" on storage.objects
  for all using (bucket_id = 'patient-documents' and public.is_admin())
  with check (bucket_id = 'patient-documents' and public.is_admin());

drop policy if exists "documents patient read shared" on storage.objects;
create policy "documents patient read shared" on storage.objects
  for select using (
    bucket_id = 'patient-documents'
    and public.storage_owns_patient_path(name)
    and exists (
      select 1 from public.patient_documents d
      where d.file_path = storage.objects.name and d.is_shared
    )
  );

-- ----- reports (private) ---------------------------------------------------
drop policy if exists "reports admin all" on storage.objects;
create policy "reports admin all" on storage.objects
  for all using (bucket_id = 'reports' and public.is_admin())
  with check (bucket_id = 'reports' and public.is_admin());

drop policy if exists "reports patient read shared" on storage.objects;
create policy "reports patient read shared" on storage.objects
  for select using (
    bucket_id = 'reports'
    and public.storage_owns_patient_path(name)
    and exists (
      select 1 from public.shared_reports r
      where r.file_path = storage.objects.name and r.is_shared
    )
  );
