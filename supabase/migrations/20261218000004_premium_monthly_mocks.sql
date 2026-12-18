-- Only the December mock is free for everyone. The January, February and March mocks are for Premium accounts.
-- They stay open mocks (scored out of 400, one leaderboard); the gate just asks for an account with Premium first.
-- Keep lib/quiz/monthly.ts (the `free` flag) in step with this.

alter table public.quizzes add column premium_only boolean not null default false;

update public.quizzes set premium_only = true where code in ('MOCKJAN', 'MOCKFEB', 'MOCKMAR');

create or replace function private.quiz_gate(p_quiz uuid)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v public.quizzes;
  v_week int;
  v_user uuid := auth.uid();
  v_first int;
begin
  select * into v from public.quizzes where id = p_quiz;
  if v.premium_only then
    if v_user is null or private.is_guest() then
      return 'account_required';
    end if;
    if exists (select 1 from public.profiles where id = v_user and premium_until > now()) then
      return 'ok';
    end if;
    return 'premium_required';
  end if;
  if v.open_to_all then
    return 'ok';
  end if;
  v_week := v.week;
  if v_week is null and v.kind = 'mock' then
    select w.week into v_week from public.plan_weeks w
    where w.season = private.plan_season()
      and (v.opens_at at time zone 'Africa/Lagos')::date between w.from_date and w.from_date + 6;
  end if;
  if v_week is null then
    return 'ok';
  end if;
  if v_user is null or private.is_guest() then
    return 'account_required';
  end if;
  select first_week into v_first from public.study_plans where user_id = v_user and season = private.plan_season();
  if v_first is null then
    return 'plan_required';
  end if;
  if exists (select 1 from public.profiles where id = v_user and premium_until > now()) or v_week in (v_first, v_first + 1) then
    return 'ok';
  end if;
  return 'premium_required';
end;
$$;
