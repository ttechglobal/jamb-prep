-- Fixes from the first day of the study plan:
--  * Students can read their own finished lessons (the table had a policy but no grant, so Read got a 403).
--  * A plan round is 10 questions, one set at a time.
--  * A weekly community quiz is taken one subject at a time: each subject is its own sitting.

grant select on public.read_completions to authenticated;

-- Quiz sittings ---------------------------------------------------------------
-- '' is the single sitting of a mock; a weekly quiz has one sitting per subject.
alter table public.quiz_attempts add column sitting text not null default '';
update public.quiz_attempts a set sitting = a.subject_ids[1]
from public.quizzes q
where q.id = a.quiz_id and q.kind = 'weekly' and cardinality(a.subject_ids) = 1;
alter table public.quiz_attempts drop constraint quiz_attempts_quiz_id_user_id_key;
alter table public.quiz_attempts add constraint quiz_attempts_sitting_key unique (quiz_id, user_id, sitting);

-- The student's attempt at a subject; with no subject, the one still running, else the latest.
create function private.my_sitting(p_quiz uuid, p_user uuid, p_subject text)
returns uuid
language sql
stable
set search_path = ''
as $$
  select id from public.quiz_attempts
  where quiz_id = p_quiz and user_id = p_user and (p_subject is null or sitting in (p_subject, ''))
  order by (submitted_at is null and now() <= deadline_at) desc, started_at desc
  limit 1;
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
    -- Weekly: how each subject this student has started stands.
    'taken', (
      select coalesce(jsonb_object_agg(a.sitting, case when a.submitted_at is not null or now() > a.deadline_at then 'done' else 'running' end), '{}'::jsonb)
      from public.quiz_attempts a
      where a.quiz_id = v.id and a.user_id = auth.uid() and a.sitting <> ''
    )
  );
end;
$$;

-- Starts a sitting, or hands back the one already there. With no subjects, hands back the running one.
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

drop function public.quiz_save(text, jsonb, boolean);
create function public.quiz_save(p_code text, p_answers jsonb, p_submit boolean default false, p_subject text default null)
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
  select * into a from public.quiz_attempts where id = private.my_sitting(v.id, v_user, p_subject) for update;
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

drop function public.quiz_result(text);
create function public.quiz_result(p_code text, p_subject text default null)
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
    'durationSec', a.duration_sec,
    'rank', 1 + (
      select count(*) from public.quiz_attempts o
      where o.quiz_id = v.id and o.sitting = a.sitting and o.submitted_at is not null
        and (o.correct::numeric / o.total > a.correct::numeric / a.total
          or (o.correct::numeric / o.total = a.correct::numeric / a.total and o.duration_sec < a.duration_sec))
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

-- Ranked by share correct, then speed. A weekly quiz has a board for each subject.
drop function public.quiz_leaderboard(text);
create function public.quiz_leaderboard(p_code text, p_subject text default null)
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
      where quiz_id = v.id and submitted_at is not null and (p_subject is null or sitting in (p_subject, ''))
      order by rank
      limit 50
    ) r
  );
end;
$$;

revoke all on function private.my_sitting(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.quiz_save(text, jsonb, boolean, text), public.quiz_result(text, text), public.quiz_leaderboard(text, text)
  from public, anon, authenticated;
grant execute on function public.quiz_leaderboard(text, text) to anon, authenticated;
grant execute on function public.quiz_save(text, jsonb, boolean, text), public.quiz_result(text, text) to authenticated;

-- Starting a round ------------------------------------------------------------
-- The same as before, except that a plan round is 10 questions.
create or replace function public.start_session(p_config jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_mode_text text := p_config ->> 'mode';
  v_mode public.practice_mode;
  v_subjects text[];
  v_topic uuid;
  v_topics uuid[];
  v_unit_ids uuid[];
  v_checkpoint boolean := false;
  v_count int;
  v_duration int;
  v_feedback text;
  v_format public.exam_formats;
  v_session uuid := gen_random_uuid();
  v_config jsonb;
  v_subject text;
  v_want int;
  v_got int;
  v_position int := 0;
  v_premium boolean;
  v_free_topics uuid[];
  v_plan_key text := nullif(p_config ->> 'planKey', '');
  v_plan_week int;
  v_plan public.study_plans;
  v_running uuid;
  v_pool uuid[];
begin
  -- A plan round already running is handed back, so "Continue practising" never starts a second one.
  if v_plan_key is not null then
    select id into v_running from public.practice_sessions
    where user_id = v_user and status = 'in_progress' and config ->> 'planKey' = v_plan_key
    order by started_at desc limit 1;
    if v_running is not null then
      return private.session_payload(v_running);
    end if;
  end if;

  if (
    select count(*) from public.practice_sessions
    where user_id = v_user and started_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  if v_mode_text is null or v_mode_text not in ('quick_five', 'subject', 'timed', 'mock') then
    raise exception 'invalid_mode' using errcode = 'P0001';
  end if;
  v_mode := v_mode_text::public.practice_mode;

  v_premium := exists (select 1 from public.profiles where id = v_user and premium_until > now());

  -- Set here, not read from the client, so a timed session can't request instant answers. A topic round may ask
  -- for Practice (answers at the end) instead of Study (answers after each question); nothing else may.
  v_feedback := case
    when v_mode = 'quick_five' then 'instant'
    when v_mode = 'subject' then case when p_config ->> 'feedback' = 'end' then 'end' else 'instant' end
    else 'end'
  end;

  if v_mode = 'mock' then
    if private.is_guest() then
      raise exception 'account_required' using errcode = 'P0001';
    end if;

    if not v_premium and (
      select count(*) from public.practice_sessions
      where user_id = v_user and mode = 'mock'
        and started_at >= (date_trunc('month', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos')
    ) >= 1 then
      raise exception 'premium_required' using errcode = 'P0001';
    end if;

    select * into v_format from public.exam_formats where active;
    if not found then
      raise exception 'no_exam_format' using errcode = 'P0001';
    end if;

    select array_agg(ss.subject_id order by sub.is_compulsory desc, sub.sort_order)
    into v_subjects
    from public.student_subjects ss
    join public.subjects sub on sub.id = ss.subject_id
    where ss.user_id = v_user;

    if coalesce(cardinality(v_subjects), 0) <> (v_format.rules ->> 'subject_count')::int then
      raise exception 'onboarding_required' using errcode = 'P0001';
    end if;

    v_duration := v_format.total_duration_sec;
  else
    v_subjects := array[p_config -> 'subjectIds' ->> 0];
    if not exists (select 1 from public.subjects where id = v_subjects[1] and active) then
      raise exception 'invalid_subject' using errcode = 'P0001';
    end if;

    v_topic := nullif(p_config ->> 'topicId', '')::uuid;
    if v_topic is not null and not exists (
      select 1 from public.topics where id = v_topic and subject_id = v_subjects[1]
    ) then
      raise exception 'invalid_topic' using errcode = 'P0001';
    end if;

    -- Plan rounds: the topic must be on this student's plan in that week.
    if v_plan_key is not null then
      if v_mode <> 'subject' then
        raise exception 'invalid_plan_topic' using errcode = 'P0001';
      end if;
      v_plan_week := (p_config ->> 'planWeek')::int;
      select * into v_plan from public.study_plans where user_id = v_user and season = private.plan_season();
      if v_plan.user_id is null or not exists (
        select 1 from jsonb_array_elements(v_plan.items) i
        where (i ->> 'week')::int = v_plan_week and i ->> 'key' = v_plan_key and i ->> 'subjectId' = v_subjects[1]
      ) then
        raise exception 'invalid_plan_topic' using errcode = 'P0001';
      end if;
      if not v_premium and v_plan_week not in (v_plan.first_week, v_plan.first_week + 1) then
        raise exception 'premium_required' using errcode = 'P0001';
      end if;
      v_topics := private.plan_topic_ids(v_plan_key);
      v_topic := null;
      if not v_premium then
        v_pool := private.plan_pool(v_plan_key);
      end if;
    end if;

    -- Path rounds: only a "subject" round can target units.
    if v_plan_key is null and (p_config ? 'unitIds' or nullif(p_config ->> 'unitId', '') is not null) then
      if v_mode <> 'subject' then
        raise exception 'invalid_unit' using errcode = 'P0001';
      end if;
      v_unit_ids := case
        when p_config ? 'unitIds' then array(select jsonb_array_elements_text(p_config -> 'unitIds')::uuid)
        else array[(p_config ->> 'unitId')::uuid]
      end;
      v_checkpoint := coalesce((p_config ->> 'checkpoint')::boolean, false);
      if cardinality(v_unit_ids) not between 1 and 10 or (cardinality(v_unit_ids) > 1 and not v_checkpoint) then
        raise exception 'invalid_unit' using errcode = 'P0001';
      end if;
      if (
        select count(*) from public.path_units
        where id = any (v_unit_ids) and subject_id = v_subjects[1] and active
      ) <> cardinality(v_unit_ids) then
        raise exception 'invalid_unit' using errcode = 'P0001';
      end if;
      select array_agg(put.topic_id) into v_topics
      from public.path_unit_topics put
      where put.unit_id = any (v_unit_ids);
      v_topic := null;
    end if;

    -- Free accounts: the first three topics (of the syllabus, and on the path of "most asked" too).
    if not v_premium and v_plan_key is null then
      if v_unit_ids is not null then
        if exists (
          select 1 from unnest(v_unit_ids) as u(id)
          where not exists (
            select 1 from jsonb_array_elements(private.path_subject(v_user, v_subjects[1])) as x
            where (x ->> 'id')::uuid = u.id and least((x ->> 'syllabusRank')::int, (x ->> 'askedRank')::int) <= 3
          )
        ) then
          raise exception 'premium_required' using errcode = 'P0001';
        end if;
      elsif v_topic is not null and v_mode in ('subject', 'timed') then
        select array_agg(t.id) into v_free_topics
        from (
          select id from public.topics
          where subject_id = v_subjects[1] and active
          order by sort_order, name
          limit 3
        ) t;
        if v_free_topics is null or not (v_topic = any (v_free_topics)) then
          raise exception 'premium_required' using errcode = 'P0001';
        end if;
      end if;
    end if;

    if v_mode = 'quick_five' then
      v_count := 5;
      v_topic := null;
    else
      v_count := case when v_plan_key is not null then 10 else (p_config ->> 'count')::int end;
      if v_count is null or v_count not between 1 and 100 then
        raise exception 'invalid_count' using errcode = 'P0001';
      end if;
    end if;

    if v_mode = 'timed' or (v_mode = 'subject' and v_plan_key is null and nullif(p_config ->> 'durationSec', '') is not null) then
      v_duration := (p_config ->> 'durationSec')::int;
      if v_duration is null or v_duration not between 60 and 10800 then
        raise exception 'invalid_duration' using errcode = 'P0001';
      end if;
    end if;
  end if;

  insert into public.practice_sessions (id, user_id, mode, config, feedback, deadline_at, question_count)
  values (
    v_session, v_user, v_mode, '{}'::jsonb, v_feedback,
    case when v_duration is not null then now() + make_interval(secs => v_duration) end,
    0
  );

  foreach v_subject in array v_subjects loop
    v_want := case
      when v_mode <> 'mock' then v_count
      when v_subject = v_format.compulsory_subject_id then (v_format.rules ->> 'compulsory_question_count')::int
      else (v_format.rules ->> 'other_question_count')::int
    end;

    if not v_premium then
      -- The fixed set (or the plan topic's own 25), narrowed to the topics asked for.
      insert into public.practice_session_questions (session_id, position, question_id, subject_id)
      select v_session, v_position + row_number() over (), id, v_subject
      from private.pick_from(
        v_user,
        coalesce(v_pool, private.free_ids(v_subject)),
        case
          when v_pool is not null then null
          when v_topic is not null then array[v_topic]
          else v_topics
        end,
        v_want
      ) as id;
    elsif v_topics is not null then
      insert into public.practice_session_questions (session_id, position, question_id, subject_id)
      select v_session, v_position + row_number() over (), id, v_subject
      from private.pick_unit_questions(v_user, v_topics, v_want) as id;
    else
      insert into public.practice_session_questions (session_id, position, question_id, subject_id)
      select v_session, v_position + row_number() over (), id, v_subject
      from private.pick_questions(v_user, v_subject, v_topic, v_want) as id;
    end if;

    get diagnostics v_got = row_count;
    if v_got = 0 then
      raise exception 'no_questions' using errcode = 'P0001';
    end if;
    if v_mode = 'mock' and v_got < v_want then
      raise exception 'insufficient_questions' using errcode = 'P0001';
    end if;
    v_position := v_position + v_got;
  end loop;

  v_config := jsonb_build_object(
    'mode', v_mode,
    'subjectIds', to_jsonb(v_subjects),
    'topicId', v_topic,
    'count', v_position,
    'durationSec', v_duration,
    'feedback', v_feedback
  );
  if v_mode = 'mock' then
    v_config := v_config || jsonb_build_object('maxPerSubject', (v_format.rules ->> 'max_per_subject')::int);
  end if;
  if v_unit_ids is not null then
    v_config := v_config || jsonb_build_object('unitIds', to_jsonb(v_unit_ids), 'checkpoint', v_checkpoint);
  end if;
  if v_plan_key is not null then
    v_config := v_config || jsonb_build_object('planKey', v_plan_key, 'planWeek', v_plan_week);
  end if;

  update public.practice_sessions
  set config = v_config, question_count = v_position
  where id = v_session;

  return private.session_payload(v_session);
end;
$$;
