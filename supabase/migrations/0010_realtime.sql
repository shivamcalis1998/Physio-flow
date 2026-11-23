-- ============================================================================
-- PhysioFlow — 0010_realtime.sql
-- Enable Supabase Realtime for the tables whose changes should appear live
-- (patient program updates + notifications), and set REPLICA IDENTITY FULL so
-- Realtime can apply Row Level Security to UPDATE/DELETE events correctly.
-- ============================================================================

-- REPLICA IDENTITY FULL → RLS-filtered realtime works for updates/deletes.
alter table public.treatment_programs replica identity full;
alter table public.program_days        replica identity full;
alter table public.program_exercises   replica identity full;
alter table public.notifications        replica identity full;
alter table public.appointments         replica identity full;

-- Add tables to the realtime publication (guarded so re-running is safe).
do $$
declare
  t text;
  tables text[] := array[
    'treatment_programs',
    'program_days',
    'program_exercises',
    'notifications',
    'appointments'
  ];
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
