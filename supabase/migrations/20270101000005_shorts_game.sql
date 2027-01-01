-- The Shorts game break: record that it was offered and played (once a day each), and show both to the admin.
-- Rules: ../jambprep-design/shorts/SPEC.md. Same names and arguments as before, so grants stay.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'lesson_stop', 'subscribe_tap', 'section_view', 'install_step', 'reminder_ask', 'invite_shared', 'mock_signup', 'shorts_open', 'shorts_premium_shown', 'shorts_premium_tap', 'shorts_share', 'shorts_game_shown', 'shorts_game_play', 'share_open') then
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

create or replace function public.admin_shorts(p_season int default null, p_range text default '7d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  members as materialized (select m.id from w, private.admin_season_members(w.season_from, w.until_at) m),
  launch as materialized (select min(started_at) as at from public.practice_sessions where config ? 'shorts'),
  -- Every answer a member gave this year, once. Visits, minutes and the before-and-after all come from it.
  mine as materialized (
    select a.user_id, a.answered_at, a.question_id, a.selected_option,
      (a.answered_at at time zone 'Africa/Lagos')::date as day,
      case when s.config ? 'shorts' then 'shorts' when s.config ? 'planKey' then 'plan' when s.config ? 'unitIds' then 'topics' else s.mode::text end as feature,
      -- Seconds since the answer before. A gap over 5 minutes is time away, not time practising.
      extract(epoch from a.answered_at - lag(a.answered_at) over (partition by a.user_id order by a.answered_at)) as gap
    from public.practice_answers a
    join public.practice_sessions s on s.id = a.session_id, w
    where a.answered_at >= w.season_from and a.answered_at < w.until_at and a.user_id in (select id from members)
  ),
  ans as materialized (select m.* from mine m, w where m.answered_at >= w.since and m.answered_at < w.until_at),
  opened as materialized (
    select e.user_id from public.events e, w
    where e.name = 'shorts_open' and e.at >= w.since and e.at < w.until_at and e.user_id in (select id from members)
    union
    select user_id from ans where feature = 'shorts'
  ),
  used as (
    select e.user_id from public.events e, w
    where e.at >= w.since and e.at < w.until_at and e.user_id in (select id from members)
    union select user_id from ans
    union select user_id from opened
  ),
  -- A visit is a run of Shorts answers with no gap of 30 minutes.
  visits as (
    select user_id, visit, count(*) as n, extract(epoch from max(answered_at) - min(answered_at)) / 60 as minutes
    from (
      select user_id, answered_at,
        sum(case when pause is null or pause > interval '30 minutes' then 1 else 0 end) over (partition by user_id order by answered_at) as visit
      from (
        select user_id, answered_at, answered_at - lag(answered_at) over (partition by user_id order by answered_at) as pause
        from ans where feature = 'shorts'
      ) g
    ) v
    group by user_id, visit
  ),
  students as (
    select user_id, bool_or(feature = 'shorts') as uses_shorts, count(*) as answered, count(distinct day) as days,
      coalesce(sum(gap) filter (where gap <= 300), 0) / 60 as minutes,
      count(*) filter (where feature = 'shorts') as in_shorts,
      count(distinct day) filter (where feature = 'shorts') as shorts_days
    from ans group by user_id
  ),
  -- Learning: a Shorts answer to a question (or a copy of it) the student got wrong or skipped before.
  history as (
    select m.user_id, q.content_hash, m.answered_at as at, m.selected_option = so.correct_option as ok, m.feature = 'shorts' as in_shorts
    from mine m
    join public.questions q on q.id = m.question_id
    join public.question_solutions so on so.question_id = q.id
    where m.user_id in (select user_id from ans where feature = 'shorts')
    union all
    select k.user_id, q.content_hash, k.skipped_at, false, false
    from public.shorts_skips k
    join public.questions q on q.id = k.question_id
    where k.user_id in (select user_id from ans where feature = 'shorts')
  ),
  again as (
    select h.ok
    from (select *, lag(ok) over (partition by user_id, content_hash order by at) as before from history) h, w
    where h.in_shorts and h.before = false and h.at >= w.since
  ),
  -- The 7 days before Shorts was first used, against the last 7 days.
  periods as (
    select 'before' as name, l.at - interval '7 days' as from_at, l.at as to_at from launch l where l.at is not null
    union all
    select 'now', now() - interval '7 days', now() + interval '1 second'
  ),
  compared as (
    select p.name, count(distinct m.user_id) as students, count(*) as answered,
      count(distinct (m.user_id, m.day)) as student_days,
      coalesce(sum(m.gap) filter (where m.gap <= 300), 0) / 60 as minutes
    from periods p
    join mine m on m.answered_at >= p.from_at and m.answered_at < p.to_at
    group by p.name
  )
  select jsonb_build_object(
    'funnel', jsonb_build_object(
      'used', (select count(*) from used),
      'opened', (select count(*) from opened),
      'one', (select count(*) from students where in_shorts >= 1),
      'five', (select count(*) from students where in_shorts >= 5),
      'ten', (select count(*) from students where in_shorts >= 10),
      'twenty', (select count(*) from students where in_shorts >= 20)),
    'ends', (select jsonb_build_object(
      'first', count(*) filter (where n < 5), 'set', count(*) filter (where n = 5),
      'second', count(*) filter (where n between 6 and 10), 'more', count(*) filter (where n between 11 and 20),
      'long', count(*) filter (where n > 20)) from visits),
    'answered', (select count(*) from ans where feature = 'shorts'),
    'allAnswered', (select count(*) from ans),
    'visits', (select count(*) from visits),
    'perVisit', (select percentile_disc(0.5) within group (order by n) from visits),
    'minutesPerVisit', (select round((percentile_cont(0.5) within group (order by minutes))::numeric, 1) from visits),
    'returned', (select count(*) from students where shorts_days > 1),
    'learning', (select jsonb_build_object('met', count(*), 'right', count(*) filter (where ok)) from again),
    'byFeature', (select coalesce(jsonb_agg(jsonb_build_object('feature', feature, 'answered', n) order by n desc), '[]'::jsonb)
                  from (select feature, count(*) as n from ans group by feature) f),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('shorts', uses_shorts, 'students', n, 'answered', answered, 'days', days, 'minutes', minutes) order by uses_shorts desc), '[]'::jsonb)
               from (select uses_shorts, count(*) as n, round(avg(answered), 1) as answered, round(avg(days), 1) as days, round(avg(minutes)::numeric, 1) as minutes
                     from students group by uses_shorts) g),
    'compared', (select coalesce(jsonb_object_agg(name, jsonb_build_object('students', students,
                   'answered', round(answered::numeric / nullif(students, 0), 1), 'days', round(student_days::numeric / nullif(students, 0), 1),
                   'minutes', round((minutes / nullif(students, 0))::numeric, 1))), '{}'::jsonb)
                 from compared),
    'launchedAt', (select at from launch),
    'weekPassed', (select coalesce(at <= now() - interval '7 days', false) from launch),
    'gameShown', (select count(distinct e.user_id) from public.events e, w where e.name = 'shorts_game_shown' and e.at >= w.since and e.at < w.until_at and e.user_id in (select id from members)),
    'gamePlayed', (select count(distinct e.user_id) from public.events e, w where e.name = 'shorts_game_play' and e.at >= w.since and e.at < w.until_at and e.user_id in (select id from members)),
    'shares', (select count(*) from public.question_shares s, w where s.created_at >= w.since and s.created_at < w.until_at),
    'linkOpens', (select count(distinct e.visitor_id) from public.events e, w where e.name = 'share_open' and e.at >= w.since and e.at < w.until_at),
    'linkSignups', (select count(distinct e.visitor_id) from public.events e, w
                    where e.name = 'share_open' and e.at >= w.since and e.at < w.until_at
                      and exists (select 1 from public.events r where r.visitor_id = e.visitor_id and r.name = 'register_submitted' and r.at > e.at)),
    'premiumShown', (select count(distinct e.user_id) from public.events e, w where e.name = 'shorts_premium_shown' and e.at >= w.since and e.at < w.until_at),
    'premiumTapped', (select count(distinct e.user_id) from public.events e, w where e.name = 'shorts_premium_tap' and e.at >= w.since and e.at < w.until_at)
  );
$$;
