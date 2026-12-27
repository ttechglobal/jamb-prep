-- A monthly mock can be started until the next one opens. closes_at keeps its meaning: the leaderboard is final and the
-- answers open. A late entry (started after it) is marked and ranked like any other.
-- Rules: ../jambprep-design/monthly-mock/SPEC.md, "Late entry". Keep lib/quiz/monthly.ts in step.

-- The last moment a paper can be started. Three weeks from opening where the next mock is not published yet.
create function private.mock_until(v public.quizzes)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select case when v.open_to_all then greatest(v.closes_at, coalesce(
    (select min(z.opens_at) from public.quizzes z where z.open_to_all and z.opens_at > v.opens_at),
    v.opens_at + interval '21 days'
  )) else v.closes_at end;
$$;
revoke all on function private.mock_until(public.quizzes) from public, anon, authenticated;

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
    'state', case when now() < v.opens_at then 'upcoming' when now() >= private.mock_until(v) then 'closed' else 'open' end,
    -- A monthly mock past its own close: still open to start, but no longer on the leaderboard.
    'late', now() >= v.closes_at and now() < private.mock_until(v),
    'until', private.mock_until(v),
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

create or replace function private.tick_mock(p_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.quiz_attempts a
  set used_sec = t.used,
      seen_at = now(),
      deadline_at = case when t.used >= t.allowed then now()
        else greatest(t.closes_at, now() + make_interval(secs => t.allowed - t.used)) end
  from (
    -- A late entry's clock stops like any other until the next mock opens.
    select x.id, case when x.started_at >= z.closes_at then private.mock_until(z) else z.closes_at end as closes_at,
      x.total * z.seconds_per_question as allowed,
      coalesce(x.used_sec, floor(extract(epoch from now() - x.started_at))::int)
        + case
            when x.seen_at is null then 0
            when now() - x.seen_at <= interval '90 seconds' or now() >= case when x.started_at >= z.closes_at then private.mock_until(z) else z.closes_at end then floor(extract(epoch from now() - x.seen_at))::int
            else 0
          end as used
    from public.quiz_attempts x
    join public.quizzes z on z.id = x.quiz_id
    where x.id = p_id and z.open_to_all and x.submitted_at is null
      -- A paper whose time is up stays up.
      and x.deadline_at > now() - interval '60 seconds'
  ) t
  where a.id = t.id;
$$;

create or replace function public.quiz_start(p_code text, p_name text, p_subject_ids text[])
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
  v_name text := trim(coalesce(p_name, ''));
  v_subjects text[];
  v_sitting text;
  v_total int;
  v_id uuid;
begin
  select array_agg(distinct s) into v_subjects from unnest(p_subject_ids) s;
  if v.kind = 'mock' or v_subjects is null then
    v_id := private.my_sitting(v.id, v_user, null);
  elsif cardinality(v_subjects) = 1 then
    select id into v_id from public.quiz_attempts where quiz_id = v.id and user_id = v_user and sitting = v_subjects[1];
  end if;
  if v_id is not null then
    perform private.tick_mock(v_id);
    return private.quiz_attempt_payload(v_id);
  end if;

  if now() < v.opens_at then
    raise exception 'quiz_not_open' using errcode = 'P0001';
  end if;
  if now() >= private.mock_until(v) then
    raise exception 'quiz_closed' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 2 and 30 then
    raise exception 'invalid_name' using errcode = 'P0001';
  end if;

  if v_subjects is null or cardinality(v_subjects) > (case when v.kind = 'weekly' then 1 else v.max_subjects end) or exists (
    select 1 from unnest(v_subjects) s
    where not exists (select 1 from public.quiz_questions q where q.quiz_id = v.id and q.subject_id = s)
  ) then
    raise exception 'invalid_subjects' using errcode = 'P0001';
  end if;
  -- Scores are only comparable if everyone sits the same shape of paper: English and the full count.
  if v.open_to_all and (
    not ('english' = any (v_subjects))
    or cardinality(v_subjects) <> least(v.max_subjects, (select count(distinct subject_id) from public.quiz_questions where quiz_id = v.id))
  ) then
    raise exception 'invalid_subjects' using errcode = 'P0001';
  end if;
  v_sitting := case when v.kind = 'weekly' then v_subjects[1] else '' end;

  select count(*)::int into v_total from public.quiz_questions where quiz_id = v.id and subject_id = any (v_subjects);

  -- Someone who starts just before closing still gets their full time.
  insert into public.quiz_attempts (quiz_id, user_id, name, subject_ids, sitting, deadline_at, total)
  values (v.id, v_user, v_name, v_subjects, v_sitting, now() + make_interval(secs => v_total * v.seconds_per_question), v_total)
  on conflict (quiz_id, user_id, sitting) do nothing;

  select id into v_id from public.quiz_attempts where quiz_id = v.id and user_id = v_user and sitting = v_sitting;
  perform private.tick_mock(v_id);
  return private.quiz_attempt_payload(v_id);
end;
$$;
