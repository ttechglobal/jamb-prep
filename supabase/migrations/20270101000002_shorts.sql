-- Shorts: one tap to a question, in sets of 5. Rules: ../jambprep-design/shorts/SPEC.md.
--
-- A set is an ordinary instant-feedback round marked config.shorts, so XP, streak, progress and ranks need nothing new,
-- and the phone app reads it as a Quick Five. Only adds tables and functions, apart from two functions replaced with a
-- new version at the end (event names, and the admin's parts of the app), so it can be applied before the web goes out.

create table public.shorts_skips (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  skipped_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table public.saved_questions (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table public.question_shares (
  code text primary key,
  question_id uuid not null references public.questions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, question_id)
);

-- Reached only through the functions below.
alter table public.shorts_skips enable row level security;
alter table public.saved_questions enable row level security;
alter table public.question_shares enable row level security;
revoke all on public.shorts_skips, public.saved_questions, public.question_shares from anon, authenticated;

-- Closes a set: what was not answered is dropped, so a half set is scored on what was done. An empty one is removed.
create function private.shorts_finish(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_left int;
begin
  perform 1 from public.practice_sessions where id = p_id and status = 'in_progress' for update;
  if not found then
    return;
  end if;

  delete from public.practice_session_questions sq
  where sq.session_id = p_id
    and not exists (select 1 from public.practice_answers a where a.session_id = sq.session_id and a.question_id = sq.question_id);

  select count(*) into v_left from public.practice_session_questions where session_id = p_id;
  if v_left = 0 then
    delete from public.practice_sessions where id = p_id;
    return;
  end if;

  update public.practice_sessions set question_count = v_left, config = jsonb_set(config, '{count}', to_jsonb(v_left)) where id = p_id;
  -- Counted on the day it was answered, so a set left open overnight does not move the streak.
  perform private.finalise_session(p_id, 'submitted', (select max(answered_at) from public.practice_answers where session_id = p_id));
end;
$$;

-- Whether this student has been shown this question, which is what lets them save or share it.
create function private.was_served(p_user uuid, p_question uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
      select 1 from public.practice_session_questions sq
      join public.practice_sessions s on s.id = sq.session_id
      where s.user_id = p_user and sq.question_id = p_question
    )
    or exists (select 1 from public.shorts_skips k where k.user_id = p_user and k.question_id = p_question);
$$;

-- The next set of 5: one subject, never the one just done, weaker subjects more often. Inside it: this week's plan
-- topics, weak topics, a question missed before, then often-asked ones. Passage questions are left out: too long.
create function public.shorts_next()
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
  where ss.user_id = v_user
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

-- Skip shows the answer. The question leaves the set, so it cannot then be answered for points, and comes back later.
create function public.shorts_skip(p_session_id uuid, p_question_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  q public.questions;
begin
  perform 1 from public.practice_sessions
  where id = p_session_id and user_id = v_user and status = 'in_progress' and config ? 'shorts' for update;
  if not found then
    raise exception 'session_closed' using errcode = 'P0001';
  end if;

  delete from public.practice_session_questions sq
  where sq.session_id = p_session_id and sq.question_id = p_question_id
    and not exists (select 1 from public.practice_answers a where a.session_id = p_session_id and a.question_id = p_question_id);
  if not found then
    raise exception 'question_not_in_session' using errcode = 'P0001';
  end if;

  insert into public.shorts_skips (user_id, question_id) values (v_user, p_question_id)
  on conflict (user_id, question_id) do update set skipped_at = now();

  select * into q from public.questions where id = p_question_id;
  return private.reveal(q);
end;
$$;

create function public.shorts_close(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if exists (select 1 from public.practice_sessions where id = p_session_id and user_id = v_user and config ? 'shorts') then
    perform private.shorts_finish(p_session_id);
  end if;
end;
$$;

create function public.toggle_saved_question(p_question_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  delete from public.saved_questions where user_id = v_user and question_id = p_question_id;
  if found then
    return false;
  end if;
  if not private.was_served(v_user, p_question_id) then
    raise exception 'question_not_in_session' using errcode = 'P0001';
  end if;
  if (select count(*) from public.saved_questions where user_id = v_user) >= 500 then
    raise exception 'saved_full' using errcode = 'P0001';
  end if;
  insert into public.saved_questions (user_id, question_id) values (v_user, p_question_id);
  return true;
end;
$$;

-- The answer is only given for questions the student has answered or skipped.
create function public.saved_question_list()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'question', private.public_question(q),
      'reveal', case when exists (select 1 from public.practice_answers a where a.user_id = s.user_id and a.question_id = q.id)
                      or exists (select 1 from public.shorts_skips k where k.user_id = s.user_id and k.question_id = q.id)
                     then private.reveal(q) end
    ) order by s.saved_at desc), '[]'::jsonb)
  from public.saved_questions s
  join public.questions q on q.id = s.question_id and q.status = 'published'
  where s.user_id = private.require_user();
$$;

-- A link to one question, for sharing. The same student sharing the same question gets the same link.
create function public.share_question(p_question_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_code text;
begin
  select code into v_code from public.question_shares where user_id = v_user and question_id = p_question_id;
  if v_code is not null then
    return v_code;
  end if;
  if not private.was_served(v_user, p_question_id) then
    raise exception 'question_not_in_session' using errcode = 'P0001';
  end if;
  if (select count(*) from public.question_shares where user_id = v_user and created_at > now() - interval '1 day') >= 50 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  v_code := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
  insert into public.question_shares (code, question_id, user_id) values (v_code, p_question_id, v_user);
  return v_code;
end;
$$;

-- What a link opens, with no account: that one question, then its answer once one is picked.
create function public.shared_question(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.public_question(q)
  from public.question_shares s
  join public.questions q on q.id = s.question_id and q.status = 'published'
  where s.code = p_code;
$$;

create function public.shared_answer(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.reveal(q)
  from public.question_shares s
  join public.questions q on q.id = s.question_id and q.status = 'published'
  where s.code = p_code;
$$;

-- The admin's Shorts page. Members only, like the other admin numbers.
create function public.admin_shorts(p_season int default null, p_range text default '7d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  members as materialized (select m.id from w, private.admin_season_members(w.season_from, w.until_at) m),
  ans as materialized (
    select a.user_id, a.answered_at,
      (a.answered_at at time zone 'Africa/Lagos')::date as day,
      case when s.config ? 'shorts' then 'shorts' when s.config ? 'planKey' then 'plan' when s.config ? 'unitIds' then 'topics' else s.mode::text end as feature,
      s.id as session_id
    from public.practice_answers a
    join public.practice_sessions s on s.id = a.session_id, w
    where a.answered_at >= w.since and a.answered_at < w.until_at and a.user_id in (select id from members)
  ),
  -- A visit is a run of Shorts answers with no gap of 30 minutes.
  gaps as (
    select user_id, answered_at,
      sum(case when gap is null or gap > interval '30 minutes' then 1 else 0 end) over (partition by user_id order by answered_at) as visit
    from (
      select user_id, answered_at, answered_at - lag(answered_at) over (partition by user_id order by answered_at) as gap
      from ans where feature = 'shorts'
    ) g
  ),
  visits as (select user_id, visit, count(*) as n from gaps group by user_id, visit),
  students as (
    select user_id, bool_or(feature = 'shorts') as uses_shorts, count(*) as answered, count(distinct day) as days
    from ans group by user_id
  ),
  -- Before and after: the 7 days before the first Shorts answer ever, against the last 7 days.
  launch as (
    select min(s.started_at) as at from public.practice_sessions s where s.config ? 'shorts'
  ),
  periods as (
    select 'before' as name, l.at - interval '7 days' as from_at, l.at as to_at from launch l where l.at is not null
    union all
    select 'now', now() - interval '7 days', now() + interval '1 second'
  ),
  compared as (
    select p.name, count(distinct a.user_id) as students,
      count(*) as answered,
      count(distinct (a.user_id, (a.answered_at at time zone 'Africa/Lagos')::date)) as student_days
    from periods p
    join public.practice_answers a on a.answered_at >= p.from_at and a.answered_at < p.to_at
    where a.user_id in (select id from members)
    group by p.name
  )
  select jsonb_build_object(
    'users', (select count(*) from students where uses_shorts),
    'activeStudents', (select count(*) from students),
    'answered', (select count(*) from ans where feature = 'shorts'),
    'allAnswered', (select count(*) from ans),
    'visits', (select count(*) from visits),
    'perVisit', (select percentile_disc(0.5) within group (order by n) from visits),
    'shortVisits', (select count(*) from visits where n < 5),
    'returned', (select count(*) from (select user_id from ans where feature = 'shorts' group by user_id having count(distinct day) > 1) r),
    'byFeature', (select coalesce(jsonb_agg(jsonb_build_object('feature', feature, 'answered', n) order by n desc), '[]'::jsonb)
                  from (select feature, count(*) as n from ans group by feature) f),
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('shorts', uses_shorts, 'students', n, 'answered', answered, 'days', days) order by uses_shorts desc), '[]'::jsonb)
               from (select uses_shorts, count(*) as n, round(avg(answered), 1) as answered, round(avg(days), 1) as days from students group by uses_shorts) g),
    'compared', (select coalesce(jsonb_object_agg(name, jsonb_build_object('students', students,
                   'answered', round(answered::numeric / nullif(students, 0), 1), 'days', round(student_days::numeric / nullif(students, 0), 1))), '{}'::jsonb)
                 from compared),
    'launchedAt', (select at from launch),
    'shares', (select count(*) from public.question_shares s, w where s.created_at >= w.since and s.created_at < w.until_at),
    'linkOpens', (select count(distinct e.visitor_id) from public.events e, w where e.name = 'share_open' and e.at >= w.since and e.at < w.until_at),
    'linkSignups', (select count(distinct e.visitor_id) from public.events e, w
                    where e.name = 'share_open' and e.at >= w.since and e.at < w.until_at
                      and exists (select 1 from public.events r where r.visitor_id = e.visitor_id and r.name = 'register_submitted' and r.at > e.at)),
    'premiumShown', (select count(distinct e.user_id) from public.events e, w where e.name = 'shorts_premium_shown' and e.at >= w.since and e.at < w.until_at),
    'premiumTapped', (select count(distinct e.user_id) from public.events e, w where e.name = 'shorts_premium_tap' and e.at >= w.since and e.at < w.until_at)
  );
$$;

revoke all on function private.shorts_finish(uuid), private.was_served(uuid, uuid) from public, anon, authenticated;
revoke all on function public.shorts_next(), public.shorts_skip(uuid, uuid), public.shorts_close(uuid),
  public.toggle_saved_question(uuid), public.saved_question_list(), public.share_question(uuid) from public, anon;
grant execute on function public.shorts_next(), public.shorts_skip(uuid, uuid), public.shorts_close(uuid),
  public.toggle_saved_question(uuid), public.saved_question_list(), public.share_question(uuid) to authenticated;
revoke all on function public.shared_question(text), public.shared_answer(text) from public;
grant execute on function public.shared_question(text), public.shared_answer(text) to anon, authenticated;
revoke all on function public.admin_shorts(int, text) from public, anon, authenticated;
grant execute on function public.admin_shorts(int, text) to service_role;

-- New versions of two functions ---------------------------------------------

-- From 20261226000005_mock_signup_funnel.sql, with the Shorts event names.
create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'lesson_stop', 'subscribe_tap', 'section_view', 'install_step', 'reminder_ask', 'invite_shared', 'mock_signup', 'shorts_open', 'shorts_premium_shown', 'shorts_premium_tap', 'shorts_share', 'share_open') then
    return;
  end if;
  if length(coalesce(p_visitor, '')) not between 8 and 64 then
    return;
  end if;
  insert into public.events (visitor_id, user_id, name, props)
  values (
    p_visitor,
    auth.uid(),
    p_name,
    case when p_props is not null and jsonb_typeof(p_props) = 'object' and length(p_props::text) <= 500 then p_props else '{}'::jsonb end
  );
end;
$$;

-- From 20261225000001_admin_windows.sql, counting Shorts as its own part of the app.
create or replace function public.admin_home_window(p_season int default null, p_range text default '7d')
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with w as materialized (select * from private.admin_window(p_season, p_range)),
  -- One row per thing a person did: a round, a lesson opened, a part of the app visited.
  uses as (
    select case when s.config ? 'shorts' then 'shorts' when s.config ? 'planKey' then 'plan' when s.config ? 'unitIds' then 'topics' else s.mode::text end as feature,
           s.user_id::text as who, s.started_at >= w.since as is_now, true as is_round,
           s.status = 'submitted' as finished,
           not exists (select 1 from public.practice_answers a where a.session_id = s.id) as unanswered
    from public.practice_sessions s, w
    where s.started_at >= coalesce(w.prev_at, w.since) and s.started_at < w.until_at
    union all
    select 'lessons', o.who, o.is_now, true,
           exists (select 1 from public.read_completions c where c.user_id = o.user_id and c.lesson_id::text = o.lesson),
           false
    from (
      select distinct coalesce(e.user_id::text, e.visitor_id) as who, e.user_id, e.props ->> 'lesson' as lesson,
             e.at >= w.since as is_now
      from public.events e, w
      where e.name = 'lesson_open' and e.at >= coalesce(w.prev_at, w.since) and e.at < w.until_at
    ) o
    union all
    select case when e.props ->> 'section' like 'game:%' then 'games' else e.props ->> 'section' end,
           coalesce(e.user_id::text, e.visitor_id), e.at >= w.since, false, false, false
    from public.events e, w
    where e.name = 'section_view' and e.at >= coalesce(w.prev_at, w.since) and e.at < w.until_at
      and (e.props ->> 'section' like 'game:%' or e.props ->> 'section' in ('ranks', 'progress'))
    union all
    -- A game keeps only its latest save, so this counts for the running period and never for the one before.
    select 'games', g.user_id::text, true, false, false, false
    from public.game_progress g, w where g.updated_at >= w.since and g.updated_at < w.until_at
    union all
    select 'novel', n.user_id::text, n.completed_at >= w.since, false, false, false
    from public.novel_progress n, w where n.completed_at >= coalesce(w.prev_at, w.since) and n.completed_at < w.until_at
    union all
    select 'quiz', q.user_id::text, q.started_at >= w.since, true, q.submitted_at is not null, false
    from public.quiz_attempts q, w where q.started_at >= coalesce(w.prev_at, w.since) and q.started_at < w.until_at
  ),
  features as (
    select u.feature,
      count(distinct u.who) filter (where u.is_now) as people,
      count(*) filter (where u.is_now and u.is_round) as started,
      count(*) filter (where u.is_now and u.is_round and u.finished) as finished,
      count(*) filter (where u.is_now and u.is_round and u.unanswered) as unanswered
    from uses u group by u.feature
  ),
  members as materialized (
    select m.id from w, private.admin_season_members(w.season_from, w.until_at) m
  ),
  -- Members only: a guest trying five questions is counted in the parts of the app, not as a student.
  active as (
    select distinct a.user_id from public.practice_answers a, w
    where a.answered_at >= w.since and a.answered_at < w.until_at and a.user_id in (select id from members)
  ),
  -- Days for the chart: the range itself, never fewer than 14, grouped by week once it is longer than 45 days.
  span as (
    select greatest(
             (w.season_from at time zone 'Africa/Lagos')::date,
             least((w.since at time zone 'Africa/Lagos')::date, ((w.until_at - interval '2 seconds') at time zone 'Africa/Lagos')::date - 13)
           ) as first_day,
           ((w.until_at - interval '2 seconds') at time zone 'Africa/Lagos')::date as last_day
    from w
  ),
  chart as (
    select first_day, last_day, case when last_day - first_day > 45 then 'week' else 'day' end as unit from span
  ),
  answered as (
    select date_trunc(c.unit, a.answered_at at time zone 'Africa/Lagos')::date as day, count(distinct a.user_id) as people
    from public.practice_answers a, chart c
    where a.answered_at >= c.first_day::timestamp at time zone 'Africa/Lagos' and a.user_id in (select id from members)
    group by 1
  ),
  steps as (
    select e.user_id as id,
      bool_or(e.name = 'install_step' and e.props ->> 'step' = 'offered') as offered,
      bool_or(e.name = 'install_step' and e.props ->> 'step' = 'tapped') as tapped,
      bool_or(e.name = 'install_step' and e.props ->> 'step' in ('installed', 'opened')) as installed,
      bool_or(e.name = 'reminder_ask') as asked
    from public.events e
    where e.name in ('install_step', 'reminder_ask') and e.user_id in (select id from members)
    group by e.user_id
  ),
  since_steps as (select min(at) as at from public.events where name in ('install_step', 'reminder_ask')),
  -- Whether each member who joined since counting began has practised on a later day than the one they joined.
  joined_back as (
    select p.id, exists (
             select 1 from public.practice_answers a
             where a.user_id = p.id and (a.answered_at at time zone 'Africa/Lagos')::date > (p.onboarded_at at time zone 'Africa/Lagos')::date) as back
    from public.profiles p, since_steps s
    where p.id in (select id from members) and p.onboarded_at >= s.at and p.onboarded_at < now() - interval '2 days'
  )
  select jsonb_build_object(
    'season', (select season from w),
    'funnel', (
      select jsonb_agg(jsonb_build_object('step', s.label, 'visitors', (
               select count(distinct e.visitor_id) from public.events e, w where e.name = s.name and e.at >= w.since and e.at < w.until_at)) order by s.ord)
      from (values
        (1, 'landing_view', 'Saw the landing page'),
        (2, 'start_click', 'Tapped Start practising'),
        (3, 'register_view', 'Opened Create account'),
        (4, 'register_submitted', 'Submitted sign-up'),
        (5, 'onboarding_done', 'Finished setup')
      ) s(ord, name, label)
    ),
    'members', (select count(*) from members),
    'joined', (select count(*) from public.profiles p, w
               where p.id in (select id from members) and p.onboarded_at >= w.since and p.onboarded_at < w.until_at),
    'joined_before', (select case when w.prev_at is not null then
        (select count(*) from public.profiles p
          where p.id in (select id from members) and p.onboarded_at >= w.prev_at and p.onboarded_at < w.since) end from w),
    'active', (select count(*) from active),
    'active_before', (select case when w.prev_at is not null then
        (select count(distinct a.user_id) from public.practice_answers a
          where a.user_id in (select id from members) and a.answered_at >= w.prev_at and a.answered_at < w.since) end from w),
    -- Practised in this range and had practised on an earlier day too.
    'returning', (
      select count(*) from active x
      where (select count(distinct (a.answered_at at time zone 'Africa/Lagos')::date) from public.practice_answers a, w
             where a.user_id = x.user_id and a.answered_at < w.until_at) >= 2
    ),
    'payers', (select count(distinct y.user_id) from public.payments y, w where y.paid_at >= w.since and y.paid_at < w.until_at),
    'revenue_kobo', (select coalesce(sum(y.amount_kobo), 0) from public.payments y, w where y.paid_at >= w.since and y.paid_at < w.until_at),
    'features', coalesce((select jsonb_agg(to_jsonb(f) order by f.people desc, f.feature) from features f where f.people > 0), '[]'::jsonb),
    'people', (
      select jsonb_agg(jsonb_build_object('day', g.day::date, 'people', coalesce(x.people, 0)) order by g.day)
      from chart c
      cross join lateral generate_series(date_trunc(c.unit, c.first_day::timestamp), c.last_day::timestamp, ('1 ' || c.unit)::interval) g(day)
      left join answered x on x.day = g.day::date
    ),
    'unit', (select unit from chart),
    'install', (
      select jsonb_build_object(
        'since', (select at from since_steps),
        'offered', count(*) filter (where offered),
        'tapped', count(*) filter (where tapped),
        'installed', count(*) filter (where installed),
        'asked', count(*) filter (where asked),
        'turned_on', count(*) filter (where asked and exists (select 1 from public.push_subscriptions p where p.user_id = steps.id)),
        'compare', (
          select jsonb_build_object(
            'installed', count(*) filter (where coalesce(s.installed, false)),
            'installed_back', count(*) filter (where coalesce(s.installed, false) and j.back),
            'other', count(*) filter (where not coalesce(s.installed, false)),
            'other_back', count(*) filter (where not coalesce(s.installed, false) and j.back))
          from joined_back j left join steps s on s.id = j.id
        )
      )
      from steps
    ),
    'today', private.admin_today()
  )
$$;
