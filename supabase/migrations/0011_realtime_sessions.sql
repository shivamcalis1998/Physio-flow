-- ============================================================================
-- PhysioFlow — 0011_realtime_sessions.sql
-- Make treatment sessions + progress measurements update live on the patient
-- portal too (session history, progress charts).
-- ============================================================================

alter table public.treatment_sessions replica identity full;
alter table public.progress_records    replica identity full;

do $$
declare
  t text;
  tables text[] := array['treatment_sessions', 'progress_records'];
begin
  foreach t in array tables loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
