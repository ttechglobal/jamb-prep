-- Admin: the study plan on the Overview, and counts that mean the same thing on every page.
--  * admin_features (part of admin_home) gains the study plan steps, and plan rounds are no longer counted as
--    ordinary subject practice.
--  * admin_users_list counts "new" and "practised" the way the Overview does: new from finished setup, whole Lagos
--    days, guests left out.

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

create or replace function public.admin_users_list(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_since timestamptz := ((now() at time zone 'Africa/Lagos')::date - (v_days - 1))::timestamp at time zone 'Africa/Lagos';
begin
  return jsonb_build_object(
    'days', v_days,
    'users', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.last_active desc nulls last) from (
        select p.id, p.display_name as name, u.email, p.created_at as joined, p.premium_until,
               coalesce(g.last_practice_day::timestamptz, u.last_sign_in_at) as last_active,
               coalesce(s.rounds, 0) as rounds
        from public.profiles p
        join auth.users u on u.id = p.id
        left join public.player_progress g on g.user_id = p.id
        left join (select user_id, count(*) as rounds from public.practice_sessions where started_at >= v_since group by user_id) s on s.user_id = p.id
        where p.onboarded_at is not null
        order by coalesce(g.last_practice_day::timestamptz, u.last_sign_in_at) desc nulls last
        limit 1000
      ) r
    ), '[]'::jsonb),
    'total', (select count(*) from public.profiles where onboarded_at is not null),
    'joined_in_period', (select count(*) from public.profiles where onboarded_at >= v_since),
    'active_in_period', (select count(distinct s.user_id) from public.practice_sessions s join auth.users u on u.id = s.user_id
                          where not u.is_anonymous and s.started_at >= v_since),
    'premium', (select count(*) from public.profiles where premium_until > now())
  );
end;
$$;
