-- My progress, and counting which parts of the app students open.
--  * get_my_analytics: the student's own accuracy over the last 7, 14 and 30 Lagos days, in one call.
--    Rules in ../jambprep-design/progress/SPEC.md.
--  * track_event accepts section_view, and admin_features (part of admin_home) counts the people per section.

create function public.get_my_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  return (
    with mine as materialized (
      select (a.answered_at at time zone 'Africa/Lagos')::date as day, a.is_correct, q.subject_id, q.topic_id
      from public.practice_answers a
      join public.questions q on q.id = a.question_id
      where a.user_id = v_user
        and a.answered_at >= (v_today - 29)::timestamp at time zone 'Africa/Lagos'
        and a.is_correct is not null
    )
    select jsonb_object_agg(n::text, jsonb_build_object(
      'answered', (select count(*) from mine where day > v_today - n),
      'correct', (select count(*) from mine where day > v_today - n and is_correct),
      'days', (select count(distinct day) from mine where day > v_today - n),
      'subjects', coalesce((
        select jsonb_agg(jsonb_build_object('subjectId', s.subject_id, 'answered', s.answered, 'correct', s.correct))
        from (
          select subject_id, count(*) as answered, count(*) filter (where is_correct) as correct
          from mine where day > v_today - n group by subject_id
        ) s
      ), '[]'::jsonb),
      'topics', coalesce((
        select jsonb_agg(jsonb_build_object(
          'topicId', t.id, 'name', t.name, 'subjectId', t.subject_id, 'answered', x.answered, 'correct', x.correct))
        from (
          select topic_id, count(*) as answered, count(*) filter (where is_correct) as correct
          from mine where day > v_today - n and topic_id is not null group by topic_id having count(*) >= 4
        ) x
        join public.topics t on t.id = x.topic_id and t.active
      ), '[]'::jsonb)
    ))
    from unnest(array[7, 14, 30]) as n
  );
end;
$$;

grant execute on function public.get_my_analytics() to authenticated;

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'subscribe_tap', 'section_view') then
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

create or replace function public.admin_features(p_days int default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with since as (
    select ((now() at time zone 'Africa/Lagos')::date - (least(greatest(coalesce(p_days, 14), 1), 90) - 1))::timestamp
             at time zone 'Africa/Lagos' as t
  ),
  -- Everyone with a plan this season, however long ago it was built. Each step is counted within the one before.
  planned as (
    select p.user_id, p.first_week, p.items,
      exists (
        select 1 from public.practice_sessions s
        where s.user_id = p.user_id and s.config ? 'planKey'
          and exists (select 1 from public.practice_answers a where a.session_id = s.id)
      ) as practised
    from public.study_plans p
    where p.season = private.plan_season()
  ),
  steps as (
    select p.user_id, p.practised,
      p.practised and exists (select 1 from public.plan_stars x where x.user_id = p.user_id and x.stars >= 1) as starred,
      -- Their first week is the one the plan was built in: every topic of it has a star.
      p.practised and not exists (
        select 1 from jsonb_array_elements(p.items) i
        where (i ->> 'week')::int = p.first_week
          and not exists (
            select 1 from public.plan_stars x where x.user_id = p.user_id and x.key = i ->> 'key' and x.stars >= 1
          )
      ) as week_done
    from planned p
  )
  select jsonb_build_object(
    'modes', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.started desc) from (
        select case when s.config ? 'planKey' then 'plan' when s.config ? 'unitIds' then 'path' else s.mode::text end as mode,
               count(*) as started,
               count(*) filter (where s.status = 'submitted') as completed,
               count(distinct s.user_id) as students
        from public.practice_sessions s, since
        where s.started_at >= since.t
        group by 1
      ) m
    ), '[]'::jsonb),
    'study_plan', (
      select jsonb_build_object(
        'built', count(*),
        'practised', count(*) filter (where practised),
        'starred', count(*) filter (where starred),
        'week_done', count(*) filter (where week_done),
        'tapped', count(*) filter (where exists (
          select 1 from public.events e where e.name = 'subscribe_tap' and e.user_id = steps.user_id)),
        'paid', count(*) filter (where exists (select 1 from public.payments y where y.user_id = steps.user_id))
      )
      from steps
    ),
    -- People (signed in or not) who opened each part of the app. A game that was played counts by name.
    'sections', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.people desc, x.section) from (
        select e.props ->> 'section' as section, count(distinct coalesce(e.user_id::text, e.visitor_id)) as people
        from public.events e, since
        where e.at >= since.t and e.name = 'section_view' and e.props ? 'section'
        group by 1
      ) x
    ), '[]'::jsonb),
    'sections_since', (select min(at) from public.events where name = 'section_view'),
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
