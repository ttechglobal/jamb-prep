-- Premium: a year of access, paid for by hand until payments are taken in the app.
--
-- A student pays over WhatsApp and the admin marks the account. That one action records the payment (so
-- the ambassador's 20% still counts) and sets premium_until one year on. Renewing before it ends adds a
-- year to the end date, so nobody loses days by paying early.
--
-- premium_until is readable by the student (profiles_own_read already covers their own row), so the app
-- can show "Premium until ..." without a new policy. Nothing here can be written from the app.

alter table public.profiles add column premium_until timestamptz;
create index profiles_premium_idx on public.profiles (premium_until) where premium_until is not null;

create function public.admin_grant_premium(p_user uuid, p_amount_kobo int default 120000, p_note text default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
begin
  if p_amount_kobo is null or p_amount_kobo <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'not_found' using errcode = 'P0001'; end if;

  insert into public.payments (user_id, amount_kobo, note)
  values (p_user, p_amount_kobo, coalesce(nullif(trim(p_note), ''), 'Premium, 1 year (recorded by admin)'));

  update public.profiles
  set premium_until = greatest(coalesce(premium_until, now()), now()) + interval '1 year'
  where id = p_user
  returning premium_until into v_until;
  return v_until;
end;
$$;

-- Ends premium now. The payment stays on record; this is for a mistake, not a refund.
create function public.admin_revoke_premium(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set premium_until = null where id = p_user
$$;

revoke all on function public.admin_grant_premium(uuid, int, text), public.admin_revoke_premium(uuid) from public, anon, authenticated;
grant execute on function public.admin_grant_premium(uuid, int, text), public.admin_revoke_premium(uuid) to service_role;
