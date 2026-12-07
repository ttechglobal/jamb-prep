-- The JAMB novel: our own chapter notes and questions (never the book itself). Rules in
-- ../jambprep-design/reading-text/SPEC.md.
--  * Chapters 1 and 2 are free. The rest need Premium, checked here and not only in the screens.
--  * The tables have no grants: everything goes through the functions below.
--  * Chapter notes are loaded with `npm run novel:publish`, so Premium text is not kept in this repository.

create table public.novel_chapters (
  number int primary key check (number between 1 and 60),
  title text not null,
  -- {story, points, who, lesson, questions}. Null while the notes are still being written.
  content jsonb,
  updated_at timestamptz not null default now()
);

create table public.novel_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  chapter int not null references public.novel_chapters (number) on delete cascade,
  best int not null check (best >= 0),
  total int not null check (total > 0),
  completed_at timestamptz not null default now(),
  primary key (user_id, chapter)
);

alter table public.novel_chapters enable row level security;
alter table public.novel_progress enable row level security;
revoke all on public.novel_chapters, public.novel_progress from anon, authenticated;

insert into public.novel_chapters (number, title) values
  (1, 'Reality Check'), (2, 'Fragility'), (3, 'Through the Tides'), (4, 'Reasons and Reality'),
  (5, 'Through the Milestone'), (6, 'Gratitude'), (7, 'The Verdict'), (8, 'The Written Words'),
  (9, 'The Four Letters of ''Love'''), (10, 'The Cost of Freedom'), (11, 'Collision');

create function private.novel_open(p_chapter int)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_chapter <= 2
    or exists (select 1 from public.profiles where id = (select auth.uid()) and premium_until > now());
$$;

-- The chapter list: titles for everyone, whether notes are ready, and this student's best score.
create function public.novel_list()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'number', c.number,
    'title', c.title,
    'ready', c.content is not null,
    'best', p.best,
    'total', p.total
  ) order by c.number), '[]'::jsonb)
  from public.novel_chapters c
  left join public.novel_progress p on p.chapter = c.number and p.user_id = (select auth.uid());
$$;

create function public.novel_chapter(p_number int)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.novel_chapters;
begin
  select * into v from public.novel_chapters where number = p_number;
  if v.number is null then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.novel_open(v.number) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  return jsonb_build_object('number', v.number, 'title', v.title, 'content', v.content);
end;
$$;

-- A finished chapter. Keeps the best score and gives reading XP (20) the first time only.
create function public.novel_finish(p_number int, p_correct int)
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
  select jsonb_array_length(content -> 'questions') into v_total
  from public.novel_chapters where number = p_number and content is not null;
  if coalesce(v_total, 0) = 0 then raise exception 'not_found' using errcode = 'P0001'; end if;
  if not private.novel_open(p_number) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  if p_correct is null or p_correct not between 0 and v_total then raise exception 'invalid_score' using errcode = 'P0001'; end if;

  insert into public.novel_progress (user_id, chapter, best, total)
  values (v_user, p_number, p_correct, v_total)
  on conflict (user_id, chapter) do update
    set best = greatest(public.novel_progress.best, excluded.best), total = excluded.total;

  -- One fixed id per chapter, so the XP is given once.
  return public.award_read(v_user, md5('jamb-novel:' || p_number)::uuid, 20);
end;
$$;

revoke all on function public.novel_list(), public.novel_chapter(int), public.novel_finish(int, int) from public, anon, authenticated;
grant execute on function public.novel_list(), public.novel_chapter(int) to anon, authenticated;
grant execute on function public.novel_finish(int, int) to authenticated;
