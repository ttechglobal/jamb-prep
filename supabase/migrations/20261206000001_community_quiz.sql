-- Community quizzes and public mocks, joined with a code.
--  * A quiz holds a frozen copy of its questions, so later edits to the bank never change a quiz people sat,
--    and questions written just for a quiz never appear in ordinary practice.
--  * One quiz covers many subjects. Each student picks theirs when they start.
--  * Guests can join and see their score. Seeing the answers needs an account.
--  * The tables have no policies and no grants: everything goes through the functions below.
--
-- Not applied to the database yet. Review, then apply.

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4,12}$'),
  kind text not null check (kind in ('weekly', 'mock')),
  title text not null,
  week int check (week between 1 and 60),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  seconds_per_question int not null default 60 check (seconds_per_question between 15 and 600),
  -- How many subjects one student may take.
  max_subjects int not null default 4 check (max_subjects between 1 and 12),
  -- 'after_close' keeps answers from being passed around while the quiz is still open.
  reveal text not null default 'after_close' check (reveal in ('after_close', 'immediate')),
  created_at timestamptz not null default now(),
  check (closes_at > opens_at)
);

create table public.quiz_questions (
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  position int not null,
  subject_id text not null references public.subjects (id),
  -- What a student sees: the same shape as a practice question. Holds no answer.
  question jsonb not null,
  correct_option text not null check (correct_option in ('A', 'B', 'C', 'D')),
  solution jsonb,
  -- The bank question it was copied from. Null for questions written for the quiz.
  source_question_id uuid references public.questions (id) on delete set null,
  primary key (quiz_id, position)
);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  subject_ids text[] not null,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  -- {"<position>": "A"}
  answers jsonb not null default '{}'::jsonb,
  total int not null,
  correct int,
  duration_sec int,
  unique (quiz_id, user_id)
);
create index quiz_attempts_rank_idx on public.quiz_attempts (quiz_id, correct desc, duration_sec) where submitted_at is not null;
create index quiz_attempts_user_idx on public.quiz_attempts (user_id);

alter table public.quizzes enable row level security;
alter table public.quiz_questions enable row level security;
alter table public.quiz_attempts enable row level security;
revoke all on public.quizzes, public.quiz_questions, public.quiz_attempts from anon, authenticated;

create function private.find_quiz(p_code text)
returns public.quizzes
language plpgsql
stable
set search_path = ''
as $$
declare
  v public.quizzes;
begin
  select * into v from public.quizzes where code = upper(trim(coalesce(p_code, '')));
  if v.id is null then
    raise exception 'quiz_not_found' using errcode = 'P0001';
  end if;
  return v;
end;
$$;

-- Only answers to questions in the student's own subjects, with a real option letter, are kept.
create function private.clean_quiz_answers(p_quiz uuid, p_subjects text[], p_answers jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(q.position::text, p_answers ->> q.position::text), '{}'::jsonb)
  from public.quiz_questions q
  where q.quiz_id = p_quiz
    and q.subject_id = any (p_subjects)
    and p_answers ->> q.position::text in ('A', 'B', 'C', 'D');
$$;

create function private.close_quiz_attempt(p_id uuid)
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
      )
  where a.id = p_id and a.submitted_at is null;
$$;

create function private.quiz_attempt_payload(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'deadlineAt', a.deadline_at,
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
  where a.id = p_id;
$$;

-- What the join screen shows. Open to visitors who have not started anything yet.
create function public.quiz_info(p_code text)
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
    'secondsPerQuestion', v.seconds_per_question,
    'maxSubjects', v.max_subjects,
    'subjects', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.subject_id, 'name', sub.name, 'questions', s.n) order by sub.name), '[]'::jsonb)
      from (select subject_id, count(*)::int as n from public.quiz_questions where quiz_id = v.id group by subject_id) s
      join public.subjects sub on sub.id = s.subject_id
    ),
    'entrants', (select count(*)::int from public.quiz_attempts where quiz_id = v.id),
    'mine', (
      select case when a.submitted_at is not null or now() > a.deadline_at then 'done' else 'running' end
      from public.quiz_attempts a
      where a.quiz_id = v.id and a.user_id = auth.uid()
    )
  );
end;
$$;

-- Starts an attempt, or hands back the one already running. One attempt per person per quiz.
create function public.quiz_start(p_code text, p_name text, p_subject_ids text[])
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
  v_total int;
  v_id uuid;
begin
  select id into v_id from public.quiz_attempts where quiz_id = v.id and user_id = v_user;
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

  select array_agg(distinct s) into v_subjects from unnest(p_subject_ids) s;
  if v_subjects is null or cardinality(v_subjects) > v.max_subjects or exists (
    select 1 from unnest(v_subjects) s
    where not exists (select 1 from public.quiz_questions q where q.quiz_id = v.id and q.subject_id = s)
  ) then
    raise exception 'invalid_subjects' using errcode = 'P0001';
  end if;

  select count(*)::int into v_total from public.quiz_questions where quiz_id = v.id and subject_id = any (v_subjects);

  -- Someone who starts just before closing still gets their full time.
  insert into public.quiz_attempts (quiz_id, user_id, name, subject_ids, deadline_at, total)
  values (v.id, v_user, v_name, v_subjects, now() + make_interval(secs => v_total * v.seconds_per_question), v_total)
  on conflict (quiz_id, user_id) do nothing;

  select id into v_id from public.quiz_attempts where quiz_id = v.id and user_id = v_user;
  return private.quiz_attempt_payload(v_id);
end;
$$;

-- Saves the answers so far, and closes the attempt when p_submit is true. The app saves as the student goes,
-- so a dropped connection or a closed tab loses little. Anything arriving over a minute late is ignored.
create function public.quiz_save(p_code text, p_answers jsonb, p_submit boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
  a public.quiz_attempts;
begin
  select * into a from public.quiz_attempts where quiz_id = v.id and user_id = v_user for update;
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

create function public.quiz_result(p_code text)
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
  select * into a from public.quiz_attempts where quiz_id = v.id and user_id = v_user;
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
    'durationSec', a.duration_sec,
    'rank', 1 + (
      select count(*) from public.quiz_attempts o
      where o.quiz_id = v.id and o.submitted_at is not null
        and (o.correct::numeric / o.total > a.correct::numeric / a.total
          or (o.correct::numeric / o.total = a.correct::numeric / a.total and o.duration_sec < a.duration_sec))
    ),
    'finishers', (select count(*)::int from public.quiz_attempts where quiz_id = v.id and submitted_at is not null),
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

-- Ranked by share correct, then speed, because students take different numbers of questions.
create function public.quiz_leaderboard(p_code text)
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
      'rank', r.rank, 'name', private.leaderboard_name(r.name), 'correct', r.correct, 'total', r.total, 'me', r.user_id is not distinct from auth.uid()
    ) order by r.rank), '[]'::jsonb)
    from (
      select user_id, name, correct, total,
        rank() over (order by correct::numeric / total desc, duration_sec) as rank
      from public.quiz_attempts
      where quiz_id = v.id and submitted_at is not null
      order by rank
      limit 50
    ) r
  );
end;
$$;

revoke all on function public.quiz_info(text), public.quiz_start(text, text, text[]), public.quiz_save(text, jsonb, boolean),
  public.quiz_result(text), public.quiz_leaderboard(text) from public, anon, authenticated;
grant execute on function public.quiz_info(text), public.quiz_leaderboard(text) to anon, authenticated;
grant execute on function public.quiz_start(text, text, text[]), public.quiz_save(text, jsonb, boolean), public.quiz_result(text) to authenticated;
