-- 12 Dec 2026. Leaderboard pages and movement, total members on the admin Overview, and who is inviting on the
-- admin Rewards page.

-- Leaderboard ----------------------------------------------------------------------

-- Adds paging (p_offset, p_limit), how each place moved since the end of yesterday (Lagos), the number of students on
-- the board, and the XP the caller needs to pass the next one. A call with only p_period, as the mobile app makes,
-- still gets the top 20.
drop function public.get_leaderboard(text);

create function public.get_leaderboard(p_period text default 'week', p_offset int default 0, p_limit int default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_period text := case when p_period in ('week', 'month', 'all') then p_period else 'week' end;
  v_since timestamptz := case v_period
    when 'week' then date_trunc('week', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos'
    when 'month' then date_trunc('month', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos'
    else '-infinity'::timestamptz
  end;
  v_today timestamptz := date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_me uuid := auth.uid();
  v_result jsonb;
begin
  with totals as (
    select x.user_id, sum(x.xp)::int as xp, (sum(x.xp) filter (where x.at < v_today))::int as xp_before
    from public.xp_log x
    join public.profiles p on p.id = x.user_id
    join auth.users u on u.id = x.user_id
    where x.at >= v_since and p.show_on_leaderboard and p.display_name is not null and not u.is_anonymous
    group by x.user_id
  ),
  ranked as (
    select t.user_id, t.xp,
           rank() over (order by t.xp desc) as rank,
           case when t.xp_before is not null then rank() over (order by t.xp_before desc nulls last) end as rank_before
    from totals t
  )
  select jsonb_build_object(
    'period', v_period,
    'since', case when v_period = 'all' then null else v_since end,
    'total', (select count(*) from ranked),
    'compared', exists (select 1 from ranked where rank_before is not null),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'rank', r.rank, 'name', private.leaderboard_name(p.display_name), 'xp', r.xp,
        'move', r.rank_before - r.rank, 'me', coalesce(r.user_id = v_me, false)
      ) order by r.rank, r.user_id)
      from (select * from ranked order by rank, user_id offset v_offset limit v_limit) r
      join public.profiles p on p.id = r.user_id
    ), '[]'::jsonb),
    'me', (
      select jsonb_build_object(
        'rank', r.rank, 'xp', r.xp, 'move', r.rank_before - r.rank,
        'gap', (select min(a.xp) from ranked a where a.xp > r.xp) - r.xp + 1
      )
      from ranked r where r.user_id = v_me
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_leaderboard(text, int, int) from public;
grant execute on function public.get_leaderboard(text, int, int) to anon, authenticated, service_role;

-- Total members on the Overview ------------------------------------------------------

create or replace function private.admin_today()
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
    'members', (select count(*) from members),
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

-- Who is inviting ------------------------------------------------------------------

create or replace function public.admin_rewards_page()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(nullif(trim(p.display_name), ''), 'Student'), 'kind', x.kind, 'network', x.network,
                                          'phone', x.phone, 'naira', x.naira, 'points', x.points, 'at', x.created_at) order by x.created_at)
      from public.reward_redemptions x left join public.profiles p on p.id = x.user_id where x.status = 'pending'
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(nullif(trim(p.display_name), ''), 'Student'), 'kind', x.kind, 'network', x.network,
                                          'phone', x.phone, 'naira', x.naira, 'status', x.status, 'at', x.resolved_at) order by x.resolved_at desc)
      from (select * from public.reward_redemptions where status <> 'pending' order by resolved_at desc limit 20) x
      left join public.profiles p on p.id = x.user_id
    ), '[]'::jsonb),
    'paid_naira', coalesce((select sum(naira) from public.reward_redemptions where status = 'paid'), 0),
    'points_held', coalesce((select sum(points) from public.reward_points), 0),
    'inviters', (select count(distinct invited_by) from public.profiles where invited_by is not null),
    'friends', (select count(*) from public.profiles where invited_by is not null),
    -- Students who have a code: they opened Invite at least once.
    'opened', (select count(*) from public.profiles where invite_code is not null),
    'who', coalesce((
      select jsonb_agg(to_jsonb(w) order by w.invited desc, w.points desc, w.name) from (
        select p.id, coalesce(nullif(trim(p.display_name), ''), 'Student') as name, u.email,
               count(*) as invited,
               count(*) filter (where private.has_practised(f.id)) as practised,
               count(*) filter (where exists (select 1 from public.payments y where y.user_id = f.id)) as paid,
               coalesce((select sum(r.points) from public.reward_points r where r.user_id = p.id), 0) as points,
               jsonb_agg(coalesce(nullif(trim(f.display_name), ''), 'Student') order by f.created_at desc) as friends
        from public.profiles f
        join public.profiles p on p.id = f.invited_by
        join auth.users u on u.id = p.id
        join auth.users fu on fu.id = f.id
        where not fu.is_anonymous
        group by p.id, p.display_name, u.email
        order by count(*) desc
        limit 100
      ) w
    ), '[]'::jsonb)
  );
$$;
