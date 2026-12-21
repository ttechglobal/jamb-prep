-- Notifications to the phone app. One row per phone, holding its Firebase token: the phone's version of
-- push_subscriptions. Students register and remove their own through functions; only the server reads tokens.

create table public.device_push_tokens (
  token text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null default 'android',
  updated_at timestamptz not null default now()
);

create index device_push_tokens_user_idx on public.device_push_tokens (user_id);

alter table public.device_push_tokens enable row level security;
-- No policies: students reach this table only through the two functions below.

-- A phone has one token. If another account used the same phone before, the token moves to the current student.
create function public.register_push_token(p_token text, p_platform text default 'android')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  if private.is_guest() then
    raise exception 'account_required' using errcode = 'P0001';
  end if;
  if length(coalesce(p_token, '')) not between 20 and 4096 or p_platform is distinct from 'android' then
    raise exception 'invalid_subscription' using errcode = 'P0001';
  end if;

  insert into public.device_push_tokens (token, user_id, platform)
  values (p_token, v_user, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
end;
$$;

create function public.unregister_push_token(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  delete from public.device_push_tokens where token = p_token and user_id = v_user;
end;
$$;

-- Who has the app with notifications on, for the admin's "send now".
create function public.app_audience()
returns table (token text, user_id uuid, full_name text, first_name text, practised_today boolean)
language sql
security definer
set search_path = ''
as $$
  select
    t.token, t.user_id,
    coalesce(nullif(trim(pr.display_name), ''), 'Student'),
    coalesce(nullif(split_part(trim(pr.display_name), ' ', 1), ''), 'Hi'),
    coalesce(pp.last_practice_day = (now() at time zone 'Africa/Lagos')::date, false)
  from public.device_push_tokens t
  left join public.profiles pr on pr.id = t.user_id
  left join public.player_progress pp on pp.user_id = t.user_id;
$$;

revoke execute on function public.register_push_token(text, text), public.unregister_push_token(text), public.app_audience() from public, anon;
grant execute on function public.register_push_token(text, text), public.unregister_push_token(text) to authenticated;
grant execute on function public.app_audience() to service_role;
grant select, delete on public.device_push_tokens to service_role;
