-- What students ask on /ask, without who asked (../jambprep-design/ask/SPEC.md).
-- One row per different question with a count, and never more than 3,000 rows (about 1 MB).

create table public.ask_questions (
  question text primary key,
  answered boolean not null,
  times int not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);

alter table public.ask_questions enable row level security;
-- No policies: written only through note_question, read only by the admin.
revoke all on public.ask_questions from anon, authenticated;
grant select, delete on public.ask_questions to service_role;

create function public.note_question(p_question text, p_answered boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  q text := left(btrim(regexp_replace(lower(p_question), '\s+', ' ', 'g'), ' ?.!'), 200);
begin
  -- Contact details are never kept.
  q := regexp_replace(q, '[^ ]+@[^ ]+', '[email]', 'g');
  q := regexp_replace(q, '\+?[0-9][0-9 -]{6,}[0-9]', '[number]', 'g');
  if q is null or length(q) < 8 then return; end if;

  update public.ask_questions set times = times + 1, answered = p_answered, last_at = now() where question = q;
  if found then return; end if;
  if (select count(*) from public.ask_questions) >= 3000 then return; end if;
  insert into public.ask_questions (question, answered) values (q, coalesce(p_answered, false)) on conflict do nothing;
end;
$$;

revoke execute on function public.note_question(text, boolean) from public;
grant execute on function public.note_question(text, boolean) to anon, authenticated, service_role;
