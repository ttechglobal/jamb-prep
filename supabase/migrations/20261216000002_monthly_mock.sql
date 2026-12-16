-- The monthly mock: open to anyone (no account, plan or Premium), scored out of 400, with topics to work on.
-- Rules: ../jambprep-design/monthly-mock/SPEC.md

alter table public.quizzes add column open_to_all boolean not null default false;
-- Out of 400: each subject out of 100. Filled when an attempt at an open mock is closed.
alter table public.quiz_attempts add column score int;

create or replace function private.close_quiz_attempt(p_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.quiz_attempts a
  set submitted_at = least(now(), a.deadline_at),
      duration_sec = greatest(0, floor(extract(epoch from least(now(), a.deadline_at) - a.started_at)))::int,
      correct = (
        select count(*)::int from public.quiz_questions q
        where q.quiz_id = a.quiz_id and q.subject_id = any (a.subject_ids) and a.answers ->> q.position::text = q.correct_option
      ),
      score = (
        select sum(s.mark)::int
        from (
          select round(100.0 * count(*) filter (where a.answers ->> q.position::text = q.correct_option) / count(*)) as mark
          from public.quiz_questions q
          where q.quiz_id = a.quiz_id and q.subject_id = any (a.subject_ids)
          group by q.subject_id
        ) s
        where exists (select 1 from public.quizzes z where z.id = a.quiz_id and z.open_to_all)
      )
  where a.id = p_id and a.submitted_at is null;
$$;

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
    return private.quiz_attempt_payload(v_id);
  end if;

  if now() < v.opens_at then
    raise exception 'quiz_not_open' using errcode = 'P0001';
  end if;
  if now() >= v.closes_at then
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
  return private.quiz_attempt_payload(v_id);
end;
$$;

create or replace function public.quiz_result(p_code text, p_subject text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
  a public.quiz_attempts;
  v_locked text;
begin
  select * into a from public.quiz_attempts where id = private.my_sitting(v.id, v_user, p_subject);
  if a.id is null then
    return null;
  end if;
  if a.submitted_at is null then
    if now() <= a.deadline_at then
      return null;
    end if;
    perform private.close_quiz_attempt(a.id);
    select * into a from public.quiz_attempts where id = a.id;
  end if;

  v_locked := case
    when private.is_guest() then 'account'
    when v.reveal = 'after_close' and now() < v.closes_at then 'until_close'
  end;

  return jsonb_build_object(
    'name', a.name,
    'correct', a.correct,
    'total', a.total,
    'score', a.score,
    'durationSec', a.duration_sec,
    -- An open mock ranks by the score out of 400; a community quiz by the share correct. Then by speed.
    'rank', 1 + (
      select count(*) from public.quiz_attempts o
      where o.quiz_id = v.id and o.sitting = a.sitting and o.submitted_at is not null
        and (
          coalesce(o.score, o.correct::numeric / o.total) > coalesce(a.score, a.correct::numeric / a.total)
          or (coalesce(o.score, o.correct::numeric / o.total) = coalesce(a.score, a.correct::numeric / a.total) and o.duration_sec < a.duration_sec)
        )
    ),
    'finishers', (select count(*)::int from public.quiz_attempts where quiz_id = v.id and sitting = a.sitting and submitted_at is not null),
    'bySubject', (
      select jsonb_agg(jsonb_build_object('id', s.subject_id, 'name', sub.name, 'correct', s.correct, 'total', s.total) order by sub.name)
      from (
        select q.subject_id,
          count(*) filter (where a.answers ->> q.position::text = q.correct_option)::int as correct,
          count(*)::int as total
        from public.quiz_questions q
        where q.quiz_id = v.id and q.subject_id = any (a.subject_ids)
        group by q.subject_id
      ) s
      join public.subjects sub on sub.id = s.subject_id
    ),
    -- Topics under 60%, weakest first. Two questions at least, so a single answer is never given away.
    'weakTopics', (
      select coalesce(jsonb_agg(jsonb_build_object('subjectId', w.subject_id, 'topic', w.topic, 'correct', w.correct, 'total', w.total)
        order by w.share, w.total desc, w.topic), '[]'::jsonb)
      from (
        select q.subject_id, q.question ->> 'topicName' as topic,
          count(*) filter (where a.answers ->> q.position::text = q.correct_option)::int as correct,
          count(*)::int as total,
          (count(*) filter (where a.answers ->> q.position::text = q.correct_option))::numeric / count(*) as share
        from public.quiz_questions q
        where v.open_to_all and q.quiz_id = v.id and q.subject_id = any (a.subject_ids) and q.question ->> 'topicName' is not null
        group by q.subject_id, q.question ->> 'topicName'
        having count(*) >= 2 and (count(*) filter (where a.answers ->> q.position::text = q.correct_option))::numeric / count(*) < 0.6
        order by share, total desc, topic
        limit 5
      ) w
    ),
    'locked', v_locked,
    'closesAt', v.closes_at,
    'review', case when v_locked is null then (
      select jsonb_agg(jsonb_build_object(
        'position', q.position,
        'question', q.question,
        'selected', a.answers ->> q.position::text,
        'correctOption', q.correct_option,
        'solution', q.solution
      ) order by q.position)
      from public.quiz_questions q
      where q.quiz_id = v.id and q.subject_id = any (a.subject_ids)
    ) end
  );
end;
$$;

create or replace function public.quiz_leaderboard(p_code text, p_subject text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.quizzes := private.find_quiz(p_code);
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', r.rank, 'name', private.leaderboard_name(r.name), 'correct', r.correct, 'total', r.total, 'score', r.score,
      'me', r.user_id is not distinct from auth.uid()
    ) order by r.rank), '[]'::jsonb)
    from (
      select user_id, name, correct, total, score,
        rank() over (order by coalesce(score, correct::numeric / total) desc, duration_sec) as rank
      from public.quiz_attempts
      where quiz_id = v.id and submitted_at is not null and (p_subject is null or sitting in (p_subject, ''))
      order by rank
      limit 50
    ) r
  );
end;
$$;
