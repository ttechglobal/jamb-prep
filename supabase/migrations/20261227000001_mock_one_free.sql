-- From January: two monthly mocks a month. Premium takes every one. Anyone else gets one free in total, then one more
-- for every 2 friends who create an account with their invite code. December stays free for everyone.
-- Rules: ../jambprep-design/monthly-mock/SPEC.md, "From January". Keep lib/quiz/monthly.ts in step.

-- A monthly mock that uses up the free one. False for December and for community quizzes.
alter table public.quizzes add column one_free boolean not null default false;

-- Friends who created an account with this student's invite code since the rule began. A confirmed account only:
-- a guest is not one.
create function private.mock_friends(p_user uuid)
returns int
language sql
stable
set search_path = ''
as $$
  select count(*)::int
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.invited_by = p_user and not coalesce(u.is_anonymous, false)
    and u.email_confirmed_at >= timestamptz '2027-01-01 00:00+01';
$$;

-- As before (20261218000004), with the one free mock. The trigger on quiz_attempts holds quiz_start to it.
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
  v_used int;
begin
  select * into v from public.quizzes where id = p_quiz;
  if v.one_free then
    if v_user is null or (not private.is_guest() and exists (select 1 from public.profiles where id = v_user and premium_until > now())) then
      return 'ok';
    end if;
    select count(*)::int into v_used
    from public.quiz_attempts a
    join public.quizzes z on z.id = a.quiz_id and z.one_free
    where a.user_id = v_user and a.quiz_id <> v.id;
    if v_used < 1 + private.mock_friends(v_user) / 2 then
      return 'ok';
    end if;
    return 'mock_used';
  end if;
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

revoke all on function private.mock_friends(uuid) from public, anon, authenticated;

create or replace function public.quiz_info(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.quizzes := private.find_quiz(p_code);
begin
  return jsonb_build_object(
    'code', v.code,
    'kind', v.kind,
    'title', v.title,
    'week', v.week,
    'opensAt', v.opens_at,
    'closesAt', v.closes_at,
    'state', case when now() < v.opens_at then 'upcoming' when now() >= v.closes_at then 'closed' else 'open' end,
    'openToAll', v.open_to_all,
    -- Set on a mock that uses up the free one, for a student without Premium.
    'meter', case when v.one_free and (private.is_guest() or not exists (
      select 1 from public.profiles where id = auth.uid() and premium_until > now()
    )) then jsonb_build_object('friends', private.mock_friends(auth.uid())) end,
    'secondsPerQuestion', v.seconds_per_question,
    'maxSubjects', case when v.kind = 'weekly' then 1 else v.max_subjects end,
    'subjects', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.subject_id, 'name', sub.name, 'questions', s.n) order by sub.name), '[]'::jsonb)
      from (select subject_id, count(*)::int as n from public.quiz_questions where quiz_id = v.id group by subject_id) s
      join public.subjects sub on sub.id = s.subject_id
    ),
    'entrants', (select count(distinct user_id)::int from public.quiz_attempts where quiz_id = v.id),
    'mine', (
      select case when a.submitted_at is not null or now() > a.deadline_at then 'done' else 'running' end
      from public.quiz_attempts a
      where a.id = private.my_sitting(v.id, auth.uid(), null)
    ),
    'taken', (
      select coalesce(jsonb_object_agg(a.sitting, case when a.submitted_at is not null or now() > a.deadline_at then 'done' else 'running' end), '{}'::jsonb)
      from public.quiz_attempts a
      where a.quiz_id = v.id and a.user_id = auth.uid() and a.sitting <> ''
    )
  );
end;
$$;
