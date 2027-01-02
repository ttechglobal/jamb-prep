-- Web offline, step 4. Rules: ../jambprep-design/offline-web/SPEC.md.
-- 1. sync_questions leaves the novel out, so the web fetches its questions here: the free set, or all on Premium.
-- 2. A Shorts set played offline is uploaded as a Shorts set.

create function public.web_novel_bank()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_all boolean;
  v_set uuid[];
begin
  if private.is_guest() then
    raise exception 'account_required' using errcode = 'P0001';
  end if;
  v_all := exists (select 1 from public.profiles where id = v_user and premium_until > now());
  v_set := private.free_ids('english');

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id, 'topic_id', q.topic_id, 'subtopic_id', null, 'context_id', null, 'work_id', null,
      'work_reference', null, 'instruction', null, 'stem', q.stem, 'options', q.options, 'year', q.year,
      'source', q.source, 'correct_option', s.correct_option, 'hint', s.hint, 'solution', s.solution,
      'free', q.id = any (v_set), 'novel', true
    ))
    from public.questions q
    join public.question_solutions s on s.question_id = q.id
    where q.topic_id = private.novel_topic() and q.status = 'published' and s.correct_option is not null
      and (v_all or q.id = any (v_set))
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.web_novel_bank() from public, anon;
grant execute on function public.web_novel_bank() to authenticated;

do $migration$
declare
  v_def text := pg_get_functiondef('public.app_upload_round(jsonb)'::regprocedure);
  v_new text;
begin
  v_new := replace(v_def,
    'insert into public.practice_sessions (id, user_id, mode, config, feedback, started_at, question_count)',
    $$if p_round ->> 'shorts' = 'true' and v_mode = 'quick_five' then
    v_config := v_config || jsonb_build_object('shorts', true);
  end if;

  insert into public.practice_sessions (id, user_id, mode, config, feedback, started_at, question_count)$$);
  if v_new = v_def then
    raise exception 'app_upload_round is not as expected; nothing changed';
  end if;
  execute v_new;
end;
$migration$;
