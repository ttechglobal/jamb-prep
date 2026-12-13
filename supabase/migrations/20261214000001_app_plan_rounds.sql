-- A study plan set practised in the phone app counts towards the plan topic's stars, as on the web. The app sends
-- planKey and planWeek with the round. Same function as 20261213000001 otherwise.

create or replace function public.app_upload_round(p_round jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_id uuid;
  v_owner uuid;
  v_mode public.practice_mode;
  v_feedback text;
  v_started timestamptz;
  v_submitted timestamptz;
  v_duration int;
  v_topic uuid;
  v_subjects text[];
  v_total int;
  v_config jsonb;
  v_plan_key text := nullif(p_round ->> 'planKey', '');
  v_plan_week int := private.safe_int(p_round ->> 'planWeek');
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if private.is_guest() then
    raise exception 'account_required' using errcode = 'P0001';
  end if;

  if p_round is null or coalesce(p_round ->> 'id', '') !~* v_uuid
    or coalesce(p_round ->> 'mode', '') not in ('quick_five', 'subject', 'timed', 'mock')
    or jsonb_typeof(p_round -> 'questions') is distinct from 'array'
    or jsonb_array_length(p_round -> 'questions') not between 1 and 200
  then
    return jsonb_build_object('status', 'skipped', 'reason', 'bad_round');
  end if;

  v_id := (p_round ->> 'id')::uuid;
  -- Two sends of the same round wait for each other, so it is saved once.
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  select user_id into v_owner from public.practice_sessions where id = v_id;
  if found then
    return case when v_owner = v_user then jsonb_build_object('status', 'duplicate')
                else jsonb_build_object('status', 'skipped', 'reason', 'not_yours') end;
  end if;

  v_submitted := least(private.safe_timestamptz(p_round ->> 'submittedAt'), now());
  v_started := private.safe_timestamptz(p_round ->> 'startedAt');
  if private.safe_timestamptz(p_round ->> 'submittedAt') is null or v_started is null then
    return jsonb_build_object('status', 'skipped', 'reason', 'bad_round');
  end if;
  if v_submitted < now() - interval '60 days' then
    return jsonb_build_object('status', 'skipped', 'reason', 'too_old');
  end if;
  v_started := greatest(least(v_started, v_submitted), v_submitted - interval '4 hours');

  -- A ceiling no student reaches, so a copied app cannot pour XP onto the leaderboard.
  if (
    select count(*) from public.practice_sessions
    where user_id = v_user and config ->> 'source' = 'app' and submitted_at > now() - interval '1 day'
  ) >= 100 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  v_mode := (p_round ->> 'mode')::public.practice_mode;
  v_feedback := case when p_round ->> 'feedback' = 'end' then 'end' else 'instant' end;
  v_duration := private.safe_int(p_round ->> 'durationSec');
  v_topic := case when coalesce(p_round ->> 'topicId', '') ~* v_uuid then (p_round ->> 'topicId')::uuid end;

  -- Only questions the bank still has, each once, in the order shown. The subject comes from the bank.
  drop table if exists pg_temp.app_round;
  create temp table app_round on commit drop as
  select row_number() over (order by x.n)::int as position, q.id as question_id, q.subject_id, x.selected, x.ms
  from (
    select distinct on (e ->> 'id')
      (e ->> 'id') as id,
      n,
      case when e ->> 'selected' in ('A', 'B', 'C', 'D') then e ->> 'selected' end as selected,
      least(greatest(coalesce(private.safe_int(e ->> 'ms'), 0), 0), 600000) as ms
    from jsonb_array_elements(p_round -> 'questions') with ordinality as t(e, n)
    where e ->> 'id' ~* v_uuid
    order by e ->> 'id', n
  ) x
  join public.questions q on q.id = x.id::uuid;

  select count(*)::int into v_total from pg_temp.app_round;
  if v_total = 0 then
    return jsonb_build_object('status', 'skipped', 'reason', 'no_questions');
  end if;
  select array_agg(s.subject_id order by s.first) into v_subjects
  from (select subject_id, min(position) as first from pg_temp.app_round group by subject_id) s;

  v_config := jsonb_build_object(
    'mode', v_mode,
    'subjectIds', to_jsonb(v_subjects),
    'topicId', v_topic,
    'count', v_total,
    'durationSec', v_duration,
    'feedback', v_feedback,
    'source', 'app'
  );
  if v_mode = 'mock' then
    v_config := v_config || jsonb_build_object('maxPerSubject',
      coalesce((select (rules ->> 'max_per_subject')::int from public.exam_formats where active), 100));
  end if;

  -- A study plan set earns its topic stars (the plan_on_session_done trigger) only when it is what the app would
  -- have been given on the web: on this student's plan, open to them when it was played, only that topic's
  -- questions, and a full set. Otherwise it still counts as an ordinary round.
  if v_plan_key is not null and v_mode = 'subject' and cardinality(v_subjects) = 1
    and exists (
      select 1
      from public.study_plans sp
      cross join lateral jsonb_array_elements(sp.items) i
      where sp.user_id = v_user and sp.season = private.plan_season()
        and i ->> 'key' = v_plan_key and (i ->> 'week')::int = v_plan_week and i ->> 'subjectId' = v_subjects[1]
        and (v_plan_week in (sp.first_week, sp.first_week + 1)
             or exists (select 1 from public.profiles where id = v_user and premium_until > v_started))
    )
    and not exists (
      select 1 from pg_temp.app_round r join public.questions q on q.id = r.question_id
      where q.topic_id is null or not (q.topic_id = any (private.plan_topic_ids(v_plan_key)))
    )
    and v_total >= least(10, (
      select count(distinct q.content_hash) from public.questions q
      where q.status = 'published' and q.topic_id = any (private.plan_topic_ids(v_plan_key))
    ))
  then
    v_config := v_config || jsonb_build_object('planKey', v_plan_key, 'planWeek', v_plan_week);
  end if;

  insert into public.practice_sessions (id, user_id, mode, config, feedback, started_at, question_count)
  values (v_id, v_user, v_mode, v_config, v_feedback, v_started, v_total);

  insert into public.practice_session_questions (session_id, position, question_id, subject_id)
  select v_id, position, question_id, subject_id from pg_temp.app_round;

  -- Each answer is timed from the start plus the time spent up to it, so the pace screens read it correctly.
  insert into public.practice_answers (session_id, question_id, user_id, selected_option, answered_at)
  select v_id, a.question_id, v_user, a.selected,
         least(v_submitted, v_started + make_interval(secs => a.spent / 1000.0))
  from (select question_id, selected, sum(ms) over (order by position) as spent from pg_temp.app_round) a
  where a.selected is not null;

  perform private.finalise_session(v_id, 'submitted', v_submitted);

  -- A timed round's length is what the app measured, not the gap between the two clock readings.
  if private.safe_int(p_round ->> 'timeSpentSec') between 0 and 14400 then
    update public.practice_sessions set duration_sec = private.safe_int(p_round ->> 'timeSpentSec') where id = v_id;
  end if;

  return jsonb_build_object('status', 'saved');
end;
$$;

