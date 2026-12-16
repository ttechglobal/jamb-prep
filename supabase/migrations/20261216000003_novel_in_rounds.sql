-- The set novel in Use of English: 10 questions in every mock, 1 or 2 in a mixed English round.
-- Rules: ../jambprep-design/reading-text/SPEC.md and monthly-mock/SPEC.md
--
-- The novel's questions are copied into the bank under an inactive topic, so they can be drawn, marked and reviewed
-- like any question, and never show in topic lists. `npm run novel:publish -- --apply` keeps the copy up to date.

insert into public.topics (subject_id, slug, name, sort_order, active)
values ('english', 'jamb-novel', 'Reading Text: Wounds to Wings', 999, false)
on conflict (subject_id, slug) do nothing;

create function private.novel_topic()
returns uuid
language sql
stable
set search_path = ''
as $$
  select id from public.topics where subject_id = 'english' and slug = 'jamb-novel';
$$;

create function private.paragraph(p_text text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_array(jsonb_build_object('type', 'paragraph', 'content', jsonb_build_array(jsonb_build_object('text', p_text))));
$$;

create function private.sync_novel_questions()
returns void
language plpgsql
set search_path = ''
as $$
begin
  -- A question taken out of the novel's bank is retired, not deleted: students may have answered it.
  update public.questions q set status = 'draft'
  where q.topic_id = private.novel_topic() and q.status = 'published'
    and not exists (select 1 from public.novel_questions n where 'novel:' || n.id = q.source_ref);

  insert into public.questions (subject_id, topic_id, stem, options, source, source_ref, content_hash, status)
  select 'english', private.novel_topic(), private.paragraph(n.question),
    (select jsonb_agg(jsonb_build_object('key', chr(65 + o.i::int - 1), 'blocks', private.paragraph(o.value)) order by o.i)
     from jsonb_array_elements_text(n.options) with ordinality as o(value, i)),
    'practice', 'novel:' || n.id, md5('novel:' || n.id), 'draft'
  from public.novel_questions n
  on conflict (source_ref) do update set stem = excluded.stem, options = excluded.options;

  insert into public.question_solutions (question_id, correct_option, solution)
  select q.id, chr(65 + n.answer), jsonb_build_object('answer', private.paragraph(n.why))
  from public.novel_questions n
  join public.questions q on q.source_ref = 'novel:' || n.id
  on conflict (question_id) do update set correct_option = excluded.correct_option, solution = excluded.solution;

  update public.questions q set status = 'published'
  where q.topic_id = private.novel_topic() and q.status <> 'published'
    and exists (select 1 from public.novel_questions n where 'novel:' || n.id = q.source_ref);
end;
$$;

select private.sync_novel_questions();

-- How many of a round's English questions come from the novel: 10 of a mock's 60, else 1 for every 5, at most 2.
create function private.novel_quota(p_count int)
returns int
language sql
immutable
set search_path = ''
as $$
  select case when p_count >= 40 then round(p_count / 6.0)::int else least(2, ceil(p_count / 5.0)::int) end;
$$;

-- As before (20261122000001), with the novel's share for a mixed English round. A mock also puts questions this
-- student has never answered first; a short round only holds back the last 14 days.
create or replace function private.pick_questions(p_user uuid, p_subject text, p_topic uuid, p_count int)
returns setof uuid
language sql
volatile
set search_path = ''
as $$
  with novel as (
    select private.novel_topic() as id
  ),
  drawn as (
    select d.id, d.is_novel, d.seen, d.draw,
      row_number() over (partition by d.is_novel order by d.seen, d.draw) as turn
    from (
      select distinct on (p.content_hash)
        p.id,
        p.is_novel,
        -ln(1 - random()) / p.weight as draw,
        exists (
          select 1
          from public.practice_answers a
          join public.questions q2 on q2.id = a.question_id
          where a.user_id = p_user
            and q2.content_hash = p.content_hash
            and (p_count >= 40 or a.answered_at > now() - interval '14 days')
        ) as seen
      from (
        select
          q.id,
          q.content_hash,
          coalesce(q.topic_id = (select id from novel), false) as is_novel,
          case
            when q.topic_id is null then 1.0
            else sqrt(greatest(count(*) over (partition by q.topic_id), 1))
          end as weight
        from public.questions q
        where q.subject_id = p_subject
          and q.status = 'published'
          and (p_topic is null or q.topic_id = p_topic)
      ) p
      order by p.content_hash, random()
    ) d
  ),
  picked as (
    select id, is_novel
    from drawn
    -- The novel's share first, then everything else; more of the novel only if there is nothing else.
    order by case when not is_novel then 1 when turn <= private.novel_quota(p_count) then 0 else 2 end, seen, draw
    limit p_count
  )
  select id from picked order by is_novel, random();
$$;

-- The same for the free set (20261207000003).
create or replace function private.pick_from(p_user uuid, p_ids uuid[], p_topics uuid[], p_count int)
returns setof uuid
language sql
volatile
set search_path = ''
as $$
  with drawn as (
    select d.*, row_number() over (partition by d.is_novel order by d.last asc nulls first, d.draw) as turn
    from (
      select q.id,
        coalesce(q.topic_id = private.novel_topic(), false) as is_novel,
        random() as draw,
        (
          select max(a.answered_at)
          from public.practice_answers a
          join public.questions q2 on q2.id = a.question_id
          where a.user_id = p_user and q2.content_hash = q.content_hash
        ) as last
      from public.questions q
      where q.id = any (p_ids)
        and q.status = 'published'
        and (p_topics is null or q.topic_id = any (p_topics))
    ) d
  ),
  picked as (
    select id, is_novel
    from drawn
    order by case when not is_novel then 1 when turn <= private.novel_quota(p_count) then 0 else 2 end, last asc nulls first, draw
    limit p_count
  )
  select id from picked order by is_novel, random();
$$;

-- The free set, as before (20261207000003), now holding 15 of the novel's questions.
create or replace function private.build_free_set(p_subject text)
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
          when r.topic_id = private.novel_topic() and r.in_topic <= 15 then 0
          when r.topic_id = private.novel_topic() then 4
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

-- Phone downloads, as before (20261213000002), without the novel for now.
create or replace function public.sync_questions(
  p_subject text,
  p_since timestamptz default null,
  p_after uuid default null,
  p_device uuid default null,
  p_limit int default 200
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := false;
  v_limit int := least(greatest(coalesce(p_limit, 200), 1), 500);
  v_result jsonb;
  v_user uuid := auth.uid();
  v_all boolean := false;
  v_set uuid[];
  v_ids uuid[];
  v_scope text := 'all';
begin
  -- School computers are free; everything once approved, the free set while waiting.
  if p_device is not null then
    select true, d.approved_at is not null into v_ok, v_all from public.school_devices d where d.id = p_device;
    v_ok := coalesce(v_ok, false);
    v_all := coalesce(v_all, false);
  end if;
  if not v_ok and v_user is not null and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    v_ok := true;
    v_all := exists (select 1 from public.profiles where id = v_user and premium_until > now());
  end if;
  if not v_ok then
    raise exception 'not_registered' using errcode = '42501';
  end if;

  v_set := private.free_ids(p_subject);
  if not v_all then
    -- A free account gets the subject's fixed set, plus the fixed 25 of each plan topic in its two free weeks.
    v_ids := v_set || coalesce((
      select array_agg(distinct x.id)
      from public.study_plans sp
      cross join lateral jsonb_array_elements(sp.items) i
      cross join lateral unnest(private.plan_pool(i ->> 'key')) as x(id)
      where sp.user_id = v_user and sp.season = private.plan_season()
        and i ->> 'subjectId' = p_subject
        and (i ->> 'week')::int in (sp.first_week, sp.first_week + 1)
    ), '{}');
    v_scope := 'free:' || md5(coalesce((select string_agg(distinct u.id::text, ',' order by u.id::text) from unnest(v_ids) as u(id)), ''));
  end if;

  with page as materialized (
    select x.*
    from (
      select q.*, s.correct_option, s.hint, s.solution,
             greatest(q.updated_at, coalesce(s.updated_at, q.updated_at)) as ts
      from public.questions q
      left join public.question_solutions s on s.question_id = q.id
      where q.subject_id = p_subject and (v_all or q.id = any (v_ids))
        and q.topic_id is distinct from private.novel_topic()
    ) x
    where (p_since is null or (x.ts, x.id) > (p_since, coalesce(p_after, '00000000-0000-0000-0000-000000000000'::uuid)))
      and (p_since is not null or x.status = 'published')   -- the first sync only needs published questions
    order by x.ts, x.id
    limit v_limit
  ),
  live as (
    select * from page where status = 'published' and correct_option is not null
  )
  select jsonb_build_object(
    -- What this account may hold. When it differs from what the app has, the app downloads the subject again.
    'scope', v_scope,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', l.id, 'topic_id', l.topic_id, 'subtopic_id', l.subtopic_id, 'context_id', l.context_id,
        'work_id', l.work_id, 'work_reference', l.work_reference, 'instruction', l.instruction,
        'stem', l.stem, 'options', l.options, 'year', l.year, 'source', l.source,
        'correct_option', l.correct_option, 'hint', l.hint, 'solution', l.solution,
        -- Kept on the device so a lapsed Premium account offline falls back to these.
        'free', not v_all or l.id = any (v_set)
      ) order by l.ts, l.id) from live l), '[]'::jsonb),
    'removed', coalesce((
      select jsonb_agg(p.id) from page p where not (p.status = 'published' and p.correct_option is not null)), '[]'::jsonb),
    'contexts', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'kind', c.kind, 'title', c.title, 'blocks', c.blocks, 'credit', c.credit))
      from public.shared_contexts c where c.id in (select context_id from live where context_id is not null)), '[]'::jsonb),
    'works', coalesce((
      select jsonb_agg(jsonb_build_object('id', w.id, 'title', w.title, 'author', w.author))
      from public.prescribed_works w where w.id in (select work_id from live where work_id is not null)), '[]'::jsonb),
    'topics', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'sort_order', t.sort_order) order by t.sort_order, t.name)
      from public.topics t where t.subject_id = p_subject and t.active), '[]'::jsonb),
    'subtopics', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'topic_id', st.topic_id, 'name', st.name, 'sort_order', st.sort_order))
      from public.subtopics st join public.topics t on t.id = st.topic_id
      where t.subject_id = p_subject and st.active), '[]'::jsonb),
    -- Where this page ended. Send it back as p_since / p_after for the next page (or the next sync).
    'next', (select jsonb_build_object('since', p.ts, 'after', p.id) from page p order by p.ts desc, p.id desc limit 1),
    -- true when this was the last page.
    'done', (select count(*) from page) < v_limit
  ) into v_result;

  return v_result;
end;
$$;

select private.build_free_set('english');

revoke all on function private.novel_topic(), private.paragraph(text), private.sync_novel_questions(), private.novel_quota(int)
  from public, anon, authenticated;
