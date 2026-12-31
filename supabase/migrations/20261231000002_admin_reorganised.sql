-- The reorganised admin: a real "today", one list of what is waiting, who used the app and who joined, where members
-- come from, and money in and out. Rules: ../jambprep-design/admin/SPEC.md.
-- The live pages keep working before and after: admin_window only learns one more range, everything else is new.

-- As before (20261225000001), plus 'today': since midnight in Lagos, with the whole of yesterday as the period before.
create or replace function private.admin_window(p_season int, p_range text)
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
             when 'today' then date_trunc('day', (until_at - interval '1 second') at time zone 'Africa/Lagos') at time zone 'Africa/Lagos'
             when '24h' then until_at - interval '24 hours'
             when '7d' then until_at - interval '7 days'
             when '30d' then until_at - interval '30 days'
             else season_from
           end) as since
    from bounds
  )
  select season, season_from, since, until_at,
         case when since > season_from then greatest(season_from, since - case when p_range = 'today' then interval '1 day' else until_at - since end) end
  from cut
$$;

-- Where each member came from. One answer each: a code used beats everything, then a sponsor, then the monthly mock
-- ("new" as on the Mock page: first seen within 15 minutes before starting one), else they came directly.
create function private.admin_sources()
returns table (id uuid, source text, by_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         case when p.referred_by is not null then 'ambassador'
              when p.invited_by is not null then 'friend'
              when exists (select 1 from public.organisation_members o where o.user_id = p.id) then 'sponsor'
              when exists (select 1 from public.quiz_attempts q join public.quizzes z on z.id = q.quiz_id and z.open_to_all
                           where q.user_id = p.id and u.created_at >= q.started_at - interval '15 minutes') then 'mock'
              else 'direct' end,
         coalesce((select a.name from public.ambassadors a where a.id = p.referred_by),
                  (select f.display_name from public.profiles f where f.id = p.invited_by))
  from public.profiles p join auth.users u on u.id = p.id
  where p.onboarded_at is not null and not u.is_anonymous
$$;

-- Answer keys the owner has looked at and found right, so they stop being asked about.
create table public.checked_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  checked_at timestamptz not null default now()
);
alter table public.checked_keys enable row level security;
revoke all on public.checked_keys from anon, authenticated;
grant select, insert, update, delete on public.checked_keys to service_role;

-- The same test as admin_subjects: five answers or more, and almost nobody right or most on the same other option.
create function private.admin_doubtful()
returns table (question_id uuid, marked bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with picks as (
    select a.question_id, a.selected_option, a.is_correct, count(*) as n
    from public.practice_answers a where a.is_correct is not null group by 1, 2, 3
  ),
  per as (
    select p.question_id, sum(p.n)::bigint as marked, coalesce(sum(p.n) filter (where p.is_correct), 0) as correct,
           coalesce(max(p.n) filter (where not p.is_correct), 0) as top_wrong
    from picks p group by p.question_id
  )
  select per.question_id, per.marked from per
  where per.marked >= 5 and (per.correct < per.marked * 0.15 or per.top_wrong >= per.marked * 0.7)
    and not exists (select 1 from public.checked_keys c where c.question_id = per.question_id)
$$;

-- Jobs only the owner can do, for Today and the counts in the menu.
create function public.admin_waiting()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'payouts', (select jsonb_build_object('n', count(*), 'kobo', coalesce(sum(amount_kobo), 0), 'oldest', min(requested_at))
                from public.payout_requests where status = 'requested'),
    'rewards', (select jsonb_build_object('n', count(*), 'naira', coalesce(sum(naira), 0), 'oldest', min(created_at))
                from public.reward_redemptions where status = 'pending'),
    'resets', (select jsonb_build_object('n', count(*), 'oldest', min(created_at)) from public.password_reset_requests where status = 'open'),
    -- Several reports on one question are one job.
    'reports', (select jsonb_build_object('n', count(distinct question_id), 'oldest', min(created_at)) from public.question_reports where status = 'open'),
    'keys', (select jsonb_build_object('n', count(*)) from private.admin_doubtful()),
    'schools', (select jsonb_build_object('n', count(distinct school_id)) from public.school_devices where approved_at is null),
    'reminders', jsonb_build_object(
      'members', (select count(distinct s.user_id) from public.push_subscriptions s
                  join public.profiles p on p.id = s.user_id and p.onboarded_at is not null),
      'enabled', (select reminders_enabled from public.app_settings where id = 1),
      'last_sent', (select max(at) from public.reminder_log where slot <> 'manual'))
  )
$$;

-- Today page: the Overview numbers, who used the app, and the people behind them.
create function public.admin_today_page(p_season int default null, p_range text default 'today')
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
  -- Anything a person does leaves one of these behind, on the web or the phone app.
  seen as materialized (
    select x.user_id, bool_or(x.at >= w.since) as is_now, bool_or(x.at < w.since) as is_before,
           bool_or(x.on_app and x.at >= w.since) as on_app
    from w, lateral (
      select e.user_id, e.at, false as on_app from public.events e where e.user_id is not null and e.at >= coalesce(w.prev_at, w.since) and e.at < w.until_at
      union all
      select e.user_id, e.at, true from public.app_events e where e.user_id is not null and e.at >= coalesce(w.prev_at, w.since) and e.at < w.until_at
      union all
      select a.user_id, a.answered_at, false from public.practice_answers a where a.answered_at >= coalesce(w.prev_at, w.since) and a.answered_at < w.until_at
      union all
      select q.user_id, q.started_at, false from public.quiz_attempts q where q.started_at >= coalesce(w.prev_at, w.since) and q.started_at < w.until_at
    ) x
    group by x.user_id
  ),
  done as (
    select a.user_id, count(*) as answered, count(a.is_correct) as marked, count(*) filter (where a.is_correct) as correct, max(a.answered_at) as last
    from public.practice_answers a, w
    where a.answered_at >= w.since and a.answered_at < w.until_at
    group by a.user_id
  )
  select public.admin_home_window(p_season, p_range) || jsonb_build_object(
    'used', (select count(*) from seen where is_now and user_id in (select id from members)),
    'used_before', (select case when w.prev_at is not null then
        (select count(*) from seen where is_before and user_id in (select id from members)) end from w),
    'on_app', (select count(*) from seen where on_app and user_id in (select id from members)),
    'guests', (select count(*) from done where user_id not in (select id from members)),
    'revenue_before', (select case when w.prev_at is not null then
        (select coalesce(sum(y.amount_kobo), 0) from public.payments y where y.paid_at >= w.prev_at and y.paid_at < w.since) end from w),
    'practised', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.last desc) from (
        select d.user_id as id, p.display_name as name, u.email, d.answered, d.marked, d.correct, d.last, p.onboarded_at >= w.since as is_new
        from w, done d
        join members m on m.id = d.user_id
        join public.profiles p on p.id = d.user_id
        join auth.users u on u.id = d.user_id
        order by d.last desc limit 200
      ) x
    ), '[]'::jsonb),
    'newcomers', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.joined desc) from (
        select p.id, p.display_name as name, u.email, p.onboarded_at as joined, s.source, s.by_name,
               exists (select 1 from public.practice_answers a where a.user_id = p.id) as practised
        from w, public.profiles p
        join private.admin_sources() s on s.id = p.id
        join auth.users u on u.id = p.id
        where p.onboarded_at >= w.since and p.onboarded_at < w.until_at
        order by p.onboarded_at desc limit 200
      ) x
    ), '[]'::jsonb)
  )
$$;

-- Students pages: as admin_students_window, with where each came from and how many were active or joined in the range.
create function public.admin_students_page(p_season int default null, p_range text default '30d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  members as materialized (
    select m.id from w, private.admin_season_members(w.season_from, w.until_at) m
  )
  select public.admin_students_window(p_season, p_range) || jsonb_build_object(
    -- Ids, so the page can count them and list them.
    'active', coalesce((select jsonb_agg(distinct a.user_id) from public.practice_answers a, w
               where a.answered_at >= w.since and a.answered_at < w.until_at and a.user_id in (select id from members)), '[]'::jsonb),
    'joined', coalesce((select jsonb_agg(p.id) from public.profiles p, w
               where p.id in (select id from members) and p.onboarded_at >= w.since and p.onboarded_at < w.until_at), '[]'::jsonb),
    'sources', coalesce((select jsonb_object_agg(s.id, jsonb_build_object('source', s.source, 'by', s.by_name))
                         from private.admin_sources() s where s.id in (select id from members)), '{}'::jsonb)
  )
$$;

-- Growth: members who joined in the range by where they came from, and the sign-up steps.
create function public.admin_growth(p_season int default null, p_range text default '30d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  joined as materialized (
    select s.source,
           (select count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) from public.practice_answers a where a.user_id = p.id) as days,
           exists (select 1 from public.payments y where y.user_id = p.id) as paid
    from w, public.profiles p join private.admin_sources() s on s.id = p.id
    where p.onboarded_at >= w.since and p.onboarded_at < w.until_at
  )
  select jsonb_build_object(
    'season', (select season from w),
    'joined', (select count(*) from joined),
    'joined_before', (select case when w.prev_at is not null then
        (select count(*) from public.profiles p join private.admin_sources() s on s.id = p.id
          where p.onboarded_at >= w.prev_at and p.onboarded_at < w.since) end from w),
    'sources', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.joined desc, x.source) from (
        select source, count(*) as joined, count(*) filter (where days >= 1) as practised,
               count(*) filter (where days >= 2) as came_back, count(*) filter (where paid) as paid
        from joined group by source
      ) x
    ), '[]'::jsonb),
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
    )
  )
$$;

-- Money: requests waiting are all time, because they are jobs. What came in and went out follows the range.
create function public.admin_money(p_season int default null, p_range text default '30d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  paid_out as materialized (
    select x.id, a.name, 'payout' as kind, x.amount_kobo as kobo, x.paid_at as at, null::text as detail
    from public.payout_requests x join public.ambassadors a on a.id = x.ambassador_id, w
    where x.status = 'paid' and x.paid_at >= w.since and x.paid_at < w.until_at
    union all
    select r.id, coalesce(nullif(trim(p.display_name), ''), 'Student'), 'reward', r.naira * 100, r.resolved_at, r.network || ' ' || r.kind || ', ' || r.phone
    from public.reward_redemptions r left join public.profiles p on p.id = r.user_id, w
    where r.status = 'paid' and r.resolved_at >= w.since and r.resolved_at < w.until_at
  )
  select jsonb_build_object(
    'season', (select season from w),
    'in_kobo', (select coalesce(sum(y.amount_kobo), 0) from public.payments y, w where y.paid_at >= w.since and y.paid_at < w.until_at),
    'in_count', (select count(*) from public.payments y, w where y.paid_at >= w.since and y.paid_at < w.until_at),
    'out_kobo', (select coalesce(sum(kobo), 0) from paid_out),
    'out_count', (select count(*) from paid_out),
    -- Earned by ambassadors and not asked for yet.
    'later_kobo', (select coalesce(sum(greatest((r ->> 'earned_kobo')::bigint - (r ->> 'paid_out_kobo')::bigint - (r ->> 'requested_kobo')::bigint, 0)), 0)
                   from jsonb_array_elements(public.admin_ambassadors()) r),
    'payouts', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', a.name, 'email', a.email, 'kobo', x.amount_kobo, 'at', x.requested_at) order by x.requested_at)
      from public.payout_requests x join public.ambassadors a on a.id = x.ambassador_id where x.status = 'requested'
    ), '[]'::jsonb),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'name', coalesce(nullif(trim(p.display_name), ''), 'Student'), 'kind', r.kind,
                                          'network', r.network, 'phone', r.phone, 'naira', r.naira, 'at', r.created_at) order by r.created_at)
      from public.reward_redemptions r left join public.profiles p on p.id = r.user_id where r.status = 'pending'
    ), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.at desc) from (
        select y.id, y.user_id, p.display_name as name, u.email, y.amount_kobo as kobo, y.paid_at as at, p.premium_until, s.source, s.by_name
        from w, public.payments y
        join public.profiles p on p.id = y.user_id
        join auth.users u on u.id = y.user_id
        left join private.admin_sources() s on s.id = y.user_id
        where y.paid_at >= w.since and y.paid_at < w.until_at
        order by y.paid_at desc limit 300
      ) x
    ), '[]'::jsonb),
    'paid_out', coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc) from (select * from paid_out order by at desc limit 300) x), '[]'::jsonb)
  )
$$;

-- Questions pages: as admin_subjects_window, with the keys already checked left out.
create function public.admin_questions_page(p_season int default null, p_range text default 'all')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_subjects_window(p_season, p_range) || jsonb_build_object('suspect', coalesce((
    select jsonb_agg(private.admin_question(d.question_id) order by d.marked desc, d.question_id)
    from (select * from private.admin_doubtful() order by marked desc, question_id limit 20) d
  ), '[]'::jsonb))
$$;

-- Find a student from any page: part of a name, an email, or a phone number typed the usual way (0803...).
create function public.admin_find_student(p_query text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select lower(trim(coalesce(p_query, ''))) as text,
           regexp_replace(regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g'), '^(234|0)', '') as digits
  )
  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
    select p.id, p.display_name as name, u.email
    from q, public.profiles p join auth.users u on u.id = p.id
    where not u.is_anonymous and length(q.text) >= 2
      and (strpos(lower(coalesce(p.display_name, '')), q.text) > 0 or strpos(lower(coalesce(u.email, '')), q.text) > 0
           or (length(q.digits) >= 4 and strpos(coalesce(u.email, ''), q.digits) > 0))
    order by strpos(lower(coalesce(p.display_name, '')), q.text) = 1 desc, p.display_name
    limit 12
  ) x
$$;

revoke all on function private.admin_sources(), private.admin_doubtful(), public.admin_waiting(), public.admin_today_page(int, text),
  public.admin_students_page(int, text), public.admin_growth(int, text), public.admin_money(int, text),
  public.admin_questions_page(int, text), public.admin_find_student(text) from public, anon, authenticated;
grant execute on function public.admin_waiting(), public.admin_today_page(int, text), public.admin_students_page(int, text),
  public.admin_growth(int, text), public.admin_money(int, text), public.admin_questions_page(int, text),
  public.admin_find_student(text) to service_role;
