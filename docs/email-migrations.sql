
create table public.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  login text not null,
  contact text not null,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);

create unique index password_reset_requests_one_open on public.password_reset_requests (login) where status = 'open';
create index password_reset_requests_status on public.password_reset_requests (status, created_at desc);

alter table public.password_reset_requests enable row level security;
grant select, insert, update, delete on public.password_reset_requests to service_role;

create table public.email_optouts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
alter table public.email_optouts enable row level security;

create table public.email_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('welcome', 'practice')),
  sent_at timestamptz not null default now()
);
create index email_log_user_kind on public.email_log (user_id, kind, sent_at desc);
create unique index email_log_one_welcome on public.email_log (user_id) where kind = 'welcome';
alter table public.email_log enable row level security;

alter table public.app_settings add column emails_enabled boolean not null default true;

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

create table public.ambassador_password_resets (
  token_hash text primary key,
  ambassador_id uuid not null references public.ambassadors (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  used_at timestamptz
);
create index ambassador_password_resets_amb on public.ambassador_password_resets (ambassador_id, created_at desc);
alter table public.ambassador_password_resets enable row level security;

create function public.ambassador_reset_password(p_token_hash text, p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amb uuid;
begin
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password' using errcode = 'P0001'; end if;
  update public.ambassador_password_resets
     set used_at = now()
   where token_hash = p_token_hash and used_at is null and expires_at > now()
  returning ambassador_id into v_amb;
  if v_amb is null then return false; end if;
  update public.ambassadors set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf')) where id = v_amb;
  update public.ambassador_password_resets set used_at = now() where ambassador_id = v_amb and used_at is null;
  delete from public.ambassador_attempts where email = (select email from public.ambassadors where id = v_amb);
  return true;
end;
$$;

revoke execute on function public.ambassador_reset_password(text, text) from public, anon, authenticated;
grant select, insert, update, delete on public.ambassador_password_resets to service_role;
grant execute on function public.ambassador_reset_password(text, text) to service_role;
