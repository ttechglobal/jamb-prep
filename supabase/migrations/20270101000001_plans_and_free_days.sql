-- 1 Jan 2027. Two plans (2 months and 6 months), 3 free Premium days for every new account, and a truer
-- "studying now" count. Rules: ../jambprep-design/README.md.

-- Free days -----------------------------------------------------------------------

-- When a new account's free days end. While premium_until still equals it, nothing has been paid.
alter table public.profiles add column trial_until timestamptz;

-- Starts the free days the moment a real, confirmed account first exists: a sign-up, or a guest becoming an account.
-- Existing accounts are left alone, and an account gets them once. It never stops a sign-up.
create function private.start_free_days()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.is_anonymous, false) or new.email_confirmed_at is null then return new; end if;
  if tg_op = 'UPDATE' then
    if not coalesce(old.is_anonymous, false) and old.email_confirmed_at is not null then return new; end if;
  end if;
  update public.profiles
  set trial_until = now() + interval '3 days', premium_until = now() + interval '3 days'
  where id = new.id and trial_until is null and premium_until is null;
  return new;
end;
$$;
revoke all on function private.start_free_days() from public, anon, authenticated;

-- Named to run after on_auth_user_created, which makes the profile.
create trigger on_auth_user_free_days after insert or update of email_confirmed_at, is_anonymous on auth.users
  for each row execute function private.start_free_days();

-- Plans ---------------------------------------------------------------------------

-- As 20261231000001, with the number of months. The app holds the same prices in lib/premium.ts.
drop function public.admin_grant_premium(uuid, int, text);

create function public.admin_grant_premium(p_user uuid, p_amount_kobo int default null, p_note text default null, p_months int default 6)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
  v_amount int := coalesce(p_amount_kobo, case when p_months = 2 or now() < timestamptz '2027-01-04 00:00:00+01' then 150000 else 250000 end);
begin
  if v_amount <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if p_months is null or p_months not in (2, 6) then raise exception 'invalid_plan' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'not_found' using errcode = 'P0001'; end if;

  insert into public.payments (user_id, amount_kobo, note)
  values (p_user, v_amount, coalesce(nullif(trim(p_note), ''), format('Premium, %s months (recorded by admin)', p_months)));

  update public.profiles
  set premium_until = greatest(coalesce(premium_until, now()), now()) + make_interval(months => p_months)
  where id = p_user
  returning premium_until into v_until;
  return v_until;
end;
$$;
revoke all on function public.admin_grant_premium(uuid, int, text, int) from public, anon, authenticated;
grant execute on function public.admin_grant_premium(uuid, int, text, int) to service_role;

-- Studying now --------------------------------------------------------------------

-- A student now counts for 15 minutes after their last hello (was 45). The app says hello every 10 minutes while on screen.
create or replace function public.presence_ping()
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
  return (select count(*)::int from public.app_presence where seen_at > now() - interval '15 minutes');
end;
$$;
