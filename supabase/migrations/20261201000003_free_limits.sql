-- Free accounts get a taste, Premium gets everything. Same start_session as before with the free limits added:
--   * a mock exam: one a month (Africa/Lagos calendar month);
--   * a study-path round: only units in the first five of the syllabus (the same syllabus rank the app shows);
--   * a Subject or Timed round: only the first five topics of the subject (by sort_order, then name). A round
--     with no topic chosen draws only from those five.
-- Quick Five is always free. Premium is profiles.premium_until in the future. The app shows the same limits
-- (lib/free-access.ts); a round that breaks them fails with 'premium_required' and the app sends the student to Subscribe.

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

  -- Set here, not read from the client, so a timed session can't request instant answers.
  v_feedback := case when v_mode in ('quick_five', 'subject') then 'instant' else 'end' end;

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
            where (x ->> 'id')::uuid = u.id and (x ->> 'syllabusRank')::int <= 5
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
