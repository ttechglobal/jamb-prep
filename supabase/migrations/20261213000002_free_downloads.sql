-- Downloads for the mobile and desktop app follow the free plan. Until now `sync_questions` (added by hand from the
-- app's repo) sent every published question to any signed-in account. A free account now gets only the free set and
-- its two free plan weeks; Premium accounts and approved school computers get everything.
--
-- Anyone can register a "school" from the app, so registering is no longer enough: each computer gets the free set
-- until the admin approves it. A computer added later with the same school phone number waits for approval again.

alter table public.school_devices add column approved_at timestamptz;

create function public.admin_approve_school(p_school uuid, p_approved boolean default true)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  update public.school_devices
  set approved_at = case when p_approved then coalesce(approved_at, now()) end
  where school_id = p_school;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.admin_approve_school(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_approve_school(uuid, boolean) to service_role;

create index if not exists questions_sync_idx on public.questions (subject_id, updated_at, id);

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

revoke all on function public.sync_questions(text, timestamptz, uuid, uuid, int) from public;
grant execute on function public.sync_questions(text, timestamptz, uuid, uuid, int) to anon, authenticated;
