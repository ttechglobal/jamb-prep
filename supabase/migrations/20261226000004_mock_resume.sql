-- A monthly mock can be left and continued. Its clock counts only the time the paper is open: the page checks in
-- about once a minute, and a longer silence is not counted. Once the mock has closed the clock no longer stops.
-- Community quizzes are unchanged.

alter table public.quiz_attempts add column used_sec int, add column seen_at timestamptz;

-- Adds the time since the last check-in, and moves the deadline: an unfinished paper waits until the mock closes.
create function private.tick_mock(p_id uuid)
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
    select x.id, z.closes_at, x.total * z.seconds_per_question as allowed,
      coalesce(x.used_sec, floor(extract(epoch from now() - x.started_at))::int)
        + case
            when x.seen_at is null then 0
            when now() - x.seen_at <= interval '90 seconds' or now() >= z.closes_at then floor(extract(epoch from now() - x.seen_at))::int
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
revoke all on function private.tick_mock(uuid) from public, anon, authenticated;

-- The same as before, except that a resumable paper is timed by the time it used.
create or replace function private.close_quiz_attempt(p_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  update public.quiz_attempts a
  set submitted_at = least(now(), a.deadline_at),
      duration_sec = coalesce(a.used_sec, greatest(0, floor(extract(epoch from least(now(), a.deadline_at) - a.started_at)))::int),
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

-- The clock sent to the page is what is left, not the stored deadline.
create or replace function private.quiz_attempt_payload(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'deadlineAt', case
      when a.used_sec is not null and a.submitted_at is null and a.deadline_at > now()
        then now() + make_interval(secs => greatest(a.total * z.seconds_per_question - a.used_sec, 0))
      else a.deadline_at end,
    'serverNow', now(),
    'subjectIds', to_jsonb(a.subject_ids),
    'answers', a.answers,
    'questions', (
      select coalesce(jsonb_agg(jsonb_build_object('position', q.position, 'question', q.question) order by q.position), '[]'::jsonb)
      from public.quiz_questions q
      where q.quiz_id = a.quiz_id and q.subject_id = any (a.subject_ids)
    )
  )
  from public.quiz_attempts a
  join public.quizzes z on z.id = a.quiz_id
  where a.id = p_id;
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
  perform private.tick_mock(v_id);
  return private.quiz_attempt_payload(v_id);
end;
$$;

create or replace function public.quiz_save(p_code text, p_answers jsonb, p_submit boolean default false, p_subject text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
  a public.quiz_attempts;
  v_id uuid := private.my_sitting(v.id, v_user, p_subject);
begin
  perform private.tick_mock(v_id);
  select * into a from public.quiz_attempts where id = v_id for update;
  if a.id is null then
    raise exception 'quiz_not_started' using errcode = 'P0001';
  end if;
  if a.submitted_at is null and now() <= a.deadline_at + interval '60 seconds' then
    update public.quiz_attempts
    set answers = private.clean_quiz_answers(v.id, a.subject_ids, coalesce(p_answers, '{}'::jsonb))
    where id = a.id;
  end if;
  if p_submit or now() > a.deadline_at + interval '60 seconds' then
    perform private.close_quiz_attempt(a.id);
  end if;
  return jsonb_build_object('submitted', (select submitted_at is not null from public.quiz_attempts where id = a.id));
end;
$$;

-- Papers in progress when this arrives carry on with the time they have used so far.
update public.quiz_attempts a
set used_sec = floor(extract(epoch from now() - a.started_at))::int,
    seen_at = now(),
    deadline_at = greatest(z.closes_at, a.deadline_at)
from public.quizzes z
where z.id = a.quiz_id and z.open_to_all and a.submitted_at is null and a.deadline_at > now();
