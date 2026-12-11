-- Reading: which subjects are read and where students stop. Rules in ../jambprep-design/reading-text/SPEC.md
-- ("Reading numbers"). Adds one event, lesson_stop, and one admin read.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'lesson_stop', 'subscribe_tap', 'section_view', 'install_step', 'reminder_ask') then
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

-- The Subjects page's reading card. One row per person and lesson (their furthest point), counted from the day
-- lesson_stop first appeared, so older opens do not make a quarter look like nothing.
create function public.admin_reading()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with furthest as (
    select coalesce(e.user_id::text, e.visitor_id) as who,
           e.props ->> 'lesson' as lesson,
           max(e.props ->> 'subject') as subject,
           max(e.props ->> 'title') as title,
           max(least(100, greatest(0, coalesce((e.props ->> 'pct')::numeric, 0)))) as pct
    from public.events e
    where e.name = 'lesson_stop' and e.props ? 'lesson'
    group by 1, 2
  ),
  by_subject as (
    select subject, count(*) as reads, count(distinct who) as people,
           round(avg(pct)) as avg_pct, count(*) filter (where pct >= 100) as finished
    from furthest group by subject
  ),
  by_lesson as (
    select lesson, max(title) as title, max(subject) as subject, count(*) as reads,
           round(avg(pct)) as avg_pct, count(*) filter (where pct >= 100) as finished
    from furthest group by lesson
    order by count(*) desc, lesson limit 15
  )
  select jsonb_build_object(
    'since', (select min(at) from public.events where name = 'lesson_stop'),
    'reads', (select count(*) from furthest),
    'people', (select count(distinct who) from furthest),
    'stops', jsonb_build_object(
      'start', (select count(*) from furthest where pct < 25),
      'early', (select count(*) from furthest where pct >= 25 and pct < 50),
      'middle', (select count(*) from furthest where pct >= 50 and pct < 100),
      'finished', (select count(*) from furthest where pct >= 100)
    ),
    'subjects', coalesce((select jsonb_agg(to_jsonb(s) order by s.reads desc) from by_subject s), '[]'::jsonb),
    'lessons', coalesce((select jsonb_agg(to_jsonb(l) order by l.reads desc) from by_lesson l), '[]'::jsonb)
  );
$$;

revoke all on function public.admin_reading() from public, anon, authenticated;
grant execute on function public.admin_reading() to service_role;
