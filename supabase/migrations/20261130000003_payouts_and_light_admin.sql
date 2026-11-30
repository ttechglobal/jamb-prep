-- Ambassador payouts, and lighter admin reads.
--
-- Payouts: an ambassador's balance is 20% of what the students they brought in have paid, minus what has
-- already been requested or paid out. They request the whole available balance from their dashboard (one
-- open request at a time), the admin pays it by hand and marks it paid, and the dashboard shows it as
-- collected. Everything here is reached only from the server with the secret key.
--
-- Light reads: the user list is now one flat query with no per-row subqueries, and the detail of one person
-- or one ambassador loads in a single call only when it is opened. Overview also carries the money numbers,
-- so it no longer makes separate calls for them.

create table public.payout_requests (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors (id) on delete cascade,
  amount_kobo int not null check (amount_kobo > 0),
  status text not null default 'requested' check (status in ('requested', 'paid')),
  note text,
  requested_at timestamptz not null default now(),
  paid_at timestamptz
);
create index payout_requests_ambassador_idx on public.payout_requests (ambassador_id, requested_at desc);
-- At most one open request per ambassador.
create unique index payout_requests_one_open on public.payout_requests (ambassador_id) where status = 'requested';
alter table public.payout_requests enable row level security;
grant select, insert, update, delete on public.payout_requests to service_role;
revoke all on public.payout_requests from anon, authenticated;

-- What an ambassador has earned in total: 20% of every payment by a student they referred.
create function private.ambassador_earned(p_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(pay.amount_kobo), 0)::bigint * 20 / 100
  from public.payments pay
  join public.profiles p on p.id = pay.user_id
  join auth.users u on u.id = p.id
  where p.referred_by = p_id and not u.is_anonymous
$$;

-- Ambassador side ------------------------------------------------------------------

create or replace function public.ambassador_stats(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select p.id, p.created_at, coalesce(nullif(split_part(trim(coalesce(p.display_name, '')), ' ', 1), ''), 'A student') as first_name,
           coalesce((select sum(amount_kobo) from public.payments pay where pay.user_id = p.id), 0)::int as paid_kobo
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.referred_by = p_id and not u.is_anonymous
  ),
  po as (
    select coalesce(sum(amount_kobo) filter (where status = 'paid'), 0)::bigint as paid_out,
           coalesce(sum(amount_kobo) filter (where status = 'requested'), 0)::bigint as requested
    from public.payout_requests where ambassador_id = p_id
  ),
  earned as (select private.ambassador_earned(p_id) as kobo)
  select jsonb_build_object(
    'signups', (select count(*) from mine),
    'paid', (select count(*) from mine where paid_kobo > 0),
    'earned_kobo', (select kobo from earned),
    'paid_out_kobo', (select paid_out from po),
    'requested_kobo', (select requested from po),
    'available_kobo', greatest((select kobo from earned) - (select paid_out + requested from po), 0),
    'commission_percent', 20,
    'payouts', coalesce((
      select jsonb_agg(jsonb_build_object('amount_kobo', amount_kobo, 'status', status, 'requested_at', requested_at, 'paid_at', paid_at) order by requested_at desc)
      from (select * from public.payout_requests where ambassador_id = p_id order by requested_at desc limit 20) r
    ), '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('name', first_name, 'joined', created_at, 'paid', paid_kobo > 0) order by created_at desc)
      from (select * from mine order by created_at desc limit 100) m
    ), '[]'::jsonb)
  )
$$;

-- Asks for the whole available balance. Returns the amount requested.
create function public.ambassador_request_payout(p_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_available bigint;
begin
  perform 1 from public.ambassadors where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.payout_requests where ambassador_id = p_id and status = 'requested') then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  v_available := private.ambassador_earned(p_id) - coalesce((select sum(amount_kobo) from public.payout_requests where ambassador_id = p_id), 0);
  if v_available <= 0 then raise exception 'nothing_to_request' using errcode = 'P0001'; end if;
  insert into public.payout_requests (ambassador_id, amount_kobo) values (p_id, v_available);
  return v_available;
end;
$$;

-- Admin side -------------------------------------------------------------------------

-- Marks an open request as paid, once the money has been sent.
create function public.admin_pay_payout(p_request uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payout_requests set status = 'paid', paid_at = now() where id = p_request and status = 'requested'
$$;

-- Records a payout made without a request. It can't be more than what is available, or sit beside an open request.
create function public.admin_record_payout(p_ambassador uuid, p_amount_kobo int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_available bigint;
begin
  perform 1 from public.ambassadors where id = p_ambassador for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_amount_kobo is null or p_amount_kobo <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if exists (select 1 from public.payout_requests where ambassador_id = p_ambassador and status = 'requested') then
    raise exception 'has_open_request' using errcode = 'P0001';
  end if;
  v_available := private.ambassador_earned(p_ambassador) - coalesce((select sum(amount_kobo) from public.payout_requests where ambassador_id = p_ambassador), 0);
  if p_amount_kobo > v_available then raise exception 'exceeds_balance' using errcode = 'P0001'; end if;
  insert into public.payout_requests (ambassador_id, amount_kobo, status, paid_at, note)
  values (p_ambassador, p_amount_kobo, 'paid', now(), 'Recorded by admin');
end;
$$;

-- The list: one row per ambassador, with the numbers. The people behind them load when one is opened.
create or replace function public.admin_ambassadors()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) from (
    select amb.id, amb.name, amb.email, amb.code, amb.created_at,
      count(m.id) as signups,
      count(m.id) filter (where m.paid_kobo > 0) as paid,
      coalesce(sum(m.paid_kobo), 0)::bigint * 20 / 100 as earned_kobo,
      coalesce((select sum(x.amount_kobo) from public.payout_requests x where x.ambassador_id = amb.id and x.status = 'paid'), 0) as paid_out_kobo,
      coalesce((select sum(x.amount_kobo) from public.payout_requests x where x.ambassador_id = amb.id and x.status = 'requested'), 0) as requested_kobo
    from public.ambassadors amb
    left join (
      select p.id, p.referred_by, coalesce(sum(pay.amount_kobo), 0)::int as paid_kobo
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.payments pay on pay.user_id = p.id
      where p.referred_by is not null and not u.is_anonymous
      group by p.id
    ) m on m.referred_by = amb.id
    group by amb.id
  ) r
$$;

create function public.admin_ambassador_detail(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.joined desc) from (
        select p.id, p.display_name as name, u.email, p.created_at as joined,
               coalesce((select sum(amount_kobo) from public.payments pay where pay.user_id = p.id), 0)::int as paid_kobo
        from public.profiles p join auth.users u on u.id = p.id
        where p.referred_by = p_id and not u.is_anonymous
      ) x
    ), '[]'::jsonb),
    'payouts', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'amount_kobo', amount_kobo, 'status', status, 'requested_at', requested_at, 'paid_at', paid_at, 'note', note) order by requested_at desc)
      from (select * from public.payout_requests where ambassador_id = p_id order by requested_at desc limit 30) r
    ), '[]'::jsonb)
  )
$$;

-- Users: a flat list, and one call for everything about one person ----------------------------------

create function public.admin_users_list(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_since timestamptz := now() - make_interval(days => v_days);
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
    'joined_in_period', (select count(*) from public.profiles where onboarded_at is not null and created_at >= v_since),
    'active_in_period', (select count(distinct user_id) from public.practice_sessions where started_at >= v_since),
    'premium', (select count(*) from public.profiles where premium_until > now())
  );
end;
$$;

create function public.admin_user_panel(p_user uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_detail jsonb := public.admin_user_detail(p_user, 30);
begin
  return v_detail || jsonb_build_object(
    'premium_until', (select premium_until from public.profiles where id = p_user),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount_kobo', amount_kobo, 'paid_at', paid_at) order by paid_at desc) from public.payments where user_id = p_user), '[]'::jsonb)
  );
end;
$$;

-- Overview now carries the money numbers, so the page needs no extra calls for them ----------------------

create or replace function public.admin_overview(p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 14), 1), 90);
  v_since timestamptz := ((now() at time zone 'Africa/Lagos')::date - (v_days - 1))::timestamp at time zone 'Africa/Lagos';
  v_funnel jsonb;
  v_daily jsonb;
  v_modes jsonb;
  v_users jsonb;
begin
  select jsonb_agg(jsonb_build_object('step', label, 'visitors', n) order by ord) into v_funnel
  from (
    select 1 ord, 'Saw the landing page' label, count(distinct visitor_id) n from public.events where at >= v_since and name = 'landing_view'
    union all select 2, 'Tapped Start practising', count(distinct visitor_id) from public.events where at >= v_since and name = 'start_click'
    union all select 3, 'Opened Create account', count(distinct visitor_id) from public.events where at >= v_since and name = 'register_view'
    union all select 4, 'Submitted sign-up', count(distinct visitor_id) from public.events where at >= v_since and name = 'register_submitted'
    union all select 5, 'Finished setup', count(distinct visitor_id) from public.events where at >= v_since and name = 'onboarding_done'
  ) f;

  select jsonb_agg(jsonb_build_object('day', day, 'rounds', rounds, 'active', active, 'joined', joined) order by day) into v_daily
  from (
    select g.day::date as day,
      coalesce((select count(*) from public.practice_sessions s where (s.started_at at time zone 'Africa/Lagos')::date = g.day::date), 0) as rounds,
      coalesce((select count(distinct s.user_id) from public.practice_sessions s where (s.started_at at time zone 'Africa/Lagos')::date = g.day::date), 0) as active,
      coalesce((select count(*) from public.profiles p where (p.onboarded_at at time zone 'Africa/Lagos')::date = g.day::date), 0) as joined
    from generate_series((v_since at time zone 'Africa/Lagos')::date, (now() at time zone 'Africa/Lagos')::date, interval '1 day') g(day)
  ) d;

  select coalesce(jsonb_agg(jsonb_build_object('mode', mode, 'started', started, 'completed', completed, 'students', students) order by started desc), '[]'::jsonb) into v_modes
  from (
    select s.mode::text as mode, count(*) as started, count(*) filter (where s.status = 'submitted') as completed, count(distinct s.user_id) as students
    from public.practice_sessions s where s.started_at >= v_since group by s.mode
  ) m;

  select jsonb_build_object(
    'members', (select count(*) from public.profiles where onboarded_at is not null),
    'joined', (select count(*) from public.profiles where onboarded_at >= v_since),
    'active_today', (select count(distinct s.user_id) from public.practice_sessions s join auth.users u on u.id = s.user_id
                      where not u.is_anonymous and (s.started_at at time zone 'Africa/Lagos')::date = (now() at time zone 'Africa/Lagos')::date),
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

  return jsonb_build_object('days', v_days, 'funnel', v_funnel, 'daily', v_daily, 'modes', v_modes, 'users', v_users);
end;
$$;

-- Access ---------------------------------------------------------------------------------------

revoke all on function
  private.ambassador_earned(uuid),
  public.ambassador_stats(uuid),
  public.ambassador_request_payout(uuid),
  public.admin_pay_payout(uuid),
  public.admin_record_payout(uuid, int),
  public.admin_ambassadors(),
  public.admin_ambassador_detail(uuid),
  public.admin_users_list(int),
  public.admin_user_panel(uuid),
  public.admin_overview(int)
from public, anon, authenticated;
grant execute on function
  public.ambassador_stats(uuid),
  public.ambassador_request_payout(uuid),
  public.admin_pay_payout(uuid),
  public.admin_record_payout(uuid, int),
  public.admin_ambassadors(),
  public.admin_ambassador_detail(uuid),
  public.admin_users_list(int),
  public.admin_user_panel(uuid),
  public.admin_overview(int)
to service_role;
