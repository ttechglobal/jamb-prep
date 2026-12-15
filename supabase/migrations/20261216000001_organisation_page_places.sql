-- The page behind a link also says whether any sponsored places are left. Only yes or no, never a number.
-- Once the places are used the page stops saying Premium is paid for, and still lets students join.
-- A test link has its own places, so the answer is read from the link itself, not the organisation it stands for.
create or replace function public.organisation_page(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', b.name, 'about', b.about, 'logo', b.logo, 'test', o.test_of is not null,
    'places_free', coalesce((select p.places from public.organisation_places p where p.organisation_id = o.id and p.season = private.plan_season()), 0)
      > (select count(*) from public.organisation_members m
         where m.organisation_id = o.id and m.season = private.plan_season() and m.place_at is not null and m.removed_at is null)
  )
  from public.organisations o
  join public.organisations b on b.id = coalesce(o.test_of, o.id)
  where o.active and o.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;
