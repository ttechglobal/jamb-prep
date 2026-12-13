-- Rounds played in the mobile and desktop app, recorded on the student's account. The app works offline: it keeps
-- each finished round and uploads it when there is internet. The server marks it with its own answers, so XP,
-- streak, stars, the leaderboard, Progress and invite points count it exactly like a round on the web.

-- The same scoring as before (20261205000001), with one new argument: when the round was finished.
drop function private.finalise_session(uuid, public.session_status);

create function private.finalise_session(p_id uuid, p_status public.session_status, p_at timestamptz default null)
returns void
language plpgsql
set search_path = ''
as $$
declare
  s public.practice_sessions;
  p public.player_progress;
  r record;
  v_mock boolean;
  v_max int;
  v_total int;
  v_answered int;
  v_correct int;
  v_accuracy int;
  v_per jsonb;
  v_utme int;
  v_xp int;
  v_stars int;
  -- When the round was finished. Only a round uploaded from the app passes this; it may have been played days ago.
  v_at timestamptz := coalesce(p_at, now());
  v_today date := (coalesce(p_at, now()) at time zone 'Africa/Lagos')::date;
  v_older boolean;
  v_streak int;
  v_before int;
  v_after int;
  v_subjects jsonb;
  v_row jsonb;
begin
  select * into s from public.practice_sessions where id = p_id for update;
  if not found or s.status <> 'in_progress' then
    return;
  end if;

  update public.practice_answers a
  set is_correct = (a.selected_option = q.correct_option)
  from public.question_solutions q
  where a.session_id = p_id and q.question_id = a.question_id;

  select count(*), count(a.question_id), count(*) filter (where a.is_correct)
  into v_total, v_answered, v_correct
  from public.practice_session_questions sq
  left join public.practice_answers a
    on a.session_id = sq.session_id and a.question_id = sq.question_id
  where sq.session_id = p_id;

  v_accuracy := case when v_total = 0 then 0 else round(v_correct * 100.0 / v_total) end;
  v_mock := s.mode = 'mock';
  v_max := coalesce((s.config ->> 'maxPerSubject')::int, 100);

  select
    coalesce(jsonb_agg(
      jsonb_build_object('subjectId', x.subject_id, 'total', x.total, 'correct', x.correct, 'answered', x.answered)
      || case when v_mock then jsonb_build_object('scaledScore', x.scaled) else '{}'::jsonb end
      order by x.first_position
    ), '[]'::jsonb),
    case when v_mock then coalesce(sum(x.scaled), 0)::int end
  into v_per, v_utme
  from (
    select
      sq.subject_id,
      min(sq.position) as first_position,
      count(*)::int as total,
      count(a.question_id)::int as answered,
      (count(*) filter (where a.is_correct))::int as correct,
      round((count(*) filter (where a.is_correct)) * v_max::numeric / count(*))::int as scaled
    from public.practice_session_questions sq
    left join public.practice_answers a
      on a.session_id = sq.session_id and a.question_id = sq.question_id
    where sq.session_id = p_id
    group by sq.subject_id
  ) x;

  v_stars := case
    when v_accuracy >= 90 then 3
    when v_accuracy >= 70 then 2
    when v_accuracy >= 40 then 1
    else 0
  end;

  v_xp := case
    when v_answered = 0 then 0
    when v_mock then round(v_correct / 4.0)::int + 5 + case when v_stars = 3 then 5 else 0 end
    else v_correct * 2 + 2 + case when v_stars = 3 then 2 else 0 end
  end;

  insert into public.player_progress (user_id) values (s.user_id) on conflict do nothing;
  select * into p from public.player_progress where user_id = s.user_id for update;

  -- A round from before the last practised day (uploaded late) counts, but must not move the streak back.
  v_older := coalesce(p.last_practice_day > v_today, false);

  v_streak := case
    when v_older then p.current_streak
    when p.last_practice_day is not null and v_today - p.last_practice_day <= 1 then p.current_streak
    else 0
  end;
  if not v_older and v_answered > 0 and p.last_practice_day is distinct from v_today then
    v_streak := v_streak + 1;
  end if;

  v_subjects := p.subjects;
  for r in select value from jsonb_array_elements(v_per) loop
    v_row := v_subjects -> (r.value ->> 'subjectId');
    v_subjects := v_subjects || jsonb_build_object(
      r.value ->> 'subjectId',
      jsonb_build_object(
        'answered', coalesce((v_row ->> 'answered')::int, 0) + (r.value ->> 'answered')::int,
        'correct', coalesce((v_row ->> 'correct')::int, 0) + (r.value ->> 'correct')::int
      )
    );
  end loop;

  v_before := private.level_for(p.xp);
  v_after := private.level_for(p.xp + v_xp);

  update public.player_progress
  set xp = p.xp + v_xp,
      current_streak = v_streak,
      best_streak = greatest(p.best_streak, v_streak),
      last_practice_day = case when v_answered > 0 and not v_older then v_today else p.last_practice_day end,
      day_questions = case
        when v_answered = 0 or v_older then p.day_questions
        when p.last_practice_day = v_today then p.day_questions + v_answered
        else v_answered
      end,
      sessions_completed = p.sessions_completed + 1,
      questions_answered = p.questions_answered + v_answered,
      subjects = v_subjects
  where user_id = s.user_id;

  update public.practice_sessions
  set status = p_status,
      submitted_at = v_at,
      answered_count = v_answered,
      correct_count = v_correct,
      accuracy = v_accuracy,
      duration_sec = greatest(0, round(extract(epoch from least(v_at, s.deadline_at) - s.started_at)))::int,
      utme_score = v_utme,
      per_subject = v_per,
      reward = jsonb_build_object(
        'sessionId', s.id,
        'xpGained', v_xp,
        'stars', v_stars,
        'levelBefore', v_before,
        'levelAfter', v_after,
        'streak', v_streak
      )
  where id = p_id;
end;
$$;

revoke all on function private.finalise_session(uuid, public.session_status, timestamptz) from public, anon, authenticated;

-- One finished round. Safe to send again: the app's own id for the round is the session id.
-- p_round: { id, mode, feedback, startedAt, submittedAt, durationSec, topicId,
--            questions: [{ id, selected: "A".."D" or null, ms }] } in the order they were shown.
-- Returns { status: 'saved' | 'duplicate' | 'skipped', reason }. 'skipped' means it can never be saved, so the
-- app stops trying.
create function public.app_upload_round(p_round jsonb)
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

revoke all on function public.app_upload_round(jsonb) from public, anon;
grant execute on function public.app_upload_round(jsonb) to authenticated;
