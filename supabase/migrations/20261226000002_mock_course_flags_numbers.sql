-- Monthly mock: the desired course on the profile, how often a student left the paper, and the admin's numbers.
-- Rules: ../jambprep-design/monthly-mock/SPEC.md. Additive only: the running site keeps working before and after.

alter table public.profiles add column desired_course text;
-- Times the student left the page during the paper. Null for a paper sat before this was counted.
alter table public.quiz_attempts add column left_count int;

create function private.clean_course(p_course text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(left(trim(regexp_replace(coalesce(p_course, ''), '\s+', ' ', 'g')), 60), '');
$$;

-- From the Profile page. An empty value clears it.
create function public.set_desired_course(p_course text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  update public.profiles set desired_course = private.clean_course(p_course) where id = v_user;
end;
$$;

-- As before (20261226000001), and a course typed on the mock start screen is kept on the profile too.
create or replace function public.quiz_set_course(p_code text, p_course text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
  v_course text := private.clean_course(p_course);
begin
  update public.quiz_attempts set course = v_course where quiz_id = v.id and user_id = v_user and submitted_at is null;
  update public.profiles set desired_course = v_course where id = v_user and v_course is not null;
end;
$$;

-- Counts a time the student left the paper (p_add 1), or only reads the count (p_add 0). Nothing is counted once
-- the paper is in. It never ends the paper.
create function public.quiz_leave(p_code text, p_add int default 1)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
  v_count int;
begin
  update public.quiz_attempts
  set left_count = coalesce(left_count, 0) + least(greatest(coalesce(p_add, 0), 0), 1)
  where quiz_id = v.id and user_id = v_user and sitting = '' and submitted_at is null and now() <= deadline_at
  returning left_count into v_count;
  if v_count is null then
    select left_count into v_count from public.quiz_attempts where quiz_id = v.id and user_id = v_user and sitting = '';
  end if;
  return v_count;
end;
$$;

-- Admin, Mock page. "New" is someone first seen within 15 minutes before starting: they came for the mock.
create function public.admin_mock_numbers()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with sat as (
    select a.quiz_id, a.name, a.course, a.score, a.left_count, a.started_at, a.submitted_at,
      u.created_at >= a.started_at - interval '15 minutes' as is_new,
      not coalesce(u.is_anonymous, false) as has_account,
      (
        exists (select 1 from public.practice_sessions s where s.user_id = a.user_id and s.started_at > a.deadline_at)
        or exists (select 1 from public.practice_sessions s where s.user_id = a.user_id and s.started_at > a.submitted_at)
        or exists (
          select 1 from public.events e where e.user_id = a.user_id and e.at > a.submitted_at
            and e.name in ('landing_view', 'start_click', 'register_view', 'onboarding_done', 'section_view', 'read_view')
        )
      ) as came_back
    from public.quiz_attempts a
    join public.quizzes z on z.id = a.quiz_id and z.open_to_all
    join auth.users u on u.id = a.user_id
  )
  select jsonb_build_object('mocks', coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', z.code,
      'title', z.title,
      'opensAt', z.opens_at,
      'started', t.started,
      'finished', t.finished,
      'newStarted', t.new_started,
      'newFinished', t.new_finished,
      'newAccounts', t.new_accounts,
      'newCameBack', t.new_back,
      'entries', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', s.name, 'course', s.course, 'score', s.score, 'left', s.left_count, 'new', s.is_new,
          'account', s.has_account, 'cameBack', s.came_back, 'startedAt', s.started_at
        ) order by s.score desc nulls last, s.started_at)
        from (select * from sat where sat.quiz_id = z.id order by score desc nulls last, started_at limit 200) s
      ), '[]'::jsonb)
    ) order by z.opens_at desc)
    from public.quizzes z
    cross join lateral (
      select count(*)::int as started,
        count(*) filter (where submitted_at is not null)::int as finished,
        count(*) filter (where is_new)::int as new_started,
        count(*) filter (where is_new and submitted_at is not null)::int as new_finished,
        count(*) filter (where is_new and has_account)::int as new_accounts,
        count(*) filter (where is_new and came_back)::int as new_back
      from sat where sat.quiz_id = z.id
    ) t
    where z.open_to_all and z.opens_at <= now()
  ), '[]'::jsonb));
$$;

revoke all on function private.clean_course(text) from public, anon, authenticated;
revoke all on function public.set_desired_course(text), public.quiz_leave(text, int), public.admin_mock_numbers() from public, anon, authenticated;
grant execute on function public.set_desired_course(text), public.quiz_leave(text, int) to authenticated;
grant execute on function public.admin_mock_numbers() to service_role;
