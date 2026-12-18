-- Email: who has asked not to get practice emails, what has been sent, and who the practice email goes to.
-- Reached only from the server with the secret key (service_role); students' browsers have no access.

-- Someone here gets no practice emails. Sign-up, password and payment emails are not affected.
create table public.email_optouts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.email_optouts enable row level security;

-- Every email sent to a student, so the practice email stays rare and the welcome email goes out once.
create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('welcome', 'practice')),
  sent_at timestamptz not null default now()
);
create index email_log_user_kind on public.email_log (user_id, kind, sent_at desc);
create unique index email_log_one_welcome on public.email_log (user_id) where kind = 'welcome';
alter table public.email_log enable row level security;

-- The owner can pause practice emails without a deploy, like the push reminders.
alter table public.app_settings add column emails_enabled boolean not null default true;

-- Students the practice email may go to today. A phone sign-in has no inbox, so it is never listed. Nobody is listed who
-- has practised today, has opted out, got a practice email in the last 3 days, or has been away for over 30 days
-- (a brand-new account that never practised is listed for its first 14 days).
create function public.email_audience(p_limit int default 100)
returns table (user_id uuid, email text, first_name text, streak int, target int, days_away int)
language sql
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Africa/Lagos')::date as d)
  select
    u.id,
    u.email::text,
    nullif(split_part(trim(pr.display_name), ' ', 1), ''),
    case when pp.last_practice_day >= (select d from today) - 1 then pp.current_streak else 0 end,
    (select sum(ss.target_score)::int from public.student_subjects ss where ss.user_id = u.id),
    case when pp.last_practice_day is null then null else (select d from today) - pp.last_practice_day end
  from auth.users u
  left join public.profiles pr on pr.id = u.id
  left join public.player_progress pp on pp.user_id = u.id
  where u.email is not null
    and u.email not like '%@phone.jambprep.invalid'
    and coalesce(u.is_anonymous, false) = false
    and not exists (select 1 from public.email_optouts o where o.user_id = u.id)
    and not exists (
      select 1 from public.email_log l
      where l.user_id = u.id and l.kind = 'practice' and l.sent_at > now() - interval '3 days'
    )
    and coalesce(pp.last_practice_day, date '-infinity') <> (select d from today)
    and (
      pp.last_practice_day >= (select d from today) - 30
      or (pp.last_practice_day is null and u.created_at > now() - interval '14 days')
    )
  order by pp.last_practice_day desc nulls last, u.created_at desc
  limit least(greatest(coalesce(p_limit, 100), 1), 1000);
$$;

grant select, insert, update, delete on public.email_optouts, public.email_log to service_role;
grant execute on function public.email_audience(int) to service_role;
