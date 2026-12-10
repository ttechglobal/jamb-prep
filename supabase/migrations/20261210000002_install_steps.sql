-- Counting installs and reminder asks, to see whether installing brings students back.
-- Rules in ../jambprep-design/install/SPEC.md.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'subscribe_tap', 'section_view', 'install_step', 'reminder_ask') then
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

create or replace function private.admin_insights(p_days int)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with bounds as (
    select (now() at time zone 'Africa/Lagos')::date as today
  ),
  w as (
    select today,
           (today - (p_days - 1))::timestamp at time zone 'Africa/Lagos' as since,
           (today - (2 * p_days - 1))::timestamp at time zone 'Africa/Lagos' as prev
    from bounds
  ),
  -- One row per thing a person did: a round, a lesson opened, a part of the app visited.
  uses as (
    select case when s.config ? 'planKey' then 'plan' when s.config ? 'unitIds' then 'topics' else s.mode::text end as feature,
           s.user_id::text as who, s.started_at >= w.since as is_now, true as is_round,
           s.status = 'submitted' as finished,
           not exists (select 1 from public.practice_answers a where a.session_id = s.id) as unanswered
    from public.practice_sessions s, w
    where s.started_at >= w.prev
    union all
    select 'lessons', o.who, o.is_now, true,
           exists (select 1 from public.read_completions c where c.user_id = o.user_id and c.lesson_id::text = o.lesson),
           false
    from (
      select distinct coalesce(e.user_id::text, e.visitor_id) as who, e.user_id, e.props ->> 'lesson' as lesson,
             e.at >= w.since as is_now
      from public.events e, w
      where e.name = 'lesson_open' and e.at >= w.prev
    ) o
    union all
    select case when e.props ->> 'section' like 'game:%' then 'games' else e.props ->> 'section' end,
           coalesce(e.user_id::text, e.visitor_id), e.at >= w.since, false, false, false
    from public.events e, w
    where e.name = 'section_view' and e.at >= w.prev
      and (e.props ->> 'section' like 'game:%' or e.props ->> 'section' in ('ranks', 'progress'))
    union all
    -- A game keeps only its latest save, so this counts for the running period and never for the one before.
    select 'games', g.user_id::text, true, false, false, false
    from public.game_progress g, w where g.updated_at >= w.since
    union all
    select 'novel', n.user_id::text, n.completed_at >= w.since, false, false, false
    from public.novel_progress n, w where n.completed_at >= w.prev
    union all
    select 'quiz', q.user_id::text, q.started_at >= w.since, true, q.submitted_at is not null, false
    from public.quiz_attempts q, w where q.started_at >= w.prev
  ),
  -- When each feature started to be counted. A period before that shows nothing, not zero.
  counted_from as (
    select 'lessons' as feature, (select min(at) from public.events where name = 'lesson_open') as at
    union all select 'ranks', (select min(at) from public.events where name = 'section_view')
    union all select 'progress', (select min(at) from public.events where name = 'section_view')
    union all select 'games', 'infinity'::timestamptz
  ),
  features as (
    select u.feature,
      count(distinct u.who) filter (where u.is_now) as people,
      case when max(f.at) is null or max(f.at) <= max(w.prev) then count(distinct u.who) filter (where not u.is_now) end as before,
      count(*) filter (where u.is_now and u.is_round) as started,
      count(*) filter (where u.is_now and u.is_round and u.finished) as finished,
      count(*) filter (where u.is_now and u.is_round and u.unanswered) as unanswered
    from uses u cross join w left join counted_from f on f.feature = u.feature
    group by u.feature
  ),
  members as (
    select p.id, p.referred_by, p.onboarded_at, (p.onboarded_at at time zone 'Africa/Lagos')::date as d0
    from public.profiles p join auth.users u on u.id = p.id
    where p.onboarded_at is not null and not u.is_anonymous
  ),
  days as (
    select a.user_id, (a.answered_at at time zone 'Africa/Lagos')::date as day, count(*) as answers
    from public.practice_answers a
    where a.user_id in (select id from members)
    group by 1, 2
  ),
  journey as (
    select m.id, date_trunc('week', m.d0)::date as week, m.d0,
      coalesce(sum(d.answers), 0) as answers,
      coalesce(bool_or(d.day > m.d0), false) as ever_back,
      coalesce(bool_or(d.day between m.d0 + 1 and m.d0 + 7), false) as back,
      coalesce(bool_or(d.day between m.d0 + 8 and m.d0 + 14), false) as week2
    from members m left join days d on d.user_id = m.id
    group by m.id, m.d0
  )
  ,
  -- Install and reminder steps each member has reached.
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
  since_steps as (
    select min(at) as at from public.events where name in ('install_step', 'reminder_ask')
  )
  select jsonb_build_object(
    'install', (
      select jsonb_build_object(
        'since', (select at from since_steps),
        'offered', count(*) filter (where offered),
        'tapped', count(*) filter (where tapped),
        'installed', count(*) filter (where installed),
        'asked', count(*) filter (where asked),
        'turned_on', count(*) filter (where asked and exists (select 1 from public.push_subscriptions p where p.user_id = steps.id)),
        -- Only members who joined since counting began and have had a later day, so older ones do not tilt it.
        'compare', (
          select jsonb_build_object(
            'installed', count(*) filter (where coalesce(s.installed, false)),
            'installed_back', count(*) filter (where coalesce(s.installed, false) and j.ever_back),
            'other', count(*) filter (where not coalesce(s.installed, false)),
            'other_back', count(*) filter (where not coalesce(s.installed, false) and j.ever_back))
          from journey j
          join members m on m.id = j.id
          left join steps s on s.id = j.id
          cross join w
          where m.onboarded_at >= (select at from since_steps) and j.d0 <= w.today - 2
        )
      )
      from steps
    ),
    'active', (select count(distinct a.user_id) from public.practice_answers a, w where a.answered_at >= w.since),
    'active_before', (select count(distinct a.user_id) from public.practice_answers a, w where a.answered_at >= w.prev and a.answered_at < w.since),
    'features', coalesce((select jsonb_agg(to_jsonb(f) order by f.people desc, f.feature) from features f where f.people > 0 or f.before > 0), '[]'::jsonb),
    -- The last six joining weeks. back_open / week2_open: there is still time for more of them to return.
    'cohorts', coalesce((
      select jsonb_agg(to_jsonb(c) order by c.week desc) from (
        select j.week, count(*) as joined,
          count(*) filter (where j.answers >= 5) as practised,
          count(*) filter (where j.back) as back,
          count(*) filter (where j.week2) as week2,
          j.week + 6 + 7 >= max(w.today) as back_open,
          j.week + 6 + 14 >= max(w.today) as week2_open
        from journey j, w
        group by j.week order by j.week desc limit 6
      ) c
    ), '[]'::jsonb),
    -- Members who have had at least one later day to come back on.
    'reminders', (
      select jsonb_build_object(
        'on', count(*) filter (where on_), 'on_back', count(*) filter (where on_ and ever_back),
        'off', count(*) filter (where not on_), 'off_back', count(*) filter (where not on_ and ever_back))
      from (
        select j.ever_back, exists (select 1 from public.push_subscriptions s where s.user_id = j.id) as on_
        from journey j, w where j.d0 <= w.today - 2
      ) x
    ),
    'sources', (
      select jsonb_build_object(
        'joined', count(*),
        'referred', count(*) filter (where m.referred_by is not null),
        'top', (
          select jsonb_build_object('name', amb.name, 'joined', count(*))
          from members m2 join public.ambassadors amb on amb.id = m2.referred_by, w
          where m2.onboarded_at >= w.since
          group by amb.id, amb.name order by count(*) desc limit 1
        ))
      from members m, w where m.onboarded_at >= w.since
    ),
    -- Finished Quick Five rounds by how many were right, 0 to 5.
    'scores', (
      select jsonb_agg(coalesce(c.n, 0) order by g.score)
      from generate_series(0, 5) g(score)
      left join (
        select s.correct_count, count(*) as n from public.practice_sessions s, w
        where s.mode = 'quick_five' and s.status = 'submitted' and s.started_at >= w.since
        group by 1
      ) c on c.correct_count = g.score
    )
  )
$$;
