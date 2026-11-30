-- Tracking audit. The app now sends five events, the ones that show where people drop out between the
-- landing page and being set up. Everything else (rounds, games, reminders, study partners, the study
-- path) is already stored by the feature that does it, so a second copy as an "event" only added noise.
--
-- Rows already in public.events are left alone. They are small, and the old names simply stop growing.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done') then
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

-- The overview: the sign-up funnel, practice per day, what is practised, and the member counts.
-- (The games and app/reminder blocks are gone, along with the events that fed them.)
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
        group by s.user_id having count(distinct (s.started_at at time zone 'Africa/Lagos')::date) >= 2) r)
  ) into v_users;

  return jsonb_build_object('days', v_days, 'funnel', v_funnel, 'daily', v_daily, 'modes', v_modes, 'users', v_users);
end;
$$;
