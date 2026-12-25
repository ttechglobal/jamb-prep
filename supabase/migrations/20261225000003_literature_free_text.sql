-- Antony and Cleopatra is free in full (25 Dec 2026). Other texts: part 0 and part 1 free, unless a later
-- migration gives a text its own number. Keep lib/literature/index.ts the same.

create function private.literature_open(p_text text, p_part int)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_text = 'antony-and-cleopatra'
    or coalesce(p_part <= 1, false)
    or exists (select 1 from public.profiles where id = (select auth.uid()) and premium_until > now());
$$;

create or replace function public.literature_part(p_text text, p_part int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.literature_parts;
begin
  select * into v from public.literature_parts where text_slug = p_text and part = p_part;
  if v.part is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.literature_open(p_text, v.part) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  return jsonb_build_object('part', v.part, 'title', v.title, 'content', v.content, 'checks', v.checks);
end;
$$;

create or replace function public.literature_practice(p_text text, p_part int, p_count int, p_seen text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.literature_open(p_text, p_part) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'extract', q.extract, 'question', q.question, 'options', q.options, 'answer', q.answer, 'why', q.why, 'past', q.past)), '[]'::jsonb)
    from (
      select * from public.literature_questions
      where text_slug = p_text and (p_part is null or part = p_part)
      order by id = any (coalesce(p_seen, '{}')), random()
      limit case when p_count = 5 then 5 else 10 end
    ) q
  );
end;
$$;

create or replace function public.literature_finish(p_text text, p_part int, p_correct int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_total int;
begin
  if private.is_guest() then raise exception 'account_required' using errcode = 'P0001'; end if;
  select jsonb_array_length(checks) into v_total from public.literature_parts where text_slug = p_text and part = p_part;
  if coalesce(v_total, 0) = 0 then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.literature_open(p_text, p_part) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  if p_correct is null or p_correct not between 0 and v_total then raise exception 'invalid_score' using errcode = 'P0001'; end if;

  insert into public.literature_progress (user_id, text_slug, part, best, total)
  values (v_user, p_text, p_part, p_correct, v_total)
  on conflict (user_id, text_slug, part) do update
    set best = greatest(public.literature_progress.best, excluded.best), total = excluded.total;

  -- One fixed id per part, so the XP is given once.
  return public.award_read(v_user, md5('literature:' || p_text || ':' || p_part)::uuid, 20);
end;
$$;

drop function private.literature_open(int);
