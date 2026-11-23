-- ============================================================================
-- PhysioFlow — 0022_skip_range.sql
-- Skip requests become a DATE RANGE (from → to). Only ONE pending request is
-- allowed at a time (a second is possible once the first is accepted/denied).
-- Adds skip_requested_to and updates the request RPC to take a range.
-- ============================================================================

alter table public.treatment_programs
  add column if not exists skip_requested_to date;

drop function if exists public.request_skip_day(uuid, text, date);

create or replace function public.request_skip_day(
  p_program_id uuid, p_note text, p_from date, p_to date
)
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
  v_today date;
  v_label text;
begin
  select * into v_program from public.treatment_programs where id = p_program_id;
  if v_program.id is null then raise exception 'Program not found'; end if;
  if v_program.status <> 'active' then raise exception 'Program is not active'; end if;

  if not exists (
    select 1 from public.patients p
    where p.id = v_program.patient_id and p.profile_id = auth.uid()
  ) then
    raise exception 'Not authorized';
  end if;

  -- Only one pending request at a time.
  if v_program.skip_requested_date is not null then
    raise exception 'You already have a pending skip request. Wait for it to be accepted or denied.';
  end if;

  v_today := (now() at time zone 'Asia/Kolkata')::date;
  if p_from is null or p_from <= v_today then
    raise exception 'Please pick a future start date to skip.';
  end if;
  if p_to is null or p_to < p_from then
    raise exception 'The end date must be on or after the start date.';
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');

  update public.treatment_programs
     set skip_requested_date = p_from,
         skip_requested_to   = p_to,
         skip_requested_day  = v_program.current_day,
         skip_request_note   = v_note,
         skip_requested_at   = now()
   where id = p_program_id;

  v_label := case
    when p_to = p_from then to_char(p_from, 'DD Mon YYYY')
    else to_char(p_from, 'DD Mon') || ' – ' || to_char(p_to, 'DD Mon YYYY')
  end;

  select full_name into v_name from public.patients where id = v_program.patient_id;
  select user_id into v_admin from public.user_roles where role = 'admin' limit 1;
  if v_admin is not null then
    insert into public.notifications (recipient_id, type, title, body, link)
    values (
      v_admin, 'system', 'Skip requested',
      coalesce(v_name, 'A patient') || ' requested to skip ' || v_label
        || coalesce(' — ' || v_note, '') || '.',
      '/admin/patients/' || v_program.patient_id
    );
  end if;
end;
$$;

revoke all on function public.request_skip_day(uuid, text, date, date) from public;
grant execute on function public.request_skip_day(uuid, text, date, date) to authenticated;
