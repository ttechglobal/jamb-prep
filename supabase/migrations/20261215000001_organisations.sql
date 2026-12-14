-- Organisations: a foundation, tutorial centre or school sponsors students. A student joins through /o/CODE.
-- The first N of a season get a place (six months of Premium); the rest stay free and are still listed.
-- Rules in ../jambprep-design/organisations/SPEC.md.
--
-- A place records no payment on purpose: a payment would pay an ambassador 20% and an inviter 200 points.
-- The tables have no policies and no grants. Students reach them through organisation_for_code(),
-- my_organisation() and join_organisation(); the rest is for the server's secret key.

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  name text not null check (length(trim(name)) between 2 and 80),
  /** A closed organisation takes no new students; the ones it has stay. */
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.organisation_places (
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  season text not null,
  places int not null check (places between 0 and 100000),
  primary key (organisation_id, season)
);

create table public.organisation_members (
  -- One organisation per student per season.
  user_id uuid not null references auth.users (id) on delete cascade,
  season text not null,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  full_name text not null check (length(full_name) between 3 and 80),
  consented_at timestamptz not null default now(),
  joined_at timestamptz not null default clock_timestamp(),
  /** When the place was given; null while the student is waiting. */
  place_at timestamptz,
  /** Premium end before the place and after it, so removing a student takes back only what the place gave. */
  premium_before timestamptz,
  premium_after timestamptz,
  removed_at timestamptz,
  primary key (user_id, season)
);
create index organisation_members_org_idx on public.organisation_members (organisation_id, season, joined_at);

-- "Last active" reads each member's latest section opened.
create index events_user_at_idx on public.events (user_id, at desc) where user_id is not null;

alter table public.organisations enable row level security;
alter table public.organisation_places enable row level security;
alter table public.organisation_members enable row level security;
revoke all on public.organisations, public.organisation_places, public.organisation_members from anon, authenticated;
grant select, insert, update, delete on public.organisations, public.organisation_places, public.organisation_members to service_role;

-- Places ------------------------------------------------------------------------

-- Gives free places to waiting students, first come first served. The caller holds the organisation's row
-- lock, so two students joining at once cannot both take the last place.
create function private.organisation_fill(p_org uuid, p_season text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_free int;
  v_row record;
  v_before timestamptz;
  v_after timestamptz;
begin
  select coalesce((select places from public.organisation_places where organisation_id = p_org and season = p_season), 0)
         - count(*) filter (where place_at is not null and removed_at is null)
  into v_free
  from public.organisation_members where organisation_id = p_org and season = p_season;

  for v_row in
    select user_id from public.organisation_members
    where organisation_id = p_org and season = p_season and place_at is null and removed_at is null
    order by joined_at
    limit greatest(v_free, 0)
  loop
    select premium_until into v_before from public.profiles where id = v_row.user_id for update;
    v_after := greatest(coalesce(v_before, now()), now()) + interval '6 months';
    update public.profiles set premium_until = v_after where id = v_row.user_id;
    update public.organisation_members
    set place_at = now(), premium_before = v_before, premium_after = v_after
    where user_id = v_row.user_id and season = p_season;
  end loop;
end;
$$;

-- The student's side --------------------------------------------------------------

-- The name behind a link, or null when the code is wrong or the link is closed.
create function public.organisation_for_code(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select name from public.organisations
  where active and code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Where the signed-in student stands this season, or null when they have joined none.
create function public.my_organisation()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code,
    'name', o.name,
    'status', case when m.removed_at is not null then 'removed' when m.place_at is not null then 'placed' else 'waiting' end,
    'until', (select premium_until from public.profiles where id = m.user_id)
  )
  from public.organisation_members m
  join public.organisations o on o.id = m.organisation_id
  where m.user_id = auth.uid() and m.season = private.plan_season()
$$;

create function public.join_organisation(p_code text, p_full_name text, p_consent boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_season text := private.plan_season();
  v_name text := trim(regexp_replace(coalesce(p_full_name, ''), '\s+', ' ', 'g'));
  v_org public.organisations;
  v_current uuid;
begin
  if v_me is null or exists (select 1 from auth.users u where u.id = v_me and u.is_anonymous) then
    raise exception 'account_required' using errcode = 'P0001';
  end if;
  -- The row lock queues everyone joining this organisation, so places are counted one at a time.
  select * into v_org from public.organisations
  where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
  for update;
  if v_org.id is null or not v_org.active then raise exception 'invalid_code' using errcode = 'P0001'; end if;

  select organisation_id into v_current from public.organisation_members where user_id = v_me and season = v_season;
  if v_current is not null and v_current <> v_org.id then
    raise exception 'other_organisation' using errcode = 'P0001';
  end if;

  if v_current is null then
    if p_consent is not true then raise exception 'consent_required' using errcode = 'P0001'; end if;
    if length(v_name) not between 3 and 80 then raise exception 'name_required' using errcode = 'P0001'; end if;
    -- Two tabs joining two organisations at once: the first one in wins.
    insert into public.organisation_members (user_id, season, organisation_id, full_name)
    values (v_me, v_season, v_org.id, v_name)
    on conflict (user_id, season) do nothing;
    perform private.organisation_fill(v_org.id, v_season);
  end if;
  return public.my_organisation();
end;
$$;

-- The admin's side ------------------------------------------------------------------

-- Every organisation with this season's places and counts.
create function public.admin_organisations()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'name', o.name, 'code', o.code, 'active', o.active,
    'places', coalesce(p.places, 0),
    'used', (select count(*) from public.organisation_members m
             where m.organisation_id = o.id and m.season = private.plan_season() and m.place_at is not null and m.removed_at is null),
    'joined', (select count(*) from public.organisation_members m
               where m.organisation_id = o.id and m.season = private.plan_season() and m.removed_at is null)
  ) order by o.created_at), '[]'::jsonb)
  from public.organisations o
  left join public.organisation_places p on p.organisation_id = o.id and p.season = private.plan_season()
$$;

-- Adds an organisation (p_id null) or changes one. Raising the places gives them to whoever is waiting.
create function public.admin_organisation_save(p_id uuid, p_name text, p_places int, p_active boolean default true)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_name text := trim(coalesce(p_name, ''));
  v_code text;
  v_id uuid := p_id;
begin
  if length(v_name) not between 2 and 80 then raise exception 'invalid_name' using errcode = 'P0001'; end if;
  if p_places is null or p_places not between 0 and 100000 then raise exception 'invalid_places' using errcode = 'P0001'; end if;

  if v_id is null then
    loop
      v_code := '';
      for i in 1..6 loop
        v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
      end loop;
      exit when not exists (select 1 from public.organisations where code = v_code);
    end loop;
    insert into public.organisations (code, name, active) values (v_code, v_name, coalesce(p_active, true)) returning id into v_id;
  else
    update public.organisations set name = v_name, active = coalesce(p_active, true) where id = v_id;
    if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  end if;

  insert into public.organisation_places (organisation_id, season, places)
  values (v_id, private.plan_season(), p_places)
  on conflict (organisation_id, season) do update set places = excluded.places;
  perform private.organisation_fill(v_id, private.plan_season());
  return v_id;
end;
$$;

-- One organisation's students this season, with how they are practising, in one call.
create function public.admin_organisation_students(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Africa/Lagos')::date as d),
  mine as (
    select * from public.organisation_members
    where organisation_id = p_id and season = private.plan_season() and removed_at is null
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.user_id,
    'name', m.full_name,
    'account', u.email,
    'joined', m.joined_at,
    'placed', m.place_at is not null,
    'premium_until', p.premium_until,
    'last_active', greatest(
      (g.last_practice_day::timestamp at time zone 'Africa/Lagos'),
      (select max(e.at) from public.events e where e.user_id = m.user_id)
    ),
    -- A streak that was not kept up reads 0, whatever is still stored.
    'streak', case when g.last_practice_day >= t.d - 1 then g.current_streak else 0 end,
    'sessions', coalesce(g.sessions_completed, 0),
    'questions', coalesce(g.questions_answered, 0),
    'subjects', coalesce((
      select jsonb_agg(jsonb_build_object('subject', x.subject_id, 'answered', x.answered, 'correct', x.correct) order by x.subject_id)
      from (
        select q.subject_id, count(*) as answered, count(*) filter (where a.is_correct) as correct
        from public.practice_answers a
        join public.questions q on q.id = a.question_id
        where a.user_id = m.user_id and a.is_correct is not null
        group by q.subject_id
      ) x
    ), '[]'::jsonb),
    'mocks', (select count(*) from public.practice_sessions s where s.user_id = m.user_id and s.mode = 'mock' and s.status = 'submitted'),
    'best_mock', (select max(s.utme_score) from public.practice_sessions s where s.user_id = m.user_id and s.mode = 'mock' and s.status = 'submitted')
  ) order by m.joined_at), '[]'::jsonb)
  from mine m
  cross join today t
  join auth.users u on u.id = m.user_id
  join public.profiles p on p.id = m.user_id
  left join public.player_progress g on g.user_id = m.user_id
$$;

-- Removes a student: frees the place, takes back the Premium it gave (unless more was added since), and
-- gives the place to the next in line. They cannot rejoin this season.
create function public.admin_organisation_remove(p_id uuid, p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season text := private.plan_season();
  v_row public.organisation_members;
begin
  perform 1 from public.organisations where id = p_id for update;
  update public.organisation_members set removed_at = now()
  where organisation_id = p_id and user_id = p_user and season = v_season and removed_at is null
  returning * into v_row;
  if v_row.user_id is null then return false; end if;
  if v_row.place_at is not null then
    update public.profiles set premium_until = v_row.premium_before where id = p_user and premium_until = v_row.premium_after;
  end if;
  perform private.organisation_fill(p_id, v_season);
  return true;
end;
$$;

revoke all on function private.organisation_fill(uuid, text) from public, anon, authenticated;
revoke all on function public.organisation_for_code(text), public.my_organisation(), public.join_organisation(text, text, boolean),
  public.admin_organisations(), public.admin_organisation_save(uuid, text, int, boolean),
  public.admin_organisation_students(uuid), public.admin_organisation_remove(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.organisation_for_code(text) to anon, authenticated, service_role;
grant execute on function public.my_organisation(), public.join_organisation(text, text, boolean) to authenticated, service_role;
grant execute on function public.admin_organisations(), public.admin_organisation_save(uuid, text, int, boolean),
  public.admin_organisation_students(uuid), public.admin_organisation_remove(uuid, uuid) to service_role;

-- The first organisation -------------------------------------------------------------

-- The real link starts closed, and is opened from the admin once the partnership is agreed. The test link is
-- for the Foundation to try; its students and places are kept apart from the real ones.
insert into public.organisations (code, name, active) values
  ('RAF7K4', 'Rasheedat Ajibade Foundation', false),
  ('RAFTRY', 'Rasheedat Ajibade Foundation (test)', true)
on conflict (code) do nothing;
insert into public.organisation_places (organisation_id, season, places)
select id, private.plan_season(), case code when 'RAF7K4' then 50 else 5 end from public.organisations where code in ('RAF7K4', 'RAFTRY')
on conflict (organisation_id, season) do nothing;
