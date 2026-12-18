-- "Studied today": how many students practised today, overall and per subject.
-- Counted from practice sessions that already exist, so nothing new is written while a student studies.
-- The answer is worked out at most once every 10 minutes for everyone and kept in one row;
-- every student's app reads that row. Days run on Nigerian time.

create index if not exists practice_sessions_started_idx on public.practice_sessions (started_at desc);

create table public.studied_today_cache (
  id boolean primary key default true check (id),
  computed_at timestamptz not null,
  data jsonb not null
);
alter table public.studied_today_cache enable row level security;

create function public.studied_today()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.studied_today_cache;
  v_day timestamptz := ((now() at time zone 'Africa/Lagos')::date::timestamp) at time zone 'Africa/Lagos';
  v_data jsonb;
begin
  select * into v_row from public.studied_today_cache;
  if found and v_row.computed_at > now() - interval '10 minutes' then
    return v_row.data;
  end if;

  select jsonb_build_object(
    'today', (select count(distinct user_id) from public.practice_sessions where started_at >= v_day),
    'week', (select count(distinct user_id) from public.practice_sessions where started_at >= v_day - interval '6 days'),
    'subjects', coalesce((
      select jsonb_object_agg(subject_id, n) from (
        select q.subject_id, count(distinct s.user_id) as n
        from public.practice_sessions s
        join public.practice_session_questions q on q.session_id = s.id
        where s.started_at >= v_day
        group by q.subject_id
      ) x
    ), '{}'::jsonb)
  ) into v_data;

  insert into public.studied_today_cache (id, computed_at, data) values (true, now(), v_data)
  on conflict (id) do update set computed_at = excluded.computed_at, data = excluded.data;
  return v_data;
end;
$$;

grant execute on function public.studied_today() to authenticated;
