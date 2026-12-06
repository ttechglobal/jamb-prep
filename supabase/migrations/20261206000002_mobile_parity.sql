-- Four changes that came from the mobile app:
--   1. Free accounts open the first five topics of the syllabus AND the first five of "most asked" (was syllabus only).
--   2. A topic round can be Study (answers after each question, as before) or Practice (answers at the end).
--   3. Pace: how long each answer took, worked out from when answers were saved. No new column, nothing to backfill.
--   4. Study timetable: a study time can name a subject, and a student can have up to 21 (one a day for three a day).
-- Not applied automatically. Run with `npm run db:push` once the app side is ready.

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
begin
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

    -- Path rounds: only a "subject" round can target units.
    if p_config ? 'unitIds' or nullif(p_config ->> 'unitId', '') is not null then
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

    -- Free accounts: the first five topics only.
    if not v_premium then
      if v_unit_ids is not null then
        if exists (
          select 1 from unnest(v_unit_ids) as u(id)
          where not exists (
            select 1 from jsonb_array_elements(private.path_subject(v_user, v_subjects[1])) as x
            where (x ->> 'id')::uuid = u.id and least((x ->> 'syllabusRank')::int, (x ->> 'askedRank')::int) <= 5
          )
        ) then
          raise exception 'premium_required' using errcode = 'P0001';
        end if;
      elsif v_mode in ('subject', 'timed') then
        select array_agg(t.id) into v_free_topics
        from (
          select id from public.topics
          where subject_id = v_subjects[1] and active
          order by sort_order, name
          limit 5
        ) t;
        if v_topic is not null then
          if v_free_topics is null or not (v_topic = any (v_free_topics)) then
            raise exception 'premium_required' using errcode = 'P0001';
          end if;
        else
          v_topics := v_free_topics;
        end if;
      end if;
    end if;

    if v_mode = 'quick_five' then
      v_count := 5;
      v_topic := null;
    else
      v_count := (p_config ->> 'count')::int;
      if v_count is null or v_count not between 1 and 100 then
        raise exception 'invalid_count' using errcode = 'P0001';
      end if;
    end if;

    if v_mode = 'timed' or (v_mode = 'subject' and nullif(p_config ->> 'durationSec', '') is not null) then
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

    if v_topics is not null then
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

  update public.practice_sessions
  set config = v_config, question_count = v_position
  where id = v_session;

  return private.session_payload(v_session);
end;
$$;

-- 3. Pace ---------------------------------------------------------------------------------------------------------
-- Time on a question = when it was answered minus when the one before it was answered (the session start for the
-- first). A gap over ten minutes is a break, not thinking, so it is capped at ten minutes.
create or replace function private.answer_pace(p_user uuid)
returns table (session_id uuid, question_id uuid, subject_id text, ms int)
language sql
stable
security definer
set search_path = ''
as $$
  select a.session_id, a.question_id, q.subject_id,
    least(600000, greatest(0, round(extract(epoch from (
      a.answered_at - coalesce(lag(a.answered_at) over (partition by a.session_id order by a.answered_at), s.started_at)
    )) * 1000)))::int
  from public.practice_answers a
  join public.practice_sessions s on s.id = a.session_id
  join public.practice_session_questions q on q.session_id = a.session_id and q.question_id = a.question_id
  where a.user_id = p_user;
$$;

-- One session: the time on each question and the average. { "perQuestion": { "<question id>": ms }, "averageMs": n }
create function public.session_pace(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  return (
    select jsonb_build_object(
      'perQuestion', coalesce(jsonb_object_agg(p.question_id::text, p.ms), '{}'::jsonb),
      'averageMs', case when count(*) = 0 then null else round(avg(p.ms))::int end
    )
    from private.answer_pace(v_user) p
    where p.session_id = p_session_id
  );
end;
$$;

-- The student's average time on a question in each subject, over their last 300 answers there.
-- { "<subject id>": averageMs }
create function public.subject_pace()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  return coalesce((
    select jsonb_object_agg(r.subject_id, r.avg_ms)
    from (
      select subject_id, round(avg(ms))::int as avg_ms
      from (
        select p.subject_id, p.ms,
          row_number() over (partition by p.subject_id order by s.started_at desc, p.question_id) as rn
        from private.answer_pace(v_user) p
        join public.practice_sessions s on s.id = p.session_id
      ) x
      where rn <= 300
      group by subject_id
    ) r
  ), '{}'::jsonb);
end;
$$;

revoke all on function private.answer_pace(uuid) from public, anon, authenticated;
revoke all on function public.session_pace(uuid), public.subject_pace() from public, anon;
grant execute on function public.session_pace(uuid), public.subject_pace() to authenticated;

-- 4. Study timetable ----------------------------------------------------------------------------------------------
alter table public.study_times add column subject_id text references public.subjects (id) on delete set null;

drop function public.get_study_times();
create function public.get_study_times()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_account();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'time', to_char(at_time, 'HH24:MI'), 'days', days, 'subject', subject_id) order by at_time)
    from public.study_times where user_id = v_user
  ), '[]'::jsonb);
end;
$$;

-- Replaces the student's timetable with the list given:
--   [{ "time": "18:30", "days": [1,2,3,4,5], "subject": "mathematics" }, ...]   (subject is optional)
-- Up to 21 entries. Two entries may not share a time on the same day.
create or replace function public.set_study_times(p_times jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_account();
  v_item jsonb;
  v_time text;
  v_days smallint[];
  v_subject text;
  v_taken text[] := '{}';
  v_keys text[];
begin
  if p_times is null or jsonb_typeof(p_times) <> 'array' or jsonb_array_length(p_times) > 21 then
    raise exception 'invalid_study_times' using errcode = 'P0001';
  end if;

  delete from public.study_times where user_id = v_user;

  for v_item in select * from jsonb_array_elements(p_times) loop
    v_time := v_item ->> 'time';
    if v_time is null or v_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or jsonb_typeof(v_item -> 'days') <> 'array' then
      raise exception 'invalid_study_times' using errcode = 'P0001';
    end if;
    select coalesce(array_agg(distinct d::smallint order by d::smallint), '{}') into v_days
    from jsonb_array_elements_text(v_item -> 'days') as d
    where d ~ '^[1-7]$';
    if cardinality(v_days) = 0 or cardinality(v_days) <> jsonb_array_length(v_item -> 'days') then
      raise exception 'invalid_study_times' using errcode = 'P0001';
    end if;

    select array_agg(v_time || '/' || d) into v_keys from unnest(v_days) as d;
    if v_keys && v_taken then
      raise exception 'invalid_study_times' using errcode = 'P0001';
    end if;
    v_taken := v_taken || v_keys;

    v_subject := nullif(v_item ->> 'subject', '');
    if v_subject is not null and not exists (select 1 from public.subjects where id = v_subject and active) then
      raise exception 'invalid_study_times' using errcode = 'P0001';
    end if;

    insert into public.study_times (user_id, at_time, days, subject_id) values (v_user, v_time::time, v_days, v_subject);
  end loop;
end;
$$;

-- Same as before, plus the subject of the study time, so the reminder can name it.
drop function public.study_reminders_due(timestamptz);
create function public.study_reminders_due(p_now timestamptz default now())
returns table (uid uuid, first_name text, slot time, promise_kind text, promise_amount int, subject_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone 'Africa/Lagos';
  v_day date := v_local::date;
  v_dow smallint := extract(isodow from v_local)::smallint;
  v_now_min int := (extract(hour from v_local) * 60 + extract(minute from v_local))::int;
begin
  return query
  with due as (
    select st.user_id as who, st.at_time as at, st.subject_id as sub
    from public.study_times st
    where v_dow = any (st.days)
      and v_now_min - (extract(hour from st.at_time) * 60 + extract(minute from st.at_time))::int between 0 and 29
      and not exists (
        select 1 from public.practice_answers a
        where a.user_id = st.user_id and (a.answered_at at time zone 'Africa/Lagos')::date = v_day
      )
  ), claimed as (
    insert into public.study_reminder_log as l (user_id, day, at_time)
    select d.who, v_day, d.at from due d
    on conflict do nothing
    returning l.user_id as who, l.at_time as at
  )
  select c.who, private.first_name(c.who), c.at, pc.kind, pc.amount, sb.name
  from claimed c
  join due d on d.who = c.who and d.at = c.at
  left join public.subjects sb on sb.id = d.sub
  left join public.partner_commitments pc on pc.user_id = c.who;
end;
$$;

revoke all on function public.study_reminders_due(timestamptz) from public, anon, authenticated;
grant execute on function public.study_reminders_due(timestamptz) to service_role;

revoke all on function public.get_study_times() from public, anon;
grant execute on function public.get_study_times() to authenticated;
