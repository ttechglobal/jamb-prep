-- Shorts: swiping asks for a particular subject. With none asked for, it chooses as before, so the pages already live
-- keep working.

drop function public.shorts_next();

create function public.shorts_next(p_subject text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_premium boolean;
  v_subject text;
  v_last_subject text;
  v_ids uuid[];
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_week int;
  v_plan public.study_plans;
  v_plan_topics uuid[] := '{}';
  v_cutoff timestamptz;
  v_picked uuid[];
  v_why text[];
  v_session uuid := gen_random_uuid();
  v_repeating boolean := false;
begin
  if (
    select count(*) from public.practice_sessions
    where user_id = v_user and started_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  -- A set left open (the app was closed) still counts what was answered.
  perform private.shorts_finish(s.id)
  from public.practice_sessions s
  where s.user_id = v_user and s.status = 'in_progress' and s.config ? 'shorts';

  v_premium := exists (select 1 from public.profiles where id = v_user and premium_until > now());

  select s.config -> 'subjectIds' ->> 0 into v_last_subject
  from public.practice_sessions s
  where s.user_id = v_user and s.config ? 'shorts'
  order by s.started_at desc limit 1;

  select ss.subject_id into v_subject
  from public.student_subjects ss
  left join public.player_progress p on p.user_id = ss.user_id
  where ss.user_id = v_user and (p_subject is null or ss.subject_id = p_subject)
  order by
    coalesce(ss.subject_id = v_last_subject, false),
    -ln(1 - random()) / (1.2 - coalesce(
      (p.subjects -> ss.subject_id ->> 'correct')::numeric / nullif((p.subjects -> ss.subject_id ->> 'answered')::numeric, 0),
      0.5))
  limit 1;
  if v_subject is null then
    raise exception 'onboarding_required' using errcode = 'P0001';
  end if;

  if not v_premium then
    v_ids := private.free_ids(v_subject);
  end if;

  select * into v_plan from public.study_plans where user_id = v_user and season = private.plan_season();
  if v_plan.user_id is not null then
    v_week := private.plan_week_of(v_today);
    if v_premium or v_week in (v_plan.first_week, v_plan.first_week + 1) then
      select coalesce(array_agg(distinct t.id), '{}') into v_plan_topics
      from jsonb_array_elements(v_plan.items) i
      cross join lateral unnest(private.plan_topic_ids(i ->> 'key')) as t(id)
      where (i ->> 'week')::int = v_week and i ->> 'subjectId' = v_subject;
    end if;
  end if;

  -- A missed question waits until two other sets have gone by.
  select coalesce(min(x.started_at), 'infinity') into v_cutoff
  from (
    select s.started_at from public.practice_sessions s
    where s.user_id = v_user and s.config ? 'shorts'
    order by s.started_at desc limit 2
  ) x;

  with history as (
    select e.content_hash, max(e.at) as last_at, (array_agg(e.wrong order by e.at desc))[1] as wrong
    from (
      select q.content_hash, a.answered_at as at, a.selected_option is distinct from so.correct_option as wrong
      from public.practice_answers a
      join public.questions q on q.id = a.question_id
      join public.question_solutions so on so.question_id = q.id
      where a.user_id = v_user and q.subject_id = v_subject
      union all
      select q.content_hash, k.skipped_at, true
      from public.shorts_skips k
      join public.questions q on q.id = k.question_id
      where k.user_id = v_user and q.subject_id = v_subject
    ) e
    group by e.content_hash
  ),
  pool as (
    select distinct on (q.content_hash) q.id, q.content_hash, q.topic_id
    from public.questions q
    join public.question_solutions so on so.question_id = q.id
    where q.subject_id = v_subject and q.status = 'published' and q.context_id is null
      and (v_ids is null or q.id = any (v_ids))
    order by q.content_hash, random()
  ),
  sizes as (
    select topic_id, count(*) as n, percent_rank() over (order by count(*)) as rank
    from pool where topic_id is not null group by topic_id
  ),
  weak as (
    select q.topic_id
    from public.practice_answers a
    join public.questions q on q.id = a.question_id
    join public.question_solutions so on so.question_id = q.id
    where a.user_id = v_user and q.subject_id = v_subject and q.topic_id is not null
      and a.answered_at > now() - interval '30 days'
    group by q.topic_id
    having count(*) >= 3 and avg((a.selected_option = so.correct_option)::int) < 0.6
  ),
  cand as (
    select p.id, h.last_at,
      coalesce(h.last_at > now() - interval '14 days', false) as seen,
      -ln(1 - random()) / sqrt(coalesce(z.n, 1)) as draw,
      coalesce(z.rank >= 0.67, false) as frequent,
      case
        when coalesce(h.wrong and h.last_at < v_cutoff, false) then 'missed'
        when coalesce(p.topic_id = any (v_plan_topics), false) then 'plan'
        when p.topic_id in (select topic_id from weak) then 'weak'
        else 'fill'
      end as bucket
    from pool p
    left join history h on h.content_hash = p.content_hash
    left join sizes z on z.topic_id = p.topic_id
  ),
  numbered as (
    select c.*, row_number() over (
      partition by c.bucket
      order by case when c.bucket = 'missed' then extract(epoch from c.last_at) end, c.seen, c.draw
    ) as turn
    from cand c
  ),
  picked as (
    select id,
      case when bucket = 'fill' then case when frequent then 'often' else '' end else bucket end as why
    from numbered
    order by
      case
        when bucket = 'plan' and turn <= 2 then 1
        when bucket = 'weak' and turn <= case when cardinality(v_plan_topics) > 0 then 1 else 2 end then 2
        when bucket = 'missed' and turn <= 1 then 3
        when bucket = 'fill' then 4
        else 5
      end,
      seen, draw
    limit 5
  )
  select array_agg(x.id), array_agg(x.why) into v_picked, v_why
  from (select * from picked order by random()) x;

  if v_picked is null then
    raise exception 'no_questions' using errcode = 'P0001';
  end if;

  -- A free student who has met every question of this subject that Shorts can show is now seeing repeats.
  if not v_premium then
    v_repeating := not exists (
      select 1 from public.questions q
      where q.id = any (v_ids) and q.status = 'published' and q.context_id is null
        and not exists (
          select 1 from public.practice_answers a
          join public.questions q2 on q2.id = a.question_id
          where a.user_id = v_user and q2.content_hash = q.content_hash
        )
    );
  end if;

  insert into public.practice_sessions (id, user_id, mode, config, feedback, question_count)
  values (
    v_session, v_user, 'quick_five',
    jsonb_build_object('mode', 'quick_five', 'subjectIds', jsonb_build_array(v_subject), 'count', cardinality(v_picked),
      'feedback', 'instant', 'shorts', true),
    'instant', cardinality(v_picked)
  );
  insert into public.practice_session_questions (session_id, position, question_id, subject_id)
  select v_session, x.i, x.id, v_subject from unnest(v_picked) with ordinality as x(id, i);

  return jsonb_build_object(
    'sessionId', v_session,
    'subjectId', v_subject,
    'repeating', v_repeating,
    'questions', (
      select jsonb_agg(
        jsonb_build_object('question', private.public_question(q), 'why', nullif(x.why, ''),
          'saved', exists (select 1 from public.saved_questions s where s.user_id = v_user and s.question_id = q.id))
        order by x.i)
      from unnest(v_picked, v_why) with ordinality as x(id, why, i)
      join public.questions q on q.id = x.id
    ),
    'today', (
      select jsonb_build_object(
        'answered', count(*) filter (where (a.answered_at at time zone 'Africa/Lagos')::date = v_today),
        'right', count(*) filter (where (a.answered_at at time zone 'Africa/Lagos')::date = v_today and a.selected_option = so.correct_option),
        'yesterday', count(*) filter (where (a.answered_at at time zone 'Africa/Lagos')::date = v_today - 1))
      from public.practice_answers a
      join public.question_solutions so on so.question_id = a.question_id
      where a.user_id = v_user and a.answered_at >= now() - interval '2 days'
    )
  );
end;
$$;

revoke all on function public.shorts_next(text) from public, anon;
grant execute on function public.shorts_next(text) to authenticated;
