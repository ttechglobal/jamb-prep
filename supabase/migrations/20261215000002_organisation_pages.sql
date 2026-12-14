-- Each organisation's page is filled from the admin: name, logo, a short description, and a test link to try
-- it with. A new organisation needs no code. Rules in ../jambprep-design/organisations/SPEC.md.

alter table public.organisations
  add column about text check (length(about) <= 300),
  -- A small picture kept as a data address, so there is no file storage to set up.
  add column logo text check (length(logo) <= 200000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$'),
  -- Set on a test link: the organisation it is for. It borrows that one's name, logo and description.
  add column test_of uuid references public.organisations (id) on delete cascade;
create unique index organisations_one_test_idx on public.organisations (test_of) where test_of is not null;

update public.organisations set
  about = 'Founded by Super Falcons star Rasheedat Ajibade to open doors for young Nigerians through sport and education.',
  logo = 'data:image/webp;base64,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'
where code = 'RAF7K4';
update public.organisations set test_of = (select id from public.organisations where code = 'RAF7K4') where code = 'RAFTRY';

-- What the page behind a link shows, or null when the code is wrong or the link is closed.
create function public.organisation_page(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('name', b.name, 'about', b.about, 'logo', b.logo, 'test', o.test_of is not null)
  from public.organisations o
  join public.organisations b on b.id = coalesce(o.test_of, o.id)
  where o.active and o.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- Students see the organisation's own name, also on its test link.
create or replace function public.my_organisation()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'code', o.code,
    'name', b.name,
    'status', case when m.removed_at is not null then 'removed' when m.place_at is not null then 'placed' else 'waiting' end,
    'until', (select premium_until from public.profiles where id = m.user_id)
  )
  from public.organisation_members m
  join public.organisations o on o.id = m.organisation_id
  join public.organisations b on b.id = coalesce(o.test_of, o.id)
  where m.user_id = auth.uid() and m.season = private.plan_season()
$$;

create or replace function public.admin_organisations()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', o.id, 'name', o.name, 'code', o.code, 'active', o.active, 'about', o.about, 'logo', o.logo, 'test_of', o.test_of,
    'places', coalesce(p.places, 0),
    'used', (select count(*) from public.organisation_members m
             where m.organisation_id = o.id and m.season = private.plan_season() and m.place_at is not null and m.removed_at is null),
    'joined', (select count(*) from public.organisation_members m
               where m.organisation_id = o.id and m.season = private.plan_season() and m.removed_at is null)
  ) order by o.created_at, o.test_of nulls first), '[]'::jsonb)
  from public.organisations o
  left join public.organisation_places p on p.organisation_id = o.id and p.season = private.plan_season()
$$;

drop function public.admin_organisation_save(uuid, text, int, boolean);

-- Adds an organisation (p_id null) or changes one. A null description or logo is left as it is; an empty one
-- is removed. Raising the places gives them to whoever is waiting.
create function public.admin_organisation_save(
  p_id uuid, p_name text, p_places int, p_active boolean default true, p_about text default null, p_logo text default null
)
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

  update public.organisations set
    about = case when p_about is null then about else nullif(trim(p_about), '') end,
    logo = case when p_logo is null then logo else nullif(p_logo, '') end
  where id = v_id;
  -- A test link is listed under its organisation's name.
  update public.organisations set name = left(v_name, 73) || ' (test)' where test_of = v_id;

  insert into public.organisation_places (organisation_id, season, places)
  values (v_id, private.plan_season(), p_places)
  on conflict (organisation_id, season) do update set places = excluded.places;
  perform private.organisation_fill(v_id, private.plan_season());
  return v_id;
end;
$$;

-- A second link for the organisation to try, with five places and its own student list.
create function public.admin_organisation_test_link(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_id uuid;
begin
  -- The row lock stops two presses making two.
  select name into v_name from public.organisations where id = p_id and test_of is null for update;
  if v_name is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  select id into v_id from public.organisations where test_of = p_id;
  if v_id is not null then return v_id; end if;
  v_id := public.admin_organisation_save(null, left(v_name, 73) || ' (test)', 5);
  update public.organisations set test_of = p_id where id = v_id;
  return v_id;
end;
$$;

revoke all on function public.organisation_page(text), public.admin_organisation_save(uuid, text, int, boolean, text, text),
  public.admin_organisation_test_link(uuid) from public, anon, authenticated;
grant execute on function public.organisation_page(text) to anon, authenticated, service_role;
grant execute on function public.admin_organisation_save(uuid, text, int, boolean, text, text),
  public.admin_organisation_test_link(uuid) to service_role;
