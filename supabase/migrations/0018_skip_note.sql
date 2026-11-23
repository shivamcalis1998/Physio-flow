-- ============================================================================
-- PhysioFlow — 0018_skip_note.sql
-- Include the patient's reason/note in the "Skip requested" notification body
-- (previously only the day number was shown). Re-defines request_skip_day.
-- ============================================================================

create or replace function public.request_skip_day(p_program_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_program public.treatment_programs;
  v_admin uuid;
  v_name  text;
  v_note  text;
begin
  select * into v_program from public.treatment_programs where id = p_program_id;
  if v_program.id is null then raise exception 'Program not found'; end if;
  if v_program.status <> 'active' then raise exception 'Program is not active'; end if;

  -- the caller must own the patient this program belongs to
  if not exists (
    select 1 from public.patients p
    where p.id = v_program.patient_id and p.profile_id = auth.uid()
  ) then
    raise exception 'Not authorized';
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');

  update public.treatment_programs
     set skip_requested_day = v_program.current_day,
         skip_request_note  = v_note,
         skip_requested_at  = now()
   where id = p_program_id;

  select full_name into v_name from public.patients where id = v_program.patient_id;
  select user_id into v_admin from public.user_roles where role = 'admin' limit 1;
  if v_admin is not null then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (
      v_admin, 'system', 'Skip requested',
      coalesce(v_name, 'A patient') || ' requested to skip Day ' || v_program.current_day || '.'
        || coalesce(' Reason: ' || v_note, ''),
      '/admin/patients/' || v_program.patient_id
    );
  end if;
end;
$$;

revoke all on function public.request_skip_day(uuid, text) from public;
grant execute on function public.request_skip_day(uuid, text) to authenticated;
