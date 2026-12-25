-- Literature in English set texts: our own notes and questions (never the books). Rules in
-- ../jambprep-design/literature-texts/SPEC.md.
--  * Part 0 (start here) and part 1 are free. The other parts and whole-text practice need Premium, checked here.
--  * The tables have no grants: everything goes through the functions below.
--  * Content is loaded with `npm run literature:publish`.

create table public.literature_parts (
  text_slug text not null,
  part int not null check (part between 0 and 60),
  title text not null,
  content jsonb not null,
  -- The questions at the end of the part: [{question, options, answer, why, extract?}].
  checks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (text_slug, part)
);

create table public.literature_questions (
  id text primary key,
  text_slug text not null,
  part int not null,
  extract text,
  question text not null,
  options jsonb not null check (jsonb_array_length(options) = 4),
  answer int not null check (answer between 0 and 3),
  why text not null,
  -- Set only on real past questions, for example 'JAMB 2026'.
  past text
);

create index literature_questions_text_idx on public.literature_questions (text_slug, part);

create table public.literature_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  text_slug text not null,
  part int not null,
  best int not null check (best >= 0),
  total int not null check (total > 0),
  completed_at timestamptz not null default now(),
  primary key (user_id, text_slug, part)
);

alter table public.literature_parts enable row level security;
alter table public.literature_questions enable row level security;
alter table public.literature_progress enable row level security;
revoke all on public.literature_parts, public.literature_questions, public.literature_progress from anon, authenticated;

-- p_part is null for the whole text.
create function private.literature_open(p_part int)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p_part <= 1, false)
    or exists (select 1 from public.profiles where id = (select auth.uid()) and premium_until > now());
$$;

-- A text's parts: titles for everyone, with this student's best score.
create function public.literature_list(p_text text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('part', c.part, 'title', c.title, 'best', p.best, 'total', p.total) order by c.part), '[]'::jsonb)
  from public.literature_parts c
  left join public.literature_progress p on p.text_slug = c.text_slug and p.part = c.part and p.user_id = (select auth.uid())
  where c.text_slug = p_text;
$$;

create function public.literature_part(p_text text, p_part int)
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
  if not private.literature_open(v.part) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  return jsonb_build_object('part', v.part, 'title', v.title, 'content', v.content, 'checks', v.checks);
end;
$$;

-- Five or ten questions from a part, or from the whole text (p_part null). Ids in p_seen come last.
create function public.literature_practice(p_text text, p_part int, p_count int, p_seen text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.literature_open(p_part) then raise exception 'premium_required' using errcode = 'P0001'; end if;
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

-- A finished part. Keeps the best score and gives reading XP (20) the first time only.
create function public.literature_finish(p_text text, p_part int, p_correct int)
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
  if not private.literature_open(p_part) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  if p_correct is null or p_correct not between 0 and v_total then raise exception 'invalid_score' using errcode = 'P0001'; end if;

  insert into public.literature_progress (user_id, text_slug, part, best, total)
  values (v_user, p_text, p_part, p_correct, v_total)
  on conflict (user_id, text_slug, part) do update
    set best = greatest(public.literature_progress.best, excluded.best), total = excluded.total;

  -- One fixed id per part, so the XP is given once.
  return public.award_read(v_user, md5('literature:' || p_text || ':' || p_part)::uuid, 20);
end;
$$;

revoke all on function public.literature_list(text), public.literature_part(text, int), public.literature_practice(text, int, int, text[]), public.literature_finish(text, int, int) from public, anon, authenticated;
grant execute on function public.literature_list(text), public.literature_part(text, int), public.literature_practice(text, int, int, text[]) to anon, authenticated;
grant execute on function public.literature_finish(text, int, int) to authenticated;
