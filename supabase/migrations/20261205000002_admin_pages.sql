-- Admin: one call per page, and the numbers that show whether students actually practise.
--  * admin_home: the whole Overview in one call, with new students' first steps (referred and direct) and the free
--    students most likely to pay.
--  * admin_users_page: the student list plus the XP leaderboards, ready to share.
--  * admin_ambassadors_page: ambassadors with how many of their students practise, and sign-ups per day for the
--    top boards (instead of the server downloading every referred profile).
--  * The website now reports a tap on Subscribe.
-- The older admin functions stay, so the site that is live now keeps working until it is redeployed.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'subscribe_tap') then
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

-- "Practised" everywhere in the admin means a member who has answered at least five questions.
create function private.has_practised(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) = 5 from (select 1 from public.practice_answers where user_id = p_user limit 5) a
$$;

create function public.admin_home(p_days int default 14)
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

-- The funnel, practice per day and member numbers. The same figures as admin_overview, but practice per day reads
-- the rounds once for the whole period instead of twice for every day shown.
create function public.admin_overview_base(p_days int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_since timestamptz := (v_today - (p_days - 1))::timestamp at time zone 'Africa/Lagos';
  v_funnel jsonb;
  v_daily jsonb;
  v_users jsonb;
begin
  with counted as (
    select name, count(distinct visitor_id) as n from public.events where at >= v_since group by name
  )
  select jsonb_agg(jsonb_build_object('step', s.label, 'visitors', coalesce(c.n, 0)) order by s.ord) into v_funnel
  from (values
    (1, 'landing_view', 'Saw the landing page'),
    (2, 'start_click', 'Tapped Start practising'),
    (3, 'register_view', 'Opened Create account'),
    (4, 'register_submitted', 'Submitted sign-up'),
    (5, 'onboarding_done', 'Finished setup')
  ) s(ord, name, label)
  left join counted c on c.name = s.name;

  with rounds as (
    select (started_at at time zone 'Africa/Lagos')::date as day, count(*) as rounds, count(distinct user_id) as active
    from public.practice_sessions where started_at >= v_since group by 1
  ),
  joins as (
    select (onboarded_at at time zone 'Africa/Lagos')::date as day, count(*) as joined
    from public.profiles where onboarded_at >= v_since group by 1
  )
  select jsonb_agg(jsonb_build_object('day', g.day::date, 'rounds', coalesce(r.rounds, 0), 'active', coalesce(r.active, 0), 'joined', coalesce(j.joined, 0)) order by g.day)
  into v_daily
  from generate_series(v_today - (p_days - 1), v_today, interval '1 day') g(day)
  left join rounds r on r.day = g.day::date
  left join joins j on j.day = g.day::date;

  select jsonb_build_object(
    'members', (select count(*) from public.profiles where onboarded_at is not null),
    'joined', (select count(*) from public.profiles where onboarded_at >= v_since),
    'active_today', (select count(distinct s.user_id) from public.practice_sessions s join auth.users u on u.id = s.user_id
                      where not u.is_anonymous and s.started_at >= v_today::timestamp at time zone 'Africa/Lagos'),
    'active_7d', (select count(distinct s.user_id) from public.practice_sessions s join auth.users u on u.id = s.user_id
                   where not u.is_anonymous and s.started_at >= now() - interval '7 days'),
    'practised_on_2plus_days', (select count(*) from (
        select s.user_id from public.practice_sessions s join auth.users u on u.id = s.user_id
        where not u.is_anonymous and s.started_at >= v_since
        group by s.user_id having count(distinct (s.started_at at time zone 'Africa/Lagos')::date) >= 2) r),
    'premium_active', (select count(*) from public.profiles where premium_until > now()),
    'payers', (select count(distinct user_id) from public.payments),
    'revenue_kobo', (select coalesce(sum(amount_kobo), 0) from public.payments)
  ) into v_users;

  return jsonb_build_object('days', p_days, 'funnel', v_funnel, 'daily', v_daily, 'users', v_users);
end;
$$;

-- Top students by XP for the last eight weeks (Monday to Sunday) and six calendar months, Lagos time. The same
-- students and names as the leaderboard in the app: first name and last initial, without guests or anyone who
-- turned the leaderboard off. back = 0 is the period still running.
create function private.admin_leaderboards()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with now_lagos as (select now() at time zone 'Africa/Lagos' as t),
  periods as (
    select 'week' as span, b as back, date_trunc('week', t) - make_interval(weeks => b) as start, interval '1 week' as length
    from now_lagos, generate_series(0, 7) b
    union all
    select 'month', b, date_trunc('month', t) - make_interval(months => b), interval '1 month'
    from now_lagos, generate_series(0, 5) b
  ),
  totals as (
    select p.span, p.back, x.user_id, sum(x.xp)::int as xp
    from periods p
    join public.xp_log x on x.at >= p.start at time zone 'Africa/Lagos' and x.at < (p.start + p.length) at time zone 'Africa/Lagos'
    group by p.span, p.back, x.user_id
  ),
  ranked as (
    select t.span, t.back, t.user_id, t.xp, private.leaderboard_name(pr.display_name) as name,
           rank() over (partition by t.span, t.back order by t.xp desc) as place
    from totals t
    join public.profiles pr on pr.id = t.user_id
    join auth.users u on u.id = t.user_id
    where pr.show_on_leaderboard and pr.display_name is not null and not u.is_anonymous
  )
  select jsonb_agg(jsonb_build_object(
    'span', p.span, 'back', p.back, 'start', p.start::date, 'end', (p.start + p.length)::date - 1,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.user_id, 'name', r.name, 'xp', r.xp, 'place', r.place) order by r.place, r.name)
      from ranked r where r.span = p.span and r.back = p.back and r.place <= 10
    ), '[]'::jsonb)
  ) order by p.span, p.back)
  from periods p
$$;

create function public.admin_users_page(p_days int default 30)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.admin_users_list(p_days) || jsonb_build_object('boards', private.admin_leaderboards())
$$;

create function public.admin_ambassadors_page()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with referred as materialized (
    select p.referred_by as by, (p.created_at at time zone 'Africa/Lagos')::date as day, private.has_practised(p.id) as practised
    from public.profiles p join auth.users u on u.id = p.id
    where p.referred_by is not null and not u.is_anonymous
  )
  select jsonb_build_object(
    'rows', coalesce((
      select jsonb_agg(a.row || jsonb_build_object('practised', (select count(*) from referred r where r.by = (a.row ->> 'id')::uuid and r.practised)) order by a.ord)
      from jsonb_array_elements(public.admin_ambassadors()) with ordinality a(row, ord)
    ), '[]'::jsonb),
    'referrals', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.day) from (
        select by, day, count(*) as n, count(*) filter (where practised) as practised from referred group by by, day
      ) x
    ), '[]'::jsonb)
  )
$$;

revoke all on function
  private.has_practised(uuid),
  private.admin_leaderboards(),
  public.admin_home(int),
  public.admin_overview_base(int),
  public.admin_users_page(int),
  public.admin_ambassadors_page()
from public, anon, authenticated;
grant execute on function
  public.admin_home(int),
  public.admin_users_page(int),
  public.admin_ambassadors_page()
to service_role;
