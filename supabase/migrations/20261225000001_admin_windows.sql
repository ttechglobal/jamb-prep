-- The admin pages by exam year and time range (past 24 hours, 7 days, 30 days, or the whole year), and fuller phone
-- app numbers. Only adds functions: the ones the live pages call are left alone, so this can be applied before the
-- new pages go out. Rules: ../jambprep-design/admin/SPEC.md.

-- Exam year 2027 is 1 August 2026 to 31 July 2027, Lagos time. p_range is '24h', '7d', '30d' or anything else for the
-- whole year. prev_at is where the period before starts, null when there is none inside the year.
create function private.admin_window(p_season int, p_range text)
returns table (season int, season_from timestamptz, since timestamptz, until_at timestamptz, prev_at timestamptz)
language sql
stable
set search_path = ''
as $$
  with cur as (
    select (extract(year from t) + case when extract(month from t) >= 8 then 1 else 0 end)::int as season
    from (select now() at time zone 'Africa/Lagos' as t) n
  ),
  pick as (select least(greatest(coalesce(p_season, cur.season), 2027), cur.season) as season from cur),
  bounds as (
    select season,
           make_timestamp(season - 1, 8, 1, 0, 0, 0) at time zone 'Africa/Lagos' as season_from,
           -- A second past now, so something written this instant is inside.
           least(now() + interval '1 second', make_timestamp(season, 8, 1, 0, 0, 0) at time zone 'Africa/Lagos') as until_at
    from pick
  ),
  cut as (
    select season, season_from, until_at,
           greatest(season_from, case p_range
             when '24h' then until_at - interval '24 hours'
             when '7d' then until_at - interval '7 days'
             when '30d' then until_at - interval '30 days'
             else season_from
           end) as since
    from bounds
  )
  select season, season_from, since, until_at,
         case when since > season_from then greatest(season_from, since - (until_at - since)) end
  from cut
$$;

-- Who belongs to a year: joined during it, or joined earlier and practised during it.
create function private.admin_season_members(p_from timestamptz, p_until timestamptz)
returns table (id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p join auth.users u on u.id = p.id
  where p.onboarded_at is not null and not u.is_anonymous and p.onboarded_at < p_until
    and (p.onboarded_at >= p_from or exists (
      select 1 from public.practice_answers a where a.user_id = p.id and a.answered_at >= p_from and a.answered_at < p_until))
$$;

-- Overview and Usage.
create function public.admin_home_window(p_season int default null, p_range text default '7d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  -- One row per thing a person did: a round, a lesson opened, a part of the app visited.
  uses as (
    select case when s.config ? 'planKey' then 'plan' when s.config ? 'unitIds' then 'topics' else s.mode::text end as feature,
           s.user_id::text as who, s.started_at >= w.since as is_now, true as is_round,
           s.status = 'submitted' as finished,
           not exists (select 1 from public.practice_answers a where a.session_id = s.id) as unanswered
    from public.practice_sessions s, w
    where s.started_at >= coalesce(w.prev_at, w.since) and s.started_at < w.until_at
    union all
    select 'lessons', o.who, o.is_now, true,
           exists (select 1 from public.read_completions c where c.user_id = o.user_id and c.lesson_id::text = o.lesson),
           false
    from (
      select distinct coalesce(e.user_id::text, e.visitor_id) as who, e.user_id, e.props ->> 'lesson' as lesson,
             e.at >= w.since as is_now
      from public.events e, w
      where e.name = 'lesson_open' and e.at >= coalesce(w.prev_at, w.since) and e.at < w.until_at
    ) o
    union all
    select case when e.props ->> 'section' like 'game:%' then 'games' else e.props ->> 'section' end,
           coalesce(e.user_id::text, e.visitor_id), e.at >= w.since, false, false, false
    from public.events e, w
    where e.name = 'section_view' and e.at >= coalesce(w.prev_at, w.since) and e.at < w.until_at
      and (e.props ->> 'section' like 'game:%' or e.props ->> 'section' in ('ranks', 'progress'))
    union all
    -- A game keeps only its latest save, so this counts for the running period and never for the one before.
    select 'games', g.user_id::text, true, false, false, false
    from public.game_progress g, w where g.updated_at >= w.since and g.updated_at < w.until_at
    union all
    select 'novel', n.user_id::text, n.completed_at >= w.since, false, false, false
    from public.novel_progress n, w where n.completed_at >= coalesce(w.prev_at, w.since) and n.completed_at < w.until_at
    union all
    select 'quiz', q.user_id::text, q.started_at >= w.since, true, q.submitted_at is not null, false
    from public.quiz_attempts q, w where q.started_at >= coalesce(w.prev_at, w.since) and q.started_at < w.until_at
  ),
  features as (
    select u.feature,
      count(distinct u.who) filter (where u.is_now) as people,
      count(*) filter (where u.is_now and u.is_round) as started,
      count(*) filter (where u.is_now and u.is_round and u.finished) as finished,
      count(*) filter (where u.is_now and u.is_round and u.unanswered) as unanswered
    from uses u group by u.feature
  ),
  members as materialized (
    select m.id from w, private.admin_season_members(w.season_from, w.until_at) m
  ),
  -- Members only: a guest trying five questions is counted in the parts of the app, not as a student.
  active as (
    select distinct a.user_id from public.practice_answers a, w
    where a.answered_at >= w.since and a.answered_at < w.until_at and a.user_id in (select id from members)
  ),
  -- Days for the chart: the range itself, never fewer than 14, grouped by week once it is longer than 45 days.
  span as (
    select greatest(
             (w.season_from at time zone 'Africa/Lagos')::date,
             least((w.since at time zone 'Africa/Lagos')::date, ((w.until_at - interval '2 seconds') at time zone 'Africa/Lagos')::date - 13)
           ) as first_day,
           ((w.until_at - interval '2 seconds') at time zone 'Africa/Lagos')::date as last_day
    from w
  ),
  chart as (
    select first_day, last_day, case when last_day - first_day > 45 then 'week' else 'day' end as unit from span
  ),
  answered as (
    select date_trunc(c.unit, a.answered_at at time zone 'Africa/Lagos')::date as day, count(distinct a.user_id) as people
    from public.practice_answers a, chart c
    where a.answered_at >= c.first_day::timestamp at time zone 'Africa/Lagos' and a.user_id in (select id from members)
    group by 1
  ),
  steps as (
    select e.user_id as id,
      bool_or(e.name = 'install_step' and e.props ->> 'step' = 'offered') as offered,
      bool_or(e.name = 'install_step' and e.props ->> 'step' = 'tapped') as tapped,
      bool_or(e.name = 'install_step' and e.props ->> 'step' in ('installed', 'opened')) as installed,
      bool_or(e.name = 'reminder_ask') as asked
    from public.events e
    where e.name in ('install_step', 'reminder_ask') and e.user_id in (select id from members)
    group by e.user_id
  ),
  since_steps as (select min(at) as at from public.events where name in ('install_step', 'reminder_ask')),
  -- Whether each member who joined since counting began has practised on a later day than the one they joined.
  joined_back as (
    select p.id, exists (
             select 1 from public.practice_answers a
             where a.user_id = p.id and (a.answered_at at time zone 'Africa/Lagos')::date > (p.onboarded_at at time zone 'Africa/Lagos')::date) as back
    from public.profiles p, since_steps s
    where p.id in (select id from members) and p.onboarded_at >= s.at and p.onboarded_at < now() - interval '2 days'
  )
  select jsonb_build_object(
    'season', (select season from w),
    'funnel', (
      select jsonb_agg(jsonb_build_object('step', s.label, 'visitors', (
               select count(distinct e.visitor_id) from public.events e, w where e.name = s.name and e.at >= w.since and e.at < w.until_at)) order by s.ord)
      from (values
        (1, 'landing_view', 'Saw the landing page'),
        (2, 'start_click', 'Tapped Start practising'),
        (3, 'register_view', 'Opened Create account'),
        (4, 'register_submitted', 'Submitted sign-up'),
        (5, 'onboarding_done', 'Finished setup')
      ) s(ord, name, label)
    ),
    'members', (select count(*) from members),
    'joined', (select count(*) from public.profiles p, w
               where p.id in (select id from members) and p.onboarded_at >= w.since and p.onboarded_at < w.until_at),
    'joined_before', (select case when w.prev_at is not null then
        (select count(*) from public.profiles p
          where p.id in (select id from members) and p.onboarded_at >= w.prev_at and p.onboarded_at < w.since) end from w),
    'active', (select count(*) from active),
    'active_before', (select case when w.prev_at is not null then
        (select count(distinct a.user_id) from public.practice_answers a
          where a.user_id in (select id from members) and a.answered_at >= w.prev_at and a.answered_at < w.since) end from w),
    -- Practised in this range and had practised on an earlier day too.
    'returning', (
      select count(*) from active x
      where (select count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) from public.practice_answers a, w
             where a.user_id = x.user_id and a.answered_at < w.until_at) >= 2
    ),
    'payers', (select count(distinct y.user_id) from public.payments y, w where y.paid_at >= w.since and y.paid_at < w.until_at),
    'revenue_kobo', (select coalesce(sum(y.amount_kobo), 0) from public.payments y, w where y.paid_at >= w.since and y.paid_at < w.until_at),
    'features', coalesce((select jsonb_agg(to_jsonb(f) order by f.people desc, f.feature) from features f where f.people > 0), '[]'::jsonb),
    'people', (
      select jsonb_agg(jsonb_build_object('day', g.day::date, 'people', coalesce(x.people, 0)) order by g.day)
      from chart c
      cross join lateral generate_series(date_trunc(c.unit, c.first_day::timestamp), c.last_day::timestamp, ('1 ' || c.unit)::interval) g(day)
      left join answered x on x.day = g.day::date
    ),
    'unit', (select unit from chart),
    'install', (
      select jsonb_build_object(
        'since', (select at from since_steps),
        'offered', count(*) filter (where offered),
        'tapped', count(*) filter (where tapped),
        'installed', count(*) filter (where installed),
        'asked', count(*) filter (where asked),
        'turned_on', count(*) filter (where asked and exists (select 1 from public.push_subscriptions p where p.user_id = steps.id)),
        'compare', (
          select jsonb_build_object(
            'installed', count(*) filter (where coalesce(s.installed, false)),
            'installed_back', count(*) filter (where coalesce(s.installed, false) and j.back),
            'other', count(*) filter (where not coalesce(s.installed, false)),
            'other_back', count(*) filter (where not coalesce(s.installed, false) and j.back))
          from joined_back j left join steps s on s.id = j.id
        )
      )
      from steps
    ),
    'today', private.admin_today()
  )
$$;

-- Students page.
create function public.admin_students_window(p_season int default null, p_range text default '30d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  members as materialized (
    select m.id from w, private.admin_season_members(w.season_from, w.until_at) m
  ),
  rounds as (
    select s.user_id, count(*) as rounds from public.practice_sessions s, w
    where s.started_at >= w.since and s.started_at < w.until_at group by s.user_id
  ),
  done as (
    select a.user_id, count(*) as answered,
           count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) as days,
           max((a.answered_at at time zone 'Africa/Lagos')::date) as last
    from public.practice_answers a, w
    where a.answered_at >= w.season_from and a.answered_at < w.until_at
    group by a.user_id
  )
  select jsonb_build_object(
    'season', (select season from w),
    'total', (select count(*) from members),
    'users', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.last_active desc nulls last) from (
        select p.id, p.display_name as name, u.email, p.created_at as joined, p.premium_until,
               coalesce(g.last_practice_day::timestamptz, u.last_sign_in_at) as last_active,
               coalesce(s.rounds, 0) as rounds
        from members m
        join public.profiles p on p.id = m.id
        join auth.users u on u.id = m.id
        left join public.player_progress g on g.user_id = m.id
        left join rounds s on s.user_id = m.id
        order by coalesce(g.last_practice_day::timestamptz, u.last_sign_in_at) desc nulls last
        limit 1000
      ) r
    ), '[]'::jsonb),
    'boards', private.admin_leaderboards(),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'days', coalesce(d.days, 0), 'answered', coalesce(d.answered, 0), 'last', d.last,
        'tapped', exists (select 1 from public.events e where e.user_id = m.id and e.name = 'subscribe_tap'),
        'paid', exists (select 1 from public.payments pay where pay.user_id = m.id)))
      from members m left join done d on d.user_id = m.id
    ), '[]'::jsonb)
  )
$$;

-- Subjects page. Subjects and weak topics follow the range; reports and doubtful keys are jobs to do, so all time.
create function public.admin_subjects_window(p_season int default null, p_range text default 'all')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  base as (select public.admin_subjects() as s),
  answers as materialized (
    select q.subject_id, q.topic_id, a.user_id, a.is_correct
    from w, public.practice_answers a join public.questions q on q.id = a.question_id
    where a.answered_at >= w.since and a.answered_at < w.until_at
  )
  select base.s || jsonb_build_object(
    'season', (select season from w),
    'subjects', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.people desc, x.chose desc) from (
        select s.id, s.name,
               (select count(*) from public.student_subjects c, w
                 where c.subject_id = s.id and c.user_id in (select m.id from private.admin_season_members(w.season_from, w.until_at) m)) as chose,
               count(distinct a.user_id) as people,
               count(a.is_correct) as marked,
               count(*) filter (where a.is_correct) as correct
        from public.subjects s left join answers a on a.subject_id = s.id
        group by s.id, s.name
      ) x
      where x.chose > 0 or x.people > 0
    ), '[]'::jsonb),
    'weak', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.people desc, x.correct * 1.0 / x.marked) from (
        select t.id, t.name, s.id as subject_id, s.name as subject,
               count(distinct a.user_id) as people,
               count(a.is_correct) as marked,
               count(*) filter (where a.is_correct) as correct
        from answers a
        join public.topics t on t.id = a.topic_id
        join public.subjects s on s.id = t.subject_id
        group by t.id, t.name, s.id, s.name
        having count(distinct a.user_id) >= 10 and count(a.is_correct) > 0
           and count(*) filter (where a.is_correct) * 2 < count(a.is_correct)
        order by count(distinct a.user_id) desc
        limit 8
      ) x
    ), '[]'::jsonb)
  )
  from base
$$;

-- Phone app page. A "phone" is one installed copy. Days are Lagos days.
create function public.admin_app_window(p_season int default null, p_range text default '30d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  year as materialized (
    select e.* from public.app_events e, w where e.at >= w.season_from and e.at < w.until_at
  ),
  now_ as materialized (
    select y.* from year y, w where y.at >= w.since
  ),
  phones as (
    select n.install_id,
           bool_or(n.user_id is not null) as signed_in,
           bool_or(n.kind in ('session_completed', 'game_completed')) as finished,
           count(distinct (n.at at time zone 'Africa/Lagos')::date) as days
    from now_ n group by n.install_id
  ),
  latest as (
    select distinct on (install_id) install_id, platform, app_version from now_ order by install_id, at desc
  ),
  people as (
    select n.user_id,
           count(distinct (n.at at time zone 'Africa/Lagos')::date) as days,
           count(*) filter (where n.kind = 'session_completed') as rounds,
           coalesce(sum(private.safe_int(n.props ->> 'answered')) filter (where n.kind in ('session_completed', 'session_abandoned')), 0) as questions,
           count(*) filter (where n.kind = 'game_completed') as games,
           max(n.at) as last_seen,
           (array_agg(n.app_version order by n.at desc))[1] as version
    from now_ n where n.user_id is not null group by n.user_id
  ),
  active as (
    select distinct a.user_id from public.practice_answers a, w
    where a.answered_at >= w.since and a.answered_at < w.until_at
      and a.user_id in (select m.id from private.admin_season_members(w.season_from, w.until_at) m)
  ),
  days as (
    select (at at time zone 'Africa/Lagos')::date as day, count(distinct install_id) as phones,
           count(*) filter (where kind = 'session_completed') as rounds
    from year group by 1
  )
  select jsonb_build_object(
    'season', (select season from w),
    'totals', jsonb_build_object(
      'phones', (select count(*) from phones),
      'ever', (select count(distinct install_id) from year),
      'new', (select count(*) from (select install_id, min(at) as first_at from public.app_events group by install_id) f, w
               where f.first_at >= w.since and f.first_at < w.until_at),
      'students', (select count(*) from people),
      'rounds_started', (select count(*) from now_ where kind = 'session_started'),
      'rounds_finished', (select count(*) from now_ where kind = 'session_completed'),
      'questions', (select coalesce(sum(private.safe_int(props ->> 'answered')), 0) from now_ where kind in ('session_completed', 'session_abandoned')),
      'games', (select count(*) from now_ where kind = 'game_completed'),
      'subscribe_taps', (select count(distinct install_id) from now_ where kind = 'subscribe_tapped')
    ),
    'steps', (select jsonb_build_object(
      'opened', count(*),
      'signed_in', count(*) filter (where signed_in),
      'finished', count(*) filter (where signed_in and finished),
      'returned', count(*) filter (where signed_in and finished and days >= 2)
    ) from phones),
    -- Of the members who practised in this range, on any device, how many also used the phone app in it.
    'reach', jsonb_build_object(
      'practised', (select count(*) from active),
      'on_app', (select count(*) from active a where a.user_id in (select user_id from people)),
      'can_notify', (select count(distinct user_id) from public.device_push_tokens)
    ),
    'people', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.last_seen desc) from (
        select pe.user_id as id, pr.display_name as name, u.email, pe.days, pe.rounds, pe.questions, pe.games, pe.last_seen, pe.version
        from people pe
        join public.profiles pr on pr.id = pe.user_id
        join auth.users u on u.id = pe.user_id
        order by pe.last_seen desc
        limit 200
      ) x
    ), '[]'::jsonb),
    'modes', coalesce((
      select jsonb_agg(to_jsonb(m) order by m.started desc, m.mode) from (
        select coalesce(mode, 'other') as mode,
               count(*) filter (where kind = 'session_started') as started,
               count(*) filter (where kind = 'session_completed') as finished
        from now_ where kind in ('session_started', 'session_completed') group by 1
      ) m
    ), '[]'::jsonb),
    'screens', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.phones desc, s.views desc) from (
        select left(props ->> 'screen', 40) as screen, count(distinct install_id) as phones, count(*) as views
        from now_ where kind = 'screen_view' and coalesce(props ->> 'screen', '') <> ''
        group by 1 order by 2 desc, 3 desc limit 40
      ) s
    ), '[]'::jsonb),
    'versions', coalesce((
      select jsonb_agg(to_jsonb(v)) from (
        select platform, coalesce(app_version, 'unknown') as version, count(*) as phones from latest group by 1, 2
      ) v
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'phones', d.phones, 'rounds', d.rounds) order by d.day desc)
      from (select * from days, w where days.day >= (w.since at time zone 'Africa/Lagos')::date order by days.day desc limit 14) d
    ), '[]'::jsonb)
  )
$$;

revoke all on function private.admin_window(int, text), private.admin_season_members(timestamptz, timestamptz),
  public.admin_home_window(int, text), public.admin_students_window(int, text), public.admin_subjects_window(int, text),
  public.admin_app_window(int, text) from public, anon, authenticated;
grant execute on function public.admin_home_window(int, text), public.admin_students_window(int, text),
  public.admin_subjects_window(int, text), public.admin_app_window(int, text) to service_role;
