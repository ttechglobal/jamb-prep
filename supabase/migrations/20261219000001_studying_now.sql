-- "Studying now": how many students are in the app right now.
-- Replaces the "studied today" count (20261218000005), which is dropped here.
-- Each student's app says hello at most once every 30 minutes while it is open. That is one small row per student,
-- rewritten in place, so the table never grows past the number of students. Someone counts as "now"
-- if they said hello in the last 45 minutes.

drop function if exists public.studied_today();
drop table if exists public.studied_today_cache;
drop index if exists public.practice_sessions_started_idx;

create table public.app_presence (
  user_id uuid primary key references auth.users (id) on delete cascade,
  seen_at timestamptz not null default now()
);
alter table public.app_presence enable row level security;
create index app_presence_seen_idx on public.app_presence (seen_at desc);

-- Says hello and returns how many students are here now (the caller included).
create function public.presence_ping()
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'account_required';
  end if;
  insert into public.app_presence (user_id, seen_at) values (auth.uid(), now())
  on conflict (user_id) do update set seen_at = excluded.seen_at;
  return (select count(*)::int from public.app_presence where seen_at > now() - interval '45 minutes');
end;
$$;

grant execute on function public.presence_ping() to authenticated;
