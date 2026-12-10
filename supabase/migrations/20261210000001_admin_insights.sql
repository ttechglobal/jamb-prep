-- Admin Overview: the numbers that say what students actually use and whether they come back.
-- Rules in ../jambprep-design/admin/SPEC.md. Everything comes with admin_home, so the page is still one call.

create function private.admin_insights(p_days int)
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
  select jsonb_build_object(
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

create or replace function public.admin_home(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 14), 1), 90);
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_since timestamptz := (v_today - (v_days - 1))::timestamp at time zone 'Africa/Lagos';
  v_prev timestamptz := (v_today - (2 * v_days - 1))::timestamp at time zone 'Africa/Lagos';
  v_overview jsonb := public.admin_overview_base(v_days);
begin
  return v_overview || public.admin_features(v_days) || jsonb_build_object(
    'insights', private.admin_insights(v_days),
    'joined_before', (select count(*) from public.profiles where onboarded_at >= v_prev and onboarded_at < v_since),
    'newcomers', (
      with fresh as (
        select p.id, p.referred_by is not null as referred
        from public.profiles p join auth.users u on u.id = p.id
        where p.onboarded_at >= v_since and not u.is_anonymous
      ),
      done as (
        select f.id, f.referred, count(a.user_id) as answers,
               count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) as days
        from fresh f left join public.practice_answers a on a.user_id = f.id
        group by f.id, f.referred
      )
      select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
        select referred, count(*) as joined,
               count(*) filter (where answers >= 1) as answered,
               count(*) filter (where answers >= 5) as practised,
               count(*) filter (where days >= 2) as returned
        from done group by referred
      ) x
    ),
    'likely', (
      with recent as (
        select s.user_id, count(*) as rounds,
               count(distinct (s.started_at at time zone 'Africa/Lagos')::date) as days,
               max(s.started_at) as last_active
        from public.practice_sessions s
        where s.started_at >= now() - interval '30 days'
        group by s.user_id
      ),
      tapped as (
        select distinct e.user_id from public.events e
        where e.name = 'subscribe_tap' and e.at >= now() - interval '30 days' and e.user_id is not null
      )
      select coalesce(jsonb_agg(to_jsonb(x) order by x.tapped desc, x.days desc, x.rounds desc), '[]'::jsonb) from (
        select p.id, p.display_name as name, u.email, coalesce(r.days, 0) as days, coalesce(r.rounds, 0) as rounds,
               r.last_active, t.user_id is not null as tapped, amb.name as ambassador
        from public.profiles p
        join auth.users u on u.id = p.id
        left join recent r on r.user_id = p.id
        left join tapped t on t.user_id = p.id
        left join public.ambassadors amb on amb.id = p.referred_by
        where p.onboarded_at is not null and not u.is_anonymous
          and (p.premium_until is null or p.premium_until <= now())
          and (r.days >= 3 or t.user_id is not null)
        order by t.user_id is not null desc, r.days desc nulls last, r.rounds desc nulls last
        limit 30
      ) x
    ),
    'subscribe', jsonb_build_object(
      'people', (select count(distinct visitor_id) from public.events where at >= v_since and name = 'subscribe_tap'),
      'counting_since', (select min(at) from public.events where name = 'subscribe_tap')
    )
  );
end;
$$;
