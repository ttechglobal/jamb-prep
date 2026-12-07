-- The study plan: two topics a week up to the UTME, with stars, the free weeks, the free question set in every round,
-- the same star table on the path, and community quizzes that belong to a plan week.
-- Rules: ../jambprep-design/study-plan/SPEC.md. Goes live together with the app screens that use it.

-- Tables --------------------------------------------------------------------

create table public.plan_weeks (
  season text not null,
  week int not null check (week between 1 and 14),
  from_date date not null,
  mock text,
  english text,
  primary key (season, week)
);

-- One subject's topics in teaching order, from the community plan. `slot` is the subject's usual place in the weekly
-- pattern: A and B come round nine times, C eight.
create table public.plan_topics (
  season text not null,
  subject_id text not null references public.subjects (id),
  seq int not null,
  slot text not null check (slot in ('A', 'B', 'C')),
  label text not null,
  topic_names text[] not null,
  primary key (season, subject_id, seq)
);

create table public.study_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  season text not null,
  built_at timestamptz not null default now(),
  -- The week it was first built in. This one and the next are free. A rebuild never moves it.
  first_week int not null,
  subject_ids text[] not null,
  -- [{"week": 1, "subjectId": "physics", "key": "physics:1"}]
  items jsonb not null
);

-- Kept by topic, so a subject that leaves the plan and comes back keeps its stars.
create table public.plan_stars (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  stars int not null default 0 check (stars between 0 and 3),
  best_percent int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- The 25 questions a free account practises a plan topic with.
create table private.plan_questions (
  key text not null,
  question_id uuid not null references public.questions (id) on delete cascade,
  primary key (key, question_id)
);

alter table public.plan_weeks enable row level security;
alter table public.plan_topics enable row level security;
alter table public.study_plans enable row level security;
alter table public.plan_stars enable row level security;
revoke all on public.plan_weeks, public.plan_topics, public.study_plans, public.plan_stars from anon, authenticated;
revoke all on private.plan_questions from public, anon, authenticated;

-- The 2026-27 season, from the community plan (lib/community/plan-2026-27.json).
insert into public.plan_weeks (season, week, from_date, mock, english) values
  ('2026-27', 1, '2026-12-07', null, 'Concord'),
  ('2026-27', 2, '2026-12-14', null, 'Concord'),
  ('2026-27', 3, '2026-12-21', null, 'Meaning Match'),
  ('2026-27', 4, '2026-12-28', null, 'Opposite Hunt'),
  ('2026-27', 5, '2027-01-04', 'Community Mock 1', 'Sound Detective'),
  ('2026-27', 6, '2027-01-11', null, 'Stress Master'),
  ('2026-27', 7, '2027-01-18', null, 'Grammar Quest'),
  ('2026-27', 8, '2027-01-25', null, 'Idiom Decoder'),
  ('2026-27', 9, '2027-02-01', 'Community Mock 2', 'Context Clues'),
  ('2026-27', 10, '2027-02-08', null, 'Concord again'),
  ('2026-27', 11, '2027-02-15', 'Community Mock 3', 'Grammar Quest again'),
  ('2026-27', 12, '2027-02-22', null, 'Sound Detective and its sounds again'),
  ('2026-27', 13, '2027-03-01', null, 'Your weakest English game again'),
  ('2026-27', 14, '2027-03-08', 'Final Community Mock', null);

insert into public.plan_topics (season, subject_id, seq, slot, label, topic_names) values
  ('2026-27', 'accounting', 1, 'A', 'Nature of book keeping and accounting', array['Nature and Significance of Book Keeping and Accounting']),
  ('2026-27', 'accounting', 2, 'A', 'Principles of double entry', array['Principles of Double Entry']),
  ('2026-27', 'accounting', 3, 'A', 'Cash book and bank reconciliation', array['Cash Book', 'Bank Transactions and Reconciliation Statements']),
  ('2026-27', 'accounting', 4, 'A', 'Control accounts and stock valuation', array['Control Accounts', 'Stock Valuation']),
  ('2026-27', 'accounting', 5, 'A', 'Final accounts of a sole trader', array['Final Accounts of a Sole Trader/Proprietor']),
  ('2026-27', 'accounting', 6, 'A', 'Manufacturing accounts', array['Manufacturing Accounts']),
  ('2026-27', 'accounting', 7, 'A', 'Not-for-profit organisations', array['Accounts of Not-For-Profit-Making Organizations']),
  ('2026-27', 'accounting', 8, 'A', 'Partnership accounts', array['Partnership Accounts']),
  ('2026-27', 'accounting', 9, 'A', 'Company accounts', array['Introduction to Company Accounts']),
  ('2026-27', 'biology', 1, 'C', 'Cells, living organisms and classification', array['Living Organisms: Characteristics, Cell Structure and Levels of Organization', 'Evolution and Classification Among the Kingdoms']),
  ('2026-27', 'biology', 2, 'C', 'Nutrition', array['Nutrition']),
  ('2026-27', 'biology', 3, 'C', 'Transport, respiration and excretion', array['Transport', 'Respiration', 'Excretion']),
  ('2026-27', 'biology', 4, 'C', 'Support, movement and co-ordination', array['Support and Movement', 'Co-ordination and Control']),
  ('2026-27', 'biology', 5, 'C', 'Reproduction', array['Reproduction']),
  ('2026-27', 'biology', 6, 'C', 'Heredity and variation', array['Heredity', 'Variation in Population']),
  ('2026-27', 'biology', 7, 'C', 'Adaptation and evolution', array['Structural, Functional and Behavioural Adaptations of Organisms', 'Evolution']),
  ('2026-27', 'biology', 8, 'C', 'Ecology and habitats', array['Symbiotic Interactions, Energy Flow and Nutrient Cycling', 'Natural Habitats and Local Nigerian Biomes']),
  ('2026-27', 'chemistry', 1, 'B', 'Atomic structure and bonding', array['Atomic Structure and Bonding']),
  ('2026-27', 'chemistry', 2, 'B', 'Chemical combination', array['Chemical Combination']),
  ('2026-27', 'chemistry', 3, 'B', 'Gas laws and kinetic theory', array['Kinetic Theory of Matter and Gas Laws']),
  ('2026-27', 'chemistry', 4, 'B', 'Acids, bases and salts', array['Acids, Bases and Salts']),
  ('2026-27', 'chemistry', 5, 'B', 'Redox and electrolysis', array['Oxidation and Reduction (Redox)', 'Electrolysis']),
  ('2026-27', 'chemistry', 6, 'B', 'Non-metals and their compounds', array['Non-metals and their Compounds']),
  ('2026-27', 'chemistry', 7, 'B', 'Organic chemistry 1', array['Organic Compounds']),
  ('2026-27', 'chemistry', 8, 'B', 'Organic chemistry 2', array['Organic Compounds']),
  ('2026-27', 'chemistry', 9, 'B', 'Metals and their compounds', array['Metals and their Compounds']),
  ('2026-27', 'commerce', 1, 'C', 'Production', array['Production']),
  ('2026-27', 'commerce', 2, 'C', 'Trade, purchase and sale of goods', array['Trade', 'Purchase and sale of goods']),
  ('2026-27', 'commerce', 3, 'C', 'Aids to trade', array['Aids to trade']),
  ('2026-27', 'commerce', 4, 'C', 'Business units', array['Business units']),
  ('2026-27', 'commerce', 5, 'C', 'Financing business and the stock exchange', array['Financing business', 'Stock exchange']),
  ('2026-27', 'commerce', 6, 'C', 'Elements of marketing', array['Elements of marketing']),
  ('2026-27', 'commerce', 7, 'C', 'Business management', array['Elements of business management']),
  ('2026-27', 'commerce', 8, 'C', 'Legal aspects and business environment', array['Legal aspects of business', 'Business environment and social responsibility']),
  ('2026-27', 'crk', 1, 'C', 'Sovereignty of God and the Covenant', array['The Sovereignty of God', 'The Covenant']),
  ('2026-27', 'crk', 2, 'C', 'Leadership and David', array['Leadership Qualities', 'A Man After God''s Own Heart (David)']),
  ('2026-27', 'crk', 3, 'C', 'Obedience and disobedience', array['Obedience and Disobedience']),
  ('2026-27', 'crk', 4, 'C', 'Divine providence and forgiveness', array['Divine Providence, Guidance and Protection', 'Forgiveness']),
  ('2026-27', 'crk', 5, 'C', 'Teaching, miracles and parables of Jesus', array['Jesus'' Teachings About Himself', 'Miracles of Jesus', 'The Parables of Jesus']),
  ('2026-27', 'crk', 6, 'C', 'Death of Jesus, justification, law and grace', array['The Trials and Death of Jesus', 'Justification by Faith', 'The Law and Grace']),
  ('2026-27', 'crk', 7, 'C', 'The Holy Spirit, the early church and mission', array['The Holy Spirit and the Mission of the Church', 'Fellowship in the Early Church', 'Mission to the Gentiles', 'Opposition to the Gospel Message']),
  ('2026-27', 'crk', 8, 'C', 'Christian living, social justice and the second coming', array['Christian Living in the Community', 'Social Justice, True Religion and Divine Love', 'Concern for Judah', 'The Second Coming of Christ']),
  ('2026-27', 'economics', 1, 'B', 'Economics as a science and its tools', array['Economics as a Science', 'Methods and Tools of Economic Analysis']),
  ('2026-27', 'economics', 2, 'B', 'Demand and consumer behaviour', array['The Theory of Demand', 'The Theory of Consumer Behaviour']),
  ('2026-27', 'economics', 3, 'B', 'Supply and price', array['The Theory of Supply', 'The Theory of Price Determination']),
  ('2026-27', 'economics', 4, 'B', 'Production and factors of production', array['The Theory of Production', 'Factors of Production and Their Theories']),
  ('2026-27', 'economics', 5, 'B', 'Business organisations and market structures', array['Business Organizations', 'Market Structures']),
  ('2026-27', 'economics', 6, 'B', 'Money and financial institutions', array['Money and Inflation', 'Financial Institutions']),
  ('2026-27', 'economics', 7, 'B', 'National income and public finance', array['National Income', 'Public Finance']),
  ('2026-27', 'economics', 8, 'B', 'Population, growth and development', array['Population', 'Economic Growth and Development']),
  ('2026-27', 'economics', 9, 'B', 'International trade and organisations', array['International Trade', 'International Economic Organizations']),
  ('2026-27', 'government', 1, 'A', 'Basic concepts and the constitution', array['Basic Concepts of Government', 'Constitution']),
  ('2026-27', 'government', 2, 'A', 'Arms of government', array['Arms of Government']),
  ('2026-27', 'government', 3, 'A', 'Democracy and systems of governance', array['Principles of Democratic Government', 'Systems of Governance']),
  ('2026-27', 'government', 4, 'A', 'Political parties and the electoral process', array['Political Parties and Party Systems', 'The Electoral Process']),
  ('2026-27', 'government', 5, 'A', 'Colonial rule and constitutional development', array['Imperialist Penetration', 'Constitutional Development in Nigeria']),
  ('2026-27', 'government', 6, 'A', 'Decolonisation and post-independence constitutions', array['Process of Decolonization', 'Post-Independence Constitutions']),
  ('2026-27', 'government', 7, 'A', 'Nigerian federalism and local government', array['Structure and Workings of Nigerian Federalism', 'Local Government']),
  ('2026-27', 'government', 8, 'A', 'The military in Nigerian politics', array['The Military in Nigerian Politics']),
  ('2026-27', 'government', 9, 'A', 'Nigeria and international organisations', array['International Organizations', 'Nigeria in International Organizations']),
  ('2026-27', 'literature', 1, 'B', 'Poetic devices', array['Poetry']),
  ('2026-27', 'literature', 2, 'B', 'Types of poetry', array['Poetry']),
  ('2026-27', 'literature', 3, 'B', 'Dramatic techniques', array['Drama']),
  ('2026-27', 'literature', 4, 'B', 'Prose: theme, plot and setting', array['Prose']),
  ('2026-27', 'literature', 5, 'B', 'Set drama text', array['Drama']),
  ('2026-27', 'literature', 6, 'B', 'Set prose text', array['Prose']),
  ('2026-27', 'literature', 7, 'B', 'Set poems (African)', array['Poetry']),
  ('2026-27', 'literature', 8, 'B', 'Set poems (non-African)', array['Poetry']),
  ('2026-27', 'literature', 9, 'B', 'Unseen poetry, prose and drama', array['Poetry', 'Prose', 'Drama']),
  ('2026-27', 'mathematics', 1, 'C', 'Fractions, percentages, indices and logarithms', array['Fractions, decimals, approximations and percentages', 'Indices, logarithms and surds']),
  ('2026-27', 'mathematics', 2, 'C', 'Polynomials and equations', array['Polynomials and equations']),
  ('2026-27', 'mathematics', 3, 'C', 'Progression and inequalities', array['Progression', 'Inequalities']),
  ('2026-27', 'mathematics', 4, 'C', 'Euclidean and coordinate geometry', array['Euclidean geometry', 'Coordinate geometry']),
  ('2026-27', 'mathematics', 5, 'C', 'Mensuration', array['Mensuration']),
  ('2026-27', 'mathematics', 6, 'C', 'Trigonometry', array['Trigonometry']),
  ('2026-27', 'mathematics', 7, 'C', 'Statistics', array['Measures of location', 'Representation of data', 'Measures of dispersion']),
  ('2026-27', 'mathematics', 8, 'C', 'Probability and counting', array['Probability', 'Permutation and combination']),
  ('2026-27', 'physics', 1, 'A', 'Measurements and motion', array['Measurements and Units', 'Motion']),
  ('2026-27', 'physics', 2, 'A', 'Work, energy and power', array['Work, Energy and Power']),
  ('2026-27', 'physics', 3, 'A', 'Heat and gas laws', array['Quantity of Heat', 'Gas Laws']),
  ('2026-27', 'physics', 4, 'A', 'Waves and sound', array['Waves', 'Characteristics of Sound Waves']),
  ('2026-27', 'physics', 5, 'A', 'Light: reflection and refraction', array['Reflection of Light at Plane and Curved Surfaces', 'Refraction of Light Through Plane and Curved Surfaces']),
  ('2026-27', 'physics', 6, 'A', 'Electrostatics and capacitors', array['Electrostatics', 'Capacitors']),
  ('2026-27', 'physics', 7, 'A', 'Current electricity and electrical power', array['Current Electricity', 'Electrical Energy and Power']),
  ('2026-27', 'physics', 8, 'A', 'Magnetic force and electromagnetic induction', array['Force on a Current-Carrying Conductor in a Magnetic Field', 'Electromagnetic Induction']),
  ('2026-27', 'physics', 9, 'A', 'Modern physics', array['Elementary Modern Physics']);

-- Stars: one table everywhere ------------------------------------------------
-- From the best single round: 60% is 1 star (finished), 70% is 2, 80% is 3. Stars already earned are kept.

create function private.round_stars(p_percent int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case when p_percent >= 80 then 3 when p_percent >= 70 then 2 when p_percent >= 60 then 1 else 0 end;
$$;

-- A student's rounds on a path topic: any finished session with 5 or more answers on its questions. A round's score
-- counts the topic's questions it was given, so leaving some blank does not raise it.
create function private.unit_best(p_user uuid, p_unit uuid, p_session uuid default null)
returns table (rounds int, best int, this_round int, last_at timestamptz)
language sql
stable
set search_path = ''
as $$
  with answered as (
    -- Starts from this student's answers, which are indexed, not from every round that used the topic.
    select a.session_id,
           (count(*) filter (where a.is_correct))::int as correct,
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
  ),
  per_round as (
    select r.session_id, r.at, floor(100.0 * r.correct / (
      select count(*)
      from public.practice_session_questions sq
      join public.questions q on q.id = sq.question_id
      join public.path_unit_topics put on put.topic_id = q.topic_id and put.unit_id = p_unit
      where sq.session_id = r.session_id
    ))::int as percent
    from answered r
  )
  select count(*)::int, max(percent), max(percent) filter (where session_id = p_session), max(at) from per_round;
$$;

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
  v_new int;
  v_checkpoint boolean := coalesce((s.config ->> 'checkpoint')::boolean, false);
  v_unit_round boolean := (s.config ? 'unitIds') and not coalesce((s.config ->> 'checkpoint')::boolean, false);
  v_units jsonb := '[]'::jsonb;
  v_single jsonb;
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

    select * into m from private.unit_best(s.user_id, r.unit_id, s.id);
    v_new := private.round_stars(coalesce(m.best, 0));

    if v_new > v_row.stars then
      v_row.stars := v_new;
      if v_new >= 1 and v_row.star1_at is null then v_row.star1_at := now(); end if;
      if v_new >= 2 and v_row.star2_at is null then v_row.star2_at := now(); end if;
      if v_new >= 3 and v_row.star3_at is null then v_row.star3_at := now(); end if;
      update public.path_stars
      set stars = v_row.stars, star1_at = v_row.star1_at, star2_at = v_row.star2_at,
          star3_at = v_row.star3_at, updated_at = now()
      where user_id = s.user_id and unit_id = r.unit_id;
    end if;

    v_units := v_units || jsonb_build_object(
      'unitId', r.unit_id, 'starsBefore', v_before, 'starsAfter', v_row.stars,
      'rounds', m.rounds, 'percent', m.this_round, 'best', m.best
    );
    if v_unit_round and s.config -> 'unitIds' = jsonb_build_array(r.unit_id::text) then
      v_single := v_units -> -1;
    end if;
  end loop;

  if jsonb_array_length(v_units) = 0 then
    return null;
  end if;

  return jsonb_build_object(
    'unitId', v_single -> 'unitId',
    'starsBefore', v_single -> 'starsBefore',
    'starsAfter', v_single -> 'starsAfter',
    'rounds', v_single -> 'rounds',
    'percent', v_single -> 'percent',
    'best', v_single -> 'best',
    'checkpoint', v_checkpoint,
    'units', v_units
  );
end;
$$;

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
      'percent', m.best,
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
  cross join lateral private.unit_best(p_user, r.id) m;
$$;

-- The suggested next topic: the first with no star yet (one star finishes a topic), then the first short of three.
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
            when exists (select 1 from jsonb_array_elements(v_units) y where (y ->> 'stars')::int < 1) then 1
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

drop function private.unit_rounds(uuid, uuid, uuid);
drop function private.stars_for_percent(int, int);

-- The plan -------------------------------------------------------------------

create function private.plan_season()
returns text
language sql
immutable
set search_path = ''
as $$ select '2026-27'::text $$;

-- The week running on a day: 1 before the season, and past 14 once it is over.
create function private.plan_week_of(p_day date)
returns int
language sql
stable
set search_path = ''
as $$
  select greatest(1, floor((p_day - min(from_date)) / 7.0)::int + 1)
  from public.plan_weeks where season = private.plan_season();
$$;

-- The bank topics behind a plan key: "physics:3", or "physics:revision" for every planned topic of a subject.
create function private.plan_topic_ids(p_key text)
returns uuid[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(distinct t.id), '{}')
  from public.plan_topics p
  join public.topics t on t.subject_id = p.subject_id and t.name = any (p.topic_names)
  where p.season = private.plan_season()
    and p.subject_id = split_part(p_key, ':', 1)
    and (split_part(p_key, ':', 2) = 'revision' or p.seq::text = split_part(p_key, ':', 2));
$$;

-- Questions in the bank behind some of a subject's plan topics.
create function private.plan_covered(p_subject text, p_seqs int[])
returns int
language sql
stable
set search_path = ''
as $$
  select count(distinct q.content_hash)::int
  from public.plan_topics p
  join public.topics t on t.subject_id = p.subject_id and t.name = any (p.topic_names)
  join public.questions q on q.topic_id = t.id and q.status = 'published'
  where p.season = private.plan_season() and p.subject_id = p_subject and p.seq = any (p_seqs);
$$;

-- When a nine-topic subject has only eight turns: the topic whose loss costs the fewest bank questions.
create function private.plan_best_drop(p_subject text)
returns table (seq int, coverage numeric)
language sql
stable
set search_path = ''
as $$
  with mine as (
    select array_agg(p.seq order by p.seq) as seqs from public.plan_topics p
    where p.season = private.plan_season() and p.subject_id = p_subject
  ),
  total as (
    select greatest(count(distinct q.content_hash), 1) as n from public.questions q
    where q.subject_id = p_subject and q.status = 'published'
  )
  select s.seq, private.plan_covered(p_subject, array_remove(m.seqs, s.seq))::numeric / t.n
  from mine m, total t, unnest(m.seqs) as s(seq)
  order by 2 desc, 1 desc
  limit 1;
$$;

-- Weeks 1 to 13 for a set of subjects. Week 14 is chosen when it starts, from the stars by then.
create function private.plan_items(p_subjects text[])
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_season text := private.plan_season();
  v_slots jsonb := '{}'::jsonb;
  v_free text[] := array['A', 'B', 'C'];
  v_nine int;
  v_c text;
  v_slot text;
  v_subject text;
  v_seqs int[];
  v_turn int;
  v_items jsonb := '[]'::jsonb;
  v_pattern text;
  r record;
begin
  select count(*) into v_nine from (
    select subject_id from public.plan_topics
    where season = v_season and subject_id = any (p_subjects)
    group by subject_id having count(*) = 9
  ) x;

  -- Three nine-topic subjects: one has to take the eight-turn slot, the one that stays best covered.
  if v_nine = 3 then
    select s into v_c
    from unnest(p_subjects) s, lateral private.plan_best_drop(s) d
    where exists (select 1 from public.plan_topics where season = v_season and subject_id = s)
    order by d.coverage desc, s
    limit 1;
    v_slots := jsonb_build_object('C', v_c);
    v_free := array['A', 'B'];
  end if;

  -- Nine-topic subjects first, each taking its usual slot when that is free.
  for r in
    select subject_id, count(*)::int as n, min(slot) as slot from public.plan_topics
    where season = v_season and subject_id = any (p_subjects) and subject_id is distinct from v_c
    group by subject_id
    order by count(*) desc, min(slot), subject_id
  loop
    exit when cardinality(v_free) = 0;
    v_slot := case when r.slot = any (v_free) then r.slot else v_free[1] end;
    v_slots := v_slots || jsonb_build_object(v_slot, r.subject_id);
    v_free := array_remove(v_free, v_slot);
  end loop;

  for w in 1..13 loop
    v_pattern := (array['AB', 'AC', 'BC'])[(w - 1) % 3 + 1];
    foreach v_slot in array array[substr(v_pattern, 1, 1), substr(v_pattern, 2, 1)] loop
      v_subject := v_slots ->> v_slot;
      continue when v_subject is null;
      select array_agg(seq order by seq) into v_seqs from public.plan_topics where season = v_season and subject_id = v_subject;
      if v_slot = 'C' and cardinality(v_seqs) > 8 then
        v_seqs := array_remove(v_seqs, (select d.seq from private.plan_best_drop(v_subject) d));
      end if;
      -- How many times this slot has come round, counting this week.
      select count(*) into v_turn from generate_series(1, w) g
      where position(v_slot in (array['AB', 'AC', 'BC'])[(g - 1) % 3 + 1]) > 0;
      v_items := v_items || jsonb_build_object(
        'week', w,
        'subjectId', v_subject,
        'key', v_subject || ':' || coalesce(v_seqs[v_turn]::text, 'revision')
      );
    end loop;
  end loop;
  return v_items;
end;
$$;

-- The whole plan as the app shows it. Null `plan` until the student has built one.
create function public.plan_get()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_season text := private.plan_season();
  v_today date := private.lagos_today();
  v_exam date;
  v_week int;
  v_premium boolean;
  v_until timestamptz;
  v_plan public.study_plans;
  v_mine text[];
  v_weak jsonb;
  v_weeks jsonb;
  v_coverage jsonb;
begin
  select max(from_date) + 7 into v_exam from public.plan_weeks where season = v_season;
  v_week := least(private.plan_week_of(v_today), 14);
  select premium_until into v_until from public.profiles where id = v_user;
  v_premium := coalesce(v_until > now(), false);
  select coalesce(array_agg(subject_id order by subject_id), '{}') into v_mine
  from public.student_subjects where user_id = v_user and subject_id <> 'english';

  select * into v_plan from public.study_plans where user_id = v_user and season = v_season;

  -- Week 14: the three planned topics with the fewest stars, fixed when the week is first opened.
  if v_plan.user_id is not null and v_week = 14
     and not exists (select 1 from jsonb_array_elements(v_plan.items) i where (i ->> 'week')::int = 14) then
    select coalesce(jsonb_agg(jsonb_build_object('week', 14, 'subjectId', x.subject_id, 'key', x.key)), '[]'::jsonb) into v_weak
    from (
      select i ->> 'key' as key, i ->> 'subjectId' as subject_id
      from jsonb_array_elements(v_plan.items) i
      left join public.plan_stars s on s.user_id = v_user and s.key = i ->> 'key'
      where i ->> 'key' not like '%:revision'
      order by coalesce(s.stars, 0), coalesce(s.best_percent, 0), (i ->> 'week')::int
      limit 3
    ) x;
    v_plan.items := v_plan.items || v_weak;
    update public.study_plans set items = v_plan.items where user_id = v_user;
  end if;

  if v_plan.user_id is not null then
    select jsonb_agg(
      jsonb_build_object(
        'week', w.week,
        'from', w.from_date,
        'mock', w.mock,
        'english', w.english,
        'open', v_premium or w.week in (v_plan.first_week, v_plan.first_week + 1),
        'topics', (
          select coalesce(jsonb_agg(
            jsonb_build_object(
              'key', e.item ->> 'key',
              'subjectId', e.item ->> 'subjectId',
              'label', coalesce(pt.label, 'Revision'),
              'topicNames', coalesce(
                to_jsonb(pt.topic_names),
                (select to_jsonb(array_agg(distinct n)) from public.plan_topics p, unnest(p.topic_names) n
                 where p.season = v_season and p.subject_id = e.item ->> 'subjectId')
              ),
              'stars', coalesce(s.stars, 0),
              'best', s.best_percent,
              'sessionId', run.id,
              'answered', run.answered,
              'total', run.total
            ) order by e.ord
          ), '[]'::jsonb)
          from jsonb_array_elements(v_plan.items) with ordinality as e(item, ord)
          left join public.plan_topics pt on pt.season = v_season and pt.subject_id = e.item ->> 'subjectId'
            and pt.seq::text = split_part(e.item ->> 'key', ':', 2)
          left join public.plan_stars s on s.user_id = v_user and s.key = e.item ->> 'key'
          left join lateral (
            select ps.id, ps.question_count as total,
                   (select count(*)::int from public.practice_answers a where a.session_id = ps.id) as answered
            from public.practice_sessions ps
            where ps.user_id = v_user and ps.status = 'in_progress' and ps.config ->> 'planKey' = e.item ->> 'key'
            order by ps.started_at desc
            limit 1
          ) run on true
          where (e.item ->> 'week')::int = w.week
        )
      ) order by w.week
    ) into v_weeks
    from public.plan_weeks w
    where w.season = v_season;

    select coalesce(jsonb_agg(jsonb_build_object(
      'subjectId', c.subject_id,
      'percent', round(100.0 * private.plan_covered(c.subject_id, c.seqs) / (
        select greatest(count(distinct q.content_hash), 1) from public.questions q
        where q.subject_id = c.subject_id and q.status = 'published'
      ))::int
    ) order by c.subject_id), '[]'::jsonb) into v_coverage
    from (
      select i ->> 'subjectId' as subject_id, array_agg(distinct split_part(i ->> 'key', ':', 2)::int) as seqs
      from jsonb_array_elements(v_plan.items) i
      where i ->> 'key' not like '%:revision' and (i ->> 'week')::int < 14
      group by i ->> 'subjectId'
    ) c;
  end if;

  return jsonb_build_object(
    'currentWeek', v_week,
    'daysToExam', greatest(v_exam - v_today, 0),
    'over', v_today >= v_exam,
    'premium', v_premium,
    'premiumUntil', v_until,
    'subjectIds', to_jsonb(v_mine),
    -- Subjects with no list of plan topics yet.
    'missing', (
      select coalesce(jsonb_agg(s), '[]'::jsonb) from unnest(v_mine) s
      where not exists (select 1 from public.plan_topics where season = v_season and subject_id = s)
    ),
    'plan', case when v_plan.user_id is null then null else jsonb_build_object(
      'firstWeek', v_plan.first_week,
      'subjectIds', to_jsonb(v_plan.subject_ids),
      'changed', v_plan.subject_ids <> v_mine,
      'coverage', v_coverage,
      'weeks', v_weeks
    ) end
  );
end;
$$;

-- Builds the plan from the profile's subjects, or rebuilds it after they change. Weeks already gone, and a finished
-- current week, stay as they were.
create function public.plan_build()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_account();
  v_season text := private.plan_season();
  v_week int := private.plan_week_of(private.lagos_today());
  v_mine text[];
  v_items jsonb;
  v_old public.study_plans;
  v_keep_current boolean;
begin
  if v_week > 14 then
    raise exception 'plan_over' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(subject_id order by subject_id), '{}') into v_mine
  from public.student_subjects where user_id = v_user and subject_id <> 'english';
  v_items := private.plan_items(v_mine);
  if jsonb_array_length(v_items) = 0 then
    raise exception 'no_plan_subjects' using errcode = 'P0001';
  end if;

  select * into v_old from public.study_plans where user_id = v_user and season = v_season for update;
  if v_old.user_id is not null then
    v_keep_current := not exists (
      select 1 from jsonb_array_elements(v_old.items) i
      where (i ->> 'week')::int = v_week
        and not exists (select 1 from public.plan_stars s where s.user_id = v_user and s.key = i ->> 'key' and s.stars >= 1)
    );
    select coalesce(jsonb_agg(x.item order by (x.item ->> 'week')::int, x.ord), '[]'::jsonb) into v_items
    from (
      select o.item, o.ord from jsonb_array_elements(v_old.items) with ordinality as o(item, ord)
      where (o.item ->> 'week')::int < v_week or (v_keep_current and (o.item ->> 'week')::int = v_week)
      union all
      select n.item, n.ord from jsonb_array_elements(v_items) with ordinality as n(item, ord)
      where (n.item ->> 'week')::int > v_week or (not v_keep_current and (n.item ->> 'week')::int = v_week)
    ) x;
  end if;

  insert into public.study_plans (user_id, season, first_week, subject_ids, items)
  values (v_user, v_season, v_week, v_mine, v_items)
  on conflict (user_id) do update
    set season = excluded.season,
        subject_ids = excluded.subject_ids,
        items = excluded.items,
        first_week = case when public.study_plans.season = excluded.season then public.study_plans.first_week else excluded.first_week end;

  return public.plan_get();
end;
$$;

-- A finished plan round scores its topic.
create function private.plan_on_session_done()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_key text := new.config ->> 'planKey';
  v_correct int;
  v_percent int;
  v_before int;
  v_after int;
begin
  if v_key is null or new.question_count = 0 then
    return new;
  end if;
  begin
    select count(*)::int into v_correct from public.practice_answers where session_id = new.id and is_correct;
    v_percent := floor(100.0 * v_correct / new.question_count)::int;
    select stars into v_before from public.plan_stars where user_id = new.user_id and key = v_key;
    insert into public.plan_stars (user_id, key, stars, best_percent)
    values (new.user_id, v_key, private.round_stars(v_percent), v_percent)
    on conflict (user_id, key) do update
      set stars = greatest(public.plan_stars.stars, excluded.stars),
          best_percent = greatest(public.plan_stars.best_percent, excluded.best_percent),
          updated_at = now()
    returning stars into v_after;
    new.reward := coalesce(new.reward, '{}'::jsonb) || jsonb_build_object('plan', jsonb_build_object(
      'key', v_key,
      'week', (new.config ->> 'planWeek')::int,
      'correct', v_correct,
      'total', new.question_count,
      'percent', v_percent,
      'starsBefore', coalesce(v_before, 0),
      'starsAfter', v_after
    ));
  exception when others then
    -- Scoring the plan must never stop a student finishing their round.
    raise warning 'plan stars skipped: %', sqlerrm;
  end;
  return new;
end;
$$;

create trigger practice_sessions_plan_stars
  before update of status on public.practice_sessions
  for each row
  when (old.status = 'in_progress' and new.status in ('submitted', 'expired'))
  execute function private.plan_on_session_done();

-- Community quizzes ----------------------------------------------------------
-- A quiz belongs to a plan week: its own week number, or for a mock the week it opens in. A quiz with neither (the
-- warm-up) is open to all.

create function private.quiz_gate(p_quiz uuid)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v public.quizzes;
  v_week int;
  v_user uuid := auth.uid();
  v_first int;
begin
  select * into v from public.quizzes where id = p_quiz;
  v_week := v.week;
  if v_week is null and v.kind = 'mock' then
    select w.week into v_week from public.plan_weeks w
    where w.season = private.plan_season()
      and (v.opens_at at time zone 'Africa/Lagos')::date between w.from_date and w.from_date + 6;
  end if;
  if v_week is null then
    return 'ok';
  end if;
  if v_user is null or private.is_guest() then
    return 'account_required';
  end if;
  select first_week into v_first from public.study_plans where user_id = v_user and season = private.plan_season();
  if v_first is null then
    return 'plan_required';
  end if;
  if exists (select 1 from public.profiles where id = v_user and premium_until > now()) or v_week in (v_first, v_first + 1) then
    return 'ok';
  end if;
  return 'premium_required';
end;
$$;

create function private.check_quiz_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_gate text := private.quiz_gate(new.quiz_id);
begin
  if v_gate <> 'ok' then
    raise exception '%', v_gate using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger quiz_attempts_plan_gate
  before insert on public.quiz_attempts
  for each row execute function private.check_quiz_attempt();

-- What the join screen asks before offering Start.
create function public.quiz_access(p_code text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.quizzes := private.find_quiz(p_code);
begin
  return private.quiz_gate(v.id);
end;
$$;

-- Starting a round -----------------------------------------------------------
-- Free accounts now draw from the fixed set (a plan topic from its own fixed 25), the free topics are the first
-- three, and a "subject" round may be a plan topic: { planKey, planWeek }.

create function private.plan_pool(p_key text)
returns uuid[]
language plpgsql
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if not exists (select 1 from private.plan_questions where key = p_key) then
    insert into private.plan_questions (key, question_id)
    select p_key, x.id
    from (
      select distinct on (q.content_hash) q.id, q.content_hash
      from public.questions q
      where q.status = 'published' and q.topic_id = any (private.plan_topic_ids(p_key))
      order by q.content_hash, q.year desc nulls last, q.id
    ) x
    order by md5(p_key || x.content_hash)
    limit 25
    on conflict do nothing;
  end if;
  select coalesce(array_agg(question_id), '{}') into v_ids from private.plan_questions where key = p_key;
  return v_ids;
end;
$$;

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
      v_count := case when v_plan_key is not null then 20 else (p_config ->> 'count')::int end;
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

revoke all on function
  private.round_stars(int), private.unit_best(uuid, uuid, uuid), private.plan_season(),
  private.plan_week_of(date), private.plan_topic_ids(text), private.plan_covered(text, int[]), private.plan_best_drop(text),
  private.plan_items(text[]), private.plan_on_session_done(), private.quiz_gate(uuid), private.check_quiz_attempt(), private.plan_pool(text)
  from public, anon, authenticated;
revoke all on function public.plan_get(), public.plan_build(), public.quiz_access(text) from public, anon, authenticated;
grant execute on function public.plan_get(), public.plan_build() to authenticated;
grant execute on function public.quiz_access(text) to anon, authenticated;
