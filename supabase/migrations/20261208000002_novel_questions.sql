-- The novel's question bank: our own questions, never past questions. Rules in
-- ../jambprep-design/reading-text/SPEC.md.
--  * Chapter practice follows the notes: chapters 1 and 2 free, the rest Premium. The mock is Premium.
--  * The table has no grants: everything goes through the functions below.
--  * Questions are loaded with `npm run novel:publish`, so they are not kept in this repository.

create table public.novel_questions (
  id text primary key,
  -- 0 holds the questions on the whole book.
  chapter int not null check (chapter between 0 and 60),
  question text not null,
  options jsonb not null check (jsonb_array_length(options) = 4),
  answer int not null check (answer between 0 and 3),
  why text not null,
  page int not null
);

create index novel_questions_chapter_idx on public.novel_questions (chapter);

alter table public.novel_questions enable row level security;
revoke all on public.novel_questions from anon, authenticated;

-- Ten questions from one chapter. Ids in p_seen come last, so a new round brings new questions first.
create function public.novel_practice(p_number int, p_seen text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_number is null or not exists (select 1 from public.novel_chapters where number = p_number) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if not private.novel_open(p_number) then raise exception 'premium_required' using errcode = 'P0001'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'options', q.options, 'answer', q.answer, 'why', q.why)), '[]'::jsonb)
    from (
      select * from public.novel_questions
      where chapter = p_number
      order by id = any (coalesce(p_seen, '{}')), random()
      limit 10
    ) q
  );
end;
$$;

-- Twenty questions spread over the whole book: each chapter gives one before any gives a second.
create function public.novel_mock(p_seen text[] default '{}')
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = (select auth.uid()) and premium_until > now()) then
    raise exception 'premium_required' using errcode = 'P0001';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'options', q.options, 'answer', q.answer, 'why', q.why) order by random()), '[]'::jsonb)
    from (
      select r.* from (
        select n.*, row_number() over (partition by n.chapter order by n.id = any (coalesce(p_seen, '{}')), random()) as turn
        from public.novel_questions n
      ) r
      order by r.turn, random()
      limit 20
    ) q
  );
end;
$$;

revoke all on function public.novel_practice(int, text[]), public.novel_mock(text[]) from public, anon, authenticated;
grant execute on function public.novel_practice(int, text[]) to anon, authenticated;
grant execute on function public.novel_mock(text[]) to authenticated;
