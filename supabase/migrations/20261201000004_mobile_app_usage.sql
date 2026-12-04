-- Usage of the mobile app in Student mode: app opens, screens looked at, rounds and games. School mode already
-- uploads to school_events; this adds screen_view to what a school may send.
-- Brief for the app: docs/mobile-usage-tracking.md.

create table public.app_events (
  -- Made on the device, so a retried upload cannot duplicate.
  id uuid primary key,
  -- A random id the app makes on first launch. It names one installed copy, not a person.
  install_id uuid not null,
  -- Set by the server from the signed-in session, never from what the app sends.
  user_id uuid references auth.users (id) on delete set null,
  platform text not null check (platform in ('android', 'windows')),
  app_version text check (app_version is null or length(app_version) <= 20),
  at timestamptz not null,
  kind text not null check (kind in (
    'app_opened', 'screen_view', 'session_started', 'session_completed', 'session_abandoned',
    'game_completed', 'pack_downloaded', 'pack_failed', 'subscribe_tapped'
  )),
  subject_id text,
  mode text,
  props jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);
create index app_events_at_idx on public.app_events (at);
create index app_events_install_idx on public.app_events (install_id, received_at);
alter table public.app_events enable row level security;

-- A time the device sent: null when it is not one, so the row is dropped instead of failing the whole batch.
create function private.safe_timestamptz(p_text text)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  return p_text::timestamptz;
exception when others then
  return null;
end;
$$;

-- Batch upload, up to 100 events. p_events is an array of {id, at, kind, subject, mode, props}.
-- Badly formed rows, unknown kinds and oversized props are dropped, so one bad row can't block a queue.
create function public.app_sync(p_install_id uuid, p_events jsonb, p_app_version text default null, p_platform text default 'android')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int := 0;
begin
  if p_install_id is null or p_platform is null or p_platform not in ('android', 'windows')
    or p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 100
  then
    raise exception 'bad_batch' using errcode = 'P0001';
  end if;

  -- Anyone holding the public key can call this, so one copy of the app gets a daily ceiling. Past it the
  -- batch is accepted and thrown away, so a real app does not keep resending it.
  if (select count(*) from public.app_events where install_id = p_install_id and received_at > now() - interval '1 day') >= 3000 then
    return jsonb_build_object('accepted', 0);
  end if;

  insert into public.app_events (id, install_id, user_id, platform, app_version, at, kind, subject_id, mode, props)
  select
    (e ->> 'id')::uuid,
    p_install_id,
    auth.uid(),
    p_platform,
    left(p_app_version, 20),
    -- A wrong clock must not put events in the future.
    least(private.safe_timestamptz(e ->> 'at'), now()),
    e ->> 'kind',
    left(e ->> 'subject', 40),
    left(e ->> 'mode', 20),
    coalesce(e -> 'props', '{}'::jsonb)
  from jsonb_array_elements(p_events) e
  where e ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and private.safe_timestamptz(e ->> 'at') is not null
    and e ->> 'kind' in (
      'app_opened', 'screen_view', 'session_started', 'session_completed', 'session_abandoned',
      'game_completed', 'pack_downloaded', 'pack_failed', 'subscribe_tapped'
    )
    and jsonb_typeof(coalesce(e -> 'props', '{}'::jsonb)) = 'object'
    and length(coalesce(e -> 'props', '{}'::jsonb)::text) <= 4000
  on conflict (id) do nothing;
  get diagnostics v_n = row_count;

  return jsonb_build_object('accepted', v_n);
end;
$$;

revoke all on function public.app_sync(uuid, jsonb, text, text) from public;
grant execute on function public.app_sync(uuid, jsonb, text, text) to anon, authenticated;

-- School uploads may now say which screens were looked at. Same function as before, one more kind.
alter table public.school_events drop constraint school_events_kind_check;
alter table public.school_events add constraint school_events_kind_check check (kind in (
  'app_opened', 'screen_view', 'session_started', 'session_completed', 'session_abandoned',
  'pack_downloaded', 'pack_failed', 'game_completed'
));

create or replace function public.school_sync(p_device_id uuid, p_events jsonb, p_app_version text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_school uuid;
  v_n int := 0;
begin
  select school_id into v_school from public.school_devices where id = p_device_id;
  if not found then
    raise exception 'unknown_device' using errcode = 'P0001';
  end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) > 500 then
    raise exception 'bad_batch' using errcode = 'P0001';
  end if;

  insert into public.school_events (id, device_id, school_id, at, kind, subject_id, mode, props)
  select
    (e ->> 'id')::uuid,
    p_device_id,
    v_school,
    least((e ->> 'at')::timestamptz, now()),
    e ->> 'kind',
    left(e ->> 'subject', 40),
    left(e ->> 'mode', 20),
    coalesce(e -> 'props', '{}'::jsonb)
  from jsonb_array_elements(p_events) e
  where e ->> 'kind' in (
      'app_opened', 'screen_view', 'session_started', 'session_completed', 'session_abandoned',
      'pack_downloaded', 'pack_failed', 'game_completed'
    )
    and jsonb_typeof(coalesce(e -> 'props', '{}'::jsonb)) = 'object'
    and length(coalesce(e -> 'props', '{}'::jsonb)::text) <= 4000
  on conflict (id) do nothing;
  get diagnostics v_n = row_count;

  update public.school_devices
  set last_seen_at = now(), app_version = coalesce(p_app_version, app_version)
  where id = p_device_id;
  update public.schools set last_seen_at = now() where id = v_school;

  return jsonb_build_object('accepted', v_n);
end;
$$;

-- Everything the admin Mobile app page shows, in one call. Days are Lagos days.
create function public.admin_app_usage(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int := least(greatest(coalesce(p_days, 30), 1), 365);
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_since timestamptz := (v_today - (v_days - 1))::timestamp at time zone 'Africa/Lagos';
begin
  return jsonb_build_object(
    'days', v_days,
    'totals', (
      select jsonb_build_object(
        'installs', count(distinct install_id),
        'active_today', count(distinct install_id) filter (where (at at time zone 'Africa/Lagos')::date = v_today),
        'active_7d', count(distinct install_id) filter (where at >= now() - interval '7 days'),
        'active', count(distinct install_id) filter (where at >= v_since),
        'signed_in', count(distinct user_id) filter (where at >= v_since),
        'rounds_started', count(*) filter (where at >= v_since and kind = 'session_started'),
        'rounds_finished', count(*) filter (where at >= v_since and kind = 'session_completed'),
        'questions', coalesce(sum(private.safe_int(props ->> 'answered'))
                       filter (where at >= v_since and kind in ('session_completed', 'session_abandoned')), 0),
        'games', count(*) filter (where at >= v_since and kind = 'game_completed'),
        'subscribe_taps', count(distinct install_id) filter (where at >= v_since and kind = 'subscribe_tapped')
      )
      from public.app_events
    ),
    'new_installs', (
      select count(*) from (select min(at) first_at from public.app_events group by install_id) f where f.first_at >= v_since
    ),
    'screens', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.phones desc, s.views desc) from (
        select left(props ->> 'screen', 40) as screen, count(distinct install_id) as phones, count(*) as views
        from public.app_events
        where at >= v_since and kind = 'screen_view' and coalesce(props ->> 'screen', '') <> ''
        group by 1 order by 2 desc, 3 desc limit 40
      ) s
    ), '[]'::jsonb),
    'school_screens', coalesce((
      select jsonb_agg(to_jsonb(s) order by s.phones desc, s.views desc) from (
        select left(props ->> 'screen', 40) as screen, count(distinct device_id) as phones, count(*) as views
        from public.school_events
        where at >= v_since and kind = 'screen_view' and coalesce(props ->> 'screen', '') <> ''
        group by 1 order by 2 desc, 3 desc limit 40
      ) s
    ), '[]'::jsonb),
    'versions', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.installs desc) from (
        select platform, coalesce(app_version, 'unknown') as version, count(*) as installs
        from (
          -- Each copy counts once, under the version it reported last.
          select distinct on (install_id) install_id, platform, app_version
          from public.app_events where at >= v_since
          order by install_id, at desc
        ) latest
        group by 1, 2
      ) v
    ), '[]'::jsonb),
    'daily', (
      select jsonb_agg(jsonb_build_object('day', g.day::date, 'active', coalesce(d.active, 0), 'rounds', coalesce(d.rounds, 0)) order by g.day)
      from generate_series(v_today - (least(v_days, 30) - 1), v_today, interval '1 day') g(day)
      left join (
        select (at at time zone 'Africa/Lagos')::date as day, count(distinct install_id) as active,
               count(*) filter (where kind = 'session_started') as rounds
        from public.app_events where at >= v_since group by 1
      ) d on d.day = g.day::date
    )
  );
end;
$$;

revoke all on function public.admin_app_usage(int) from public, anon, authenticated;
grant execute on function public.admin_app_usage(int) to service_role;
