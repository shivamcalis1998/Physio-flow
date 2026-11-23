-- ============================================================================
-- PhysioFlow — 0004_grants.sql
-- Ensure the Supabase API roles can access the objects created in earlier
-- migrations. This is normally automatic, but tables created via the SQL
-- editor sometimes miss the default grants — run this once to be safe.
--
-- SECURITY: Row Level Security (migration 0002) still fully restricts what the
-- `anon` and `authenticated` roles can actually read/write. `service_role`
-- bypasses RLS by design and is used only by trusted server-side code.
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;

grant all privileges on all tables in schema public to anon, authenticated, service_role;
grant all privileges on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- Apply the same grants automatically to any objects added later.
alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public
  grant execute on functions to anon, authenticated, service_role;
