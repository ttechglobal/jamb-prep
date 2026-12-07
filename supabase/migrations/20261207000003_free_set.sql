-- The free question set: a fixed, limited set of questions per subject that free accounts practise from.
-- Chosen once and stored, so it is the same every time. The size is one setting, so it can be lowered without a release.
-- Rules: ../jambprep-design/study-plan/SPEC.md. start_session starts using this set in the next migration.
-- Never show students how many questions the set holds.

create table private.free_settings (
  only_row boolean primary key default true check (only_row),
  -- A mock needs 60 English questions, so the set cannot go below that.
  set_size int not null default 100 check (set_size between 60 and 100),
  -- When the limits began, to tell students who used the wider bank before this.
  limits_from timestamptz not null default now()
);
insert into private.free_settings default values;

create table private.free_questions (
  subject_id text not null references public.subjects (id),
  -- The order they were chosen in. Lowering set_size keeps the first ones, which are the ones that matter most.
  position int not null,
  question_id uuid not null references public.questions (id) on delete cascade,
  primary key (subject_id, position)
);

-- Chooses a subject's set: every passage question, then 20 from each of the first three topics, then a few from each
-- path topic a free account may open, then the rest spread over all topics, weighted to the biggest.
create function private.build_free_set(p_subject text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  delete from private.free_questions where subject_id = p_subject;

  insert into private.free_questions (subject_id, position, question_id)
  with one as (
    select distinct on (q.content_hash) q.id, q.content_hash, q.topic_id, q.context_id
    from public.questions q
    where q.subject_id = p_subject and q.status = 'published'
    order by q.content_hash, q.year desc nulls last, q.id
  ),
  top_topics as (
    select t.id from public.topics t where t.subject_id = p_subject and t.active order by t.sort_order, t.name limit 3
  ),
  open_units as (
    select (x ->> 'id')::uuid as id
    from jsonb_array_elements(private.path_subject(null, p_subject)) x
    where least((x ->> 'syllabusRank')::int, (x ->> 'askedRank')::int) <= 3
  ),
  ranked as (
    select
      o.id,
      o.content_hash,
      o.context_id,
      o.topic_id,
      u.id as unit_id,
      row_number() over (partition by o.topic_id order by md5(o.content_hash)) as in_topic,
      count(*) over (partition by o.topic_id) as topic_size,
      row_number() over (partition by u.id order by md5(o.content_hash)) as in_unit
    from one o
    left join public.path_unit_topics put on put.topic_id = o.topic_id
    left join open_units u on u.id = put.unit_id
  )
  select
    p_subject,
    row_number() over (
      order by
        case
          when r.context_id is not null then 0
          when r.topic_id in (select id from top_topics) and r.in_topic <= 20 then 1
          when r.unit_id is not null and r.in_unit <= 6 then 2
          else 3
        end,
        r.in_topic / sqrt(r.topic_size),
        md5(r.content_hash)
    )::int,
    r.id
  from ranked r
  order by 2
  limit 100;
end;
$$;

do $$
declare
  r record;
begin
  for r in select id from public.subjects where active loop
    perform private.build_free_set(r.id);
  end loop;
end;
$$;

-- The questions of a subject's set that a free account practises from.
create function private.free_ids(p_subject text)
returns uuid[]
language plpgsql
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if not exists (select 1 from private.free_questions where subject_id = p_subject) then
    perform private.build_free_set(p_subject);
  end if;
  select coalesce(array_agg(f.question_id), '{}') into v_ids
  from private.free_questions f, private.free_settings s
  where f.subject_id = p_subject and f.position <= s.set_size;
  return v_ids;
end;
$$;

-- Picking from a fixed list: not answered yet first, then answered longest ago.
create function private.pick_from(p_user uuid, p_ids uuid[], p_topics uuid[], p_count int)
returns setof uuid
language sql
volatile
set search_path = ''
as $$
  select q.id
  from public.questions q
  where q.id = any (p_ids)
    and q.status = 'published'
    and (p_topics is null or q.topic_id = any (p_topics))
  order by (
    select max(a.answered_at)
    from public.practice_answers a
    join public.questions q2 on q2.id = a.question_id
    where a.user_id = p_user and q2.content_hash = q.content_hash
  ) asc nulls first, random()
  limit p_count;
$$;

-- Whether this free student has met every question in a subject's set, so the app can say they now repeat.
create function public.free_set_seen(p_subject text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_ids uuid[];
begin
  if exists (select 1 from public.profiles where id = v_user and premium_until > now()) then
    return false;
  end if;
  v_ids := private.free_ids(p_subject);
  return cardinality(v_ids) > 0 and not exists (
    select 1 from public.questions q
    where q.id = any (v_ids)
      and q.status = 'published'
      and not exists (
        select 1 from public.practice_answers a
        join public.questions q2 on q2.id = a.question_id
        where a.user_id = v_user and q2.content_hash = q.content_hash
      )
  );
end;
$$;

-- True for a free student who practised before the limits began: the app tells them once.
create function public.free_limits_notice()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  return not exists (select 1 from public.profiles where id = v_user and premium_until > now())
    and exists (
      select 1 from public.practice_sessions s, private.free_settings f
      where s.user_id = v_user and s.started_at < f.limits_from
    );
end;
$$;

revoke all on private.free_settings, private.free_questions from public, anon, authenticated;
revoke all on function private.build_free_set(text), private.free_ids(text), private.pick_from(uuid, uuid[], uuid[], int) from public, anon, authenticated;
revoke all on function public.free_set_seen(text), public.free_limits_notice() from public, anon;
grant execute on function public.free_set_seen(text), public.free_limits_notice() to authenticated;
