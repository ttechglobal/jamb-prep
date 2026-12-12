-- 12 Dec 2026. Count taps on Share and Copy, and list every student who has opened Invite on the admin Rewards
-- page, whether or not a friend has joined.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'lesson_stop', 'subscribe_tap', 'section_view', 'install_step', 'reminder_ask', 'invite_shared') then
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
      select jsonb_agg(to_jsonb(w) order by w.invited desc, w.shares desc, w.name) from (
        select p.id, coalesce(nullif(trim(p.display_name), ''), 'Student') as name, u.email,
               (select count(*) from public.events e where e.user_id = p.id and e.name = 'invite_shared') as shares,
               f.invited, f.practised, f.paid, f.friends,
               coalesce((select sum(r.points) from public.reward_points r where r.user_id = p.id), 0) as points
        from public.profiles p
        join auth.users u on u.id = p.id
        cross join lateral (
          select count(*) as invited,
                 count(*) filter (where private.has_practised(f.id)) as practised,
                 count(*) filter (where exists (select 1 from public.payments y where y.user_id = f.id)) as paid,
                 coalesce(jsonb_agg(coalesce(nullif(trim(f.display_name), ''), 'Student') order by f.created_at desc), '[]'::jsonb) as friends
          from public.profiles f
          join auth.users fu on fu.id = f.id
          where f.invited_by = p.id and not fu.is_anonymous
        ) f
        where not u.is_anonymous and (p.invite_code is not null or f.invited > 0)
        order by f.invited desc, p.display_name
        limit 200
      ) w
    ), '[]'::jsonb)
  );
$$;
