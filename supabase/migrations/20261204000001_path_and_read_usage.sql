-- Seeing whether Read and the study path are used.
--  * Path rounds are saved as "subject" rounds with units, so the overview counted them as Subject Practice.
--  * Read only stored finished lessons. The app now also reports opening Read and opening a lesson.

-- The same whitelist as before, plus the two Read moments.
create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open') then
    return;
  end if;
  if length(coalesce(p_visitor, '')) not between 8 and 64 then
    return;
  end if;
  insert into public.events (visitor_id, user_id, name, props)
  values (
    p_visitor,
    auth.uid(),
    p_name,
    case when p_props is not null and jsonb_typeof(p_props) = 'object' and length(p_props::text) <= 500 then p_props else '{}'::jsonb end
  );
end;
$$;

-- For the admin overview: rounds by kind with the study path on its own, and how far people get in Read.
create function public.admin_features(p_days int default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with since as (
    select ((now() at time zone 'Africa/Lagos')::date - (least(greatest(coalesce(p_days, 14), 1), 90) - 1))::timestamp
             at time zone 'Africa/Lagos' as t
  )
  select jsonb_build_object(
    'modes', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.started desc) from (
        select case when s.config ? 'unitIds' then 'path' else s.mode::text end as mode,
               count(*) as started,
               count(*) filter (where s.status = 'submitted') as completed,
               count(distinct s.user_id) as students
        from public.practice_sessions s, since
        where s.started_at >= since.t
        group by 1
      ) m
    ), '[]'::jsonb),
    'read', jsonb_build_object(
      'opened_read', (select count(distinct visitor_id) from public.events, since where at >= since.t and name = 'read_view'),
      'opened_lesson', (select count(distinct visitor_id) from public.events, since where at >= since.t and name = 'lesson_open'),
      'lessons_opened', (select count(*) from public.events, since where at >= since.t and name = 'lesson_open'),
      'finished_students', (select count(distinct user_id) from public.read_completions, since where completed_at >= since.t),
      'lessons_finished', (select count(*) from public.read_completions, since where completed_at >= since.t),
      -- When opening started to be counted, so a zero from before then is not read as "nobody".
      'counting_since', (select min(at) from public.events where name in ('read_view', 'lesson_open'))
    )
  )
$$;

revoke all on function public.admin_features(int) from public, anon, authenticated;
grant execute on function public.admin_features(int) to service_role;
