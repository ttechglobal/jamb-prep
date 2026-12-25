-- XP and stars for EXL Learn's games. A level pays 10 XP the first time it is passed and 5 XP for each star, and
-- never twice for the same star. The award only runs from the app's server, which first checks that the game and
-- level exist in EXL Learn. Students can read their own rows (for the stars on the game cards).

create table public.game_stars (
  user_id uuid not null references auth.users (id) on delete cascade,
  game_id text not null,
  level_id text not null,
  stars int not null check (stars between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_id, level_id)
);

alter table public.game_stars enable row level security;
create policy game_stars_own on public.game_stars for select to authenticated using (user_id = (select auth.uid()));

create function public.award_game(p_user uuid, p_game text, p_level text, p_stars int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before int;
  v_gain int := 0;
  v_xp int;
begin
  if p_stars not between 1 and 3 or length(p_game) > 80 or length(p_level) > 80 then
    raise exception 'invalid_result' using errcode = 'P0001';
  end if;

  insert into public.game_stars (user_id, game_id, level_id, stars) values (p_user, p_game, p_level, p_stars)
  on conflict do nothing;
  if found then
    v_gain := 10 + p_stars * 5;
  else
    select s.stars into v_before from public.game_stars s
      where s.user_id = p_user and s.game_id = p_game and s.level_id = p_level for update;
    if p_stars > v_before then
      v_gain := (p_stars - v_before) * 5;
      update public.game_stars set stars = p_stars, updated_at = now()
        where user_id = p_user and game_id = p_game and level_id = p_level;
    end if;
  end if;

  if v_gain = 0 then
    select pp.xp into v_xp from public.player_progress pp where pp.user_id = p_user;
  else
    update public.player_progress set xp = xp + v_gain where user_id = p_user returning xp into v_xp;
    insert into public.xp_log (user_id, xp) values (p_user, v_gain);
  end if;
  return jsonb_build_object('awarded', v_gain, 'xp', coalesce(v_xp, 0));
end;
$$;

revoke all on function public.award_game(uuid, text, text, int) from public, anon, authenticated;
grant execute on function public.award_game(uuid, text, text, int) to service_role;
