-- The redesigned admin pages: what to do today, what to write next, who to message, and whose students stay.
-- Design in ../jambprep-design/admin/SPEC.md. Only adds to what the pages already read.

-- Things on the Overview that need doing, and how many different people answered on each of the last 14 days.
create function private.admin_today()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as (select (now() at time zone 'Africa/Lagos')::date as today),
  members as (
    select p.id from public.profiles p join auth.users u on u.id = p.id
    where p.onboarded_at is not null and not u.is_anonymous
  ),
  once as (
    select a.user_id, max((a.answered_at at time zone 'Africa/Lagos')::date) as last,
           count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) as days
    from public.practice_answers a join members m on m.id = a.user_id
    group by a.user_id
  )
  select jsonb_build_object(
    'quiet_once', (select count(*) from once, w where once.days = 1 and w.today - once.last >= 2),
    'reports', (select count(*) from public.question_reports where status = 'open'),
    'reminder_members', (select count(distinct s.user_id) from public.push_subscriptions s join members m on m.id = s.user_id),
    -- A send made by the 7am or 6pm job, not one pressed by hand.
    'reminder_last_sent', (select max(at) from public.reminder_log where slot <> 'manual'),
    'people', (
      select jsonb_agg(jsonb_build_object('day', g.day::date, 'people', coalesce(x.people, 0)) order by g.day)
      from w
      cross join generate_series(w.today - 13, w.today, interval '1 day') g(day)
      left join (
        select (answered_at at time zone 'Africa/Lagos')::date as day, count(distinct user_id) as people
        from public.practice_answers where answered_at >= now() - interval '15 days' group by 1
      ) x on x.day = g.day::date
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
    'today', private.admin_today(),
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

-- A question as the admin needs to see it to judge it: what was asked, the options and the keyed answer.
create function private.admin_question(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', q.id, 'subject', s.name, 'topic', t.name, 'year', q.year,
    'instruction', q.instruction, 'stem', q.stem, 'options', q.options, 'correct', sol.correct_option,
    'context', (select c.blocks from public.shared_contexts c where c.id = q.context_id),
    -- How many chose each option.
    'picked', coalesce((
      select jsonb_object_agg(x.selected_option, x.n)
      from (select selected_option, count(*) as n from public.practice_answers where question_id = q.id and is_correct is not null group by 1) x
    ), '{}'::jsonb)
  )
  from public.questions q
  join public.subjects s on s.id = q.subject_id
  left join public.topics t on t.id = q.topic_id
  left join public.question_solutions sol on sol.question_id = q.id
  where q.id = p_id
$$;

-- The Subjects page in one call. All time.
create function public.admin_subjects()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with answers as materialized (
    select q.subject_id, q.topic_id, a.question_id, a.user_id, a.selected_option, a.is_correct
    from public.practice_answers a join public.questions q on q.id = a.question_id
  ),
  -- Only marked answers say whether a question was got right.
  per_question as (
    select question_id, count(*) as marked, count(*) filter (where is_correct) as correct
    from answers where is_correct is not null group by question_id
  ),
  wrong as (
    select question_id, max(n) as top_wrong
    from (select question_id, selected_option, count(*) as n from answers where is_correct = false group by 1, 2) x
    group by question_id
  ),
  -- Five answers or more, and either almost nobody is right or most pick the same other option.
  suspect as (
    select p.question_id, p.marked
    from per_question p left join wrong w using (question_id)
    where p.marked >= 5 and (p.correct < p.marked * 0.15 or coalesce(w.top_wrong, 0) >= p.marked * 0.7)
    order by p.marked desc
    limit 20
  )
  select jsonb_build_object(
    'subjects', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.chose desc, x.people desc) from (
        select s.id, s.name,
               (select count(*) from public.student_subjects c join public.profiles p on p.id = c.user_id
                 where c.subject_id = s.id and p.onboarded_at is not null) as chose,
               count(distinct a.user_id) as people,
               count(a.is_correct) as marked,
               count(*) filter (where a.is_correct) as correct
        from public.subjects s left join answers a on a.subject_id = s.id
        group by s.id, s.name
      ) x
      where x.chose > 0 or x.people > 0
    ), '[]'::jsonb),
    -- Topics at least 10 people have answered and get right less than half the time.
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
    ), '[]'::jsonb),
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'reason', r.reason, 'note', r.note,
                                          'question', private.admin_question(r.question_id)) order by r.created_at)
      from (select * from public.question_reports where status = 'open' order by created_at limit 30) r
    ), '[]'::jsonb),
    'suspect', coalesce((
      select jsonb_agg(private.admin_question(question_id) order by marked desc) from suspect
    ), '[]'::jsonb),
    'checked', (select count(*) from per_question where marked >= 5),
    -- Every topic of the weak ones' subjects, to match Read lessons to them.
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'subjectId', subject_id, 'name', name) order by subject_id, sort_order)
      from public.topics where active
    ), '[]'::jsonb)
  )
$$;

-- What each member has done, for the groups on the Students page.
create function private.admin_activity()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with done as (
    select user_id, count(*) as answered,
           count(distinct (answered_at at time zone 'Africa/Lagos')::date) as days,
           max((answered_at at time zone 'Africa/Lagos')::date) as last
    from public.practice_answers group by user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'days', coalesce(d.days, 0), 'answered', coalesce(d.answered, 0), 'last', d.last,
    'tapped', exists (select 1 from public.events e where e.user_id = p.id and e.name = 'subscribe_tap'),
    'paid', exists (select 1 from public.payments pay where pay.user_id = p.id)
  )), '[]'::jsonb)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join done d on d.user_id = p.id
  where p.onboarded_at is not null and not u.is_anonymous
$$;

create or replace function public.admin_users_page(p_days int default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_users_list(p_days)
      || jsonb_build_object('boards', private.admin_leaderboards(), 'activity', private.admin_activity())
$$;

-- As before, plus how many of each ambassador's students answered on a second day.
create or replace function public.admin_ambassadors_page()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with referred as materialized (
    select p.referred_by as by, (p.created_at at time zone 'Africa/Lagos')::date as day, private.has_practised(p.id) as practised,
           (select count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) from public.practice_answers a where a.user_id = p.id) >= 2 as came_back
    from public.profiles p join auth.users u on u.id = p.id
    where p.referred_by is not null and not u.is_anonymous
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(a.row || jsonb_build_object(
        'practised', (select count(*) from referred r where r.by = (a.row ->> 'id')::uuid and r.practised),
        'came_back', (select count(*) from referred r where r.by = (a.row ->> 'id')::uuid and r.came_back)
      ) order by a.ord)
      from jsonb_array_elements(public.admin_ambassadors()) with ordinality a(row, ord)
    ), '[]'::jsonb),
    'referrals', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.day) from (
        select by, day, count(*) as n, count(*) filter (where practised) as practised from referred group by by, day
      ) x
    ), '[]'::jsonb)
  )
$$;

revoke all on function private.admin_today(), private.admin_question(uuid), private.admin_activity(), public.admin_subjects()
  from public, anon, authenticated;
grant execute on function public.admin_subjects() to service_role;
