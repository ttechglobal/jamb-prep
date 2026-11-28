-- Path stars, rebuilt around three rounds.
--
-- Before: three separate rules (6 of 10 once, 70% on another day, 80% a week later). Hard to explain and hard to see.
-- Now: a topic is scored over the student's last three rounds on it.
--   * A round on a topic is any finished session with 5 or more answers on that topic's questions, in any mode.
--   * Percent = correct / answered across the last three such rounds. It moves as the student practises.
--   * Stars are awarded once three rounds exist:  50% = 1 star,  70% = 2 stars,  90% = 3 stars.
--   * Stars already earned are kept. A new round can raise them, never lower them.
--   * Two stars is what counts as done: the suggested next topic moves on.
--   * "Come back to this" (revisit) is a live flag on a started topic when its recent answers have slipped under 60%,
--     or when a 2-star topic has gone 14 days (a 3-star topic 28 days) without a round.

-- The last three rounds on a topic: how many exist, and the answers in them. `p_session` is a session that is
-- finishing right now. It is not marked finished yet while the star trigger runs, so it is counted explicitly.
create or replace function private.unit_rounds(p_user uuid, p_unit uuid, p_session uuid default null)
returns table (rounds int, answered int, correct int, last_at timestamptz)
language sql
stable
set search_path = ''
as $$
  with per_round as (
    select a.session_id,
           count(*)::int as n,
           (count(*) filter (where a.is_correct))::int as c,
           max(a.answered_at) as at
    from public.practice_answers a
    join public.practice_sessions s on s.id = a.session_id
    join public.questions q on q.id = a.question_id
    join public.path_unit_topics put on put.topic_id = q.topic_id and put.unit_id = p_unit
    where a.user_id = p_user
      and a.is_correct is not null
      and (s.status in ('submitted', 'expired') or s.id = p_session)
    group by a.session_id
    having count(*) >= 5
    order by max(a.answered_at) desc
    limit 3
  )
  select count(*)::int, coalesce(sum(n), 0)::int, coalesce(sum(c), 0)::int, max(at) from per_round;
$$;

-- Percent to stars. No percent, or fewer than three rounds, earns nothing yet.
create or replace function private.stars_for_percent(p_rounds int, p_percent int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case
    when p_rounds < 3 or p_percent is null then 0
    when p_percent >= 90 then 3
    when p_percent >= 70 then 2
    when p_percent >= 50 then 1
    else 0
  end;
$$;

-- Awarding stars, run as a session finishes (see the trigger in the path migration).
create or replace function private.update_path_stars(s public.practice_sessions)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  r record;
  m record;
  v_row public.path_stars;
  v_before int;
  v_percent int;
  v_new int;
  v_checkpoint boolean := coalesce((s.config ->> 'checkpoint')::boolean, false);
  v_unit_round boolean := (s.config ? 'unitIds') and not coalesce((s.config ->> 'checkpoint')::boolean, false);
  v_units jsonb := '[]'::jsonb;
  v_single uuid;
  v_single_before int;
  v_single_after int;
  v_single_rounds int;
  v_single_percent int;
begin
  for r in
    select distinct put.unit_id
    from public.practice_session_questions sq
    join public.questions q on q.id = sq.question_id
    join public.path_unit_topics put on put.topic_id = q.topic_id
    where sq.session_id = s.id
  loop
    insert into public.path_stars (user_id, unit_id) values (s.user_id, r.unit_id) on conflict do nothing;
    select * into v_row from public.path_stars where user_id = s.user_id and unit_id = r.unit_id for update;
    v_before := v_row.stars;

    select * into m from private.unit_rounds(s.user_id, r.unit_id, s.id);
    v_percent := case when m.answered > 0 then round(100.0 * m.correct / m.answered)::int end;
    v_new := private.stars_for_percent(m.rounds, v_percent);

    -- Kept once earned: a new round can raise the stars, never lower them.
    if v_new > v_row.stars then
      v_row.stars := v_new;
      if v_row.stars >= 1 and v_row.star1_at is null then v_row.star1_at := now(); end if;
      if v_row.stars >= 2 and v_row.star2_at is null then v_row.star2_at := now(); end if;
      if v_row.stars >= 3 and v_row.star3_at is null then v_row.star3_at := now(); end if;
      update public.path_stars
      set stars = v_row.stars, star1_at = v_row.star1_at, star2_at = v_row.star2_at,
          star3_at = v_row.star3_at, updated_at = now()
      where user_id = s.user_id and unit_id = r.unit_id;
    end if;

    v_units := v_units || jsonb_build_object(
      'unitId', r.unit_id, 'starsBefore', v_before, 'starsAfter', v_row.stars,
      'rounds', m.rounds, 'percent', v_percent
    );
    if v_unit_round and s.config -> 'unitIds' = jsonb_build_array(r.unit_id::text) then
      v_single := r.unit_id;
      v_single_before := v_before;
      v_single_after := v_row.stars;
      v_single_rounds := m.rounds;
      v_single_percent := v_percent;
    end if;
  end loop;

  if jsonb_array_length(v_units) = 0 then
    return null;
  end if;

  return jsonb_build_object(
    'unitId', v_single,
    'starsBefore', v_single_before,
    'starsAfter', v_single_after,
    'rounds', v_single_rounds,
    'percent', v_single_percent,
    'checkpoint', v_checkpoint,
    'units', v_units
  );
end;
$$;

-- Reading the path: the same units as before, plus rounds, percent and the new come-back rule.
create or replace function private.path_subject(p_user uuid, p_subject text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with units as (
    select
      pu.id, pu.slug, pu.name, pu.sort_order, pu.theme, pu.theme_order,
      (
        select count(distinct q.content_hash)
        from public.path_unit_topics put
        join public.questions q on q.topic_id = put.topic_id and q.status = 'published'
        where put.unit_id = pu.id
      )::int as question_count
    from public.path_units pu
    where pu.subject_id = p_subject and pu.active
  ),
  live as (
    select * from units where question_count >= 5
  ),
  ranked as (
    select
      l.*,
      row_number() over (order by l.question_count desc, l.sort_order) as asked_rank,
      row_number() over (order by coalesce(l.theme_order, 999), l.sort_order) as syllabus_rank
    from live l
  ),
  ev as (
    select
      r.id as unit_id,
      count(a.question_id)::int as answers,
      count(distinct (a.answered_at at time zone 'Africa/Lagos')::date)::int as days,
      (count(*) filter (where a.answered_at > now() - interval '14 days'))::int as n14,
      (count(*) filter (where a.answered_at > now() - interval '14 days' and a.is_correct))::int as c14
    from ranked r
    left join public.path_unit_topics put on put.unit_id = r.id
    left join public.questions q on q.topic_id = put.topic_id
    left join public.practice_answers a on a.question_id = q.id and a.user_id = p_user and a.is_correct is not null
    group by r.id
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'slug', r.slug,
      'name', r.name,
      'theme', r.theme,
      'themeOrder', r.theme_order,
      'questionCount', r.question_count,
      'askedRank', r.asked_rank,
      'syllabusRank', r.syllabus_rank,
      'stars', coalesce(ps.stars, 0),
      'answers', ev.answers,
      'days', ev.days,
      'rounds', m.rounds,
      'percent', case when m.answered > 0 then round(100.0 * m.correct / m.answered)::int end,
      'lastAt', m.last_at,
      'revisit', coalesce(ps.stars, 0) >= 1 and (
        (ev.n14 >= 8 and ev.c14 * 10 < ev.n14 * 6)
        or (coalesce(ps.stars, 0) >= 2
            and m.last_at is not null
            and m.last_at < now() - case when ps.stars >= 3 then interval '28 days' else interval '14 days' end)
      )
    )
    order by r.asked_rank
  ), '[]'::jsonb)
  from ranked r
  join ev on ev.unit_id = r.id
  left join public.path_stars ps on ps.unit_id = r.id and ps.user_id = p_user
  cross join lateral private.unit_rounds(p_user, r.id) m;
$$;

-- Home: the suggested next topic is the first one under two stars, in the student's order. Two stars counts as done.
-- Only when every topic has two stars does the suggestion go on to topics still short of three.
create or replace function public.get_path_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_mode text;
  v_order text := 'asked';
  v_out jsonb := '[]'::jsonb;
  v_units jsonb;
  r record;
begin
  select pp.mode, pp.order_by into v_mode, v_order from public.path_prefs pp where pp.user_id = v_user;
  v_order := coalesce(v_order, 'asked');

  for r in select distinct pu.subject_id from public.path_units pu where pu.active order by 1 loop
    v_units := private.path_subject(v_user, r.subject_id);
    if jsonb_array_length(v_units) = 0 then
      continue;
    end if;
    v_out := v_out || (
      select jsonb_build_object(
        'subjectId', r.subject_id,
        'unitCount', count(*),
        'started', count(*) filter (where (e ->> 'answers')::int > 0),
        'stars', coalesce(sum((e ->> 'stars')::int), 0),
        'maxStars', count(*) * 3,
        'next', (
          select jsonb_build_object('id', x ->> 'id', 'name', x ->> 'name',
            'index', case when v_order = 'syllabus' then (x ->> 'syllabusRank')::int else (x ->> 'askedRank')::int end)
          from jsonb_array_elements(v_units) x
          where (x ->> 'stars')::int < case
            when exists (select 1 from jsonb_array_elements(v_units) y where (y ->> 'stars')::int < 2) then 2
            else 3
          end
          order by case when v_order = 'syllabus' then (x ->> 'syllabusRank')::int else (x ->> 'askedRank')::int end
          limit 1
        ),
        'trail', (
          select jsonb_agg(
            jsonb_build_object('stars', (x ->> 'stars')::int, 'revisit', (x ->> 'revisit')::boolean)
            order by case when v_order = 'syllabus' then (x ->> 'syllabusRank')::int else (x ->> 'askedRank')::int end
          )
          from jsonb_array_elements(v_units) x
        )
      )
      from jsonb_array_elements(v_units) e
    );
  end loop;

  return jsonb_build_object('mode', v_mode, 'order', v_order, 'subjects', v_out);
end;
$$;
