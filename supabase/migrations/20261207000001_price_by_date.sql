-- The price of Premium changes by date: N1,500 until 31 December 2026, 11:59pm Lagos time, then N2,500.
-- Only the default used when the admin gives no amount. The ambassador still earns 20% of what was paid.
-- The app holds the same rule in lib/premium.ts.

create or replace function public.admin_grant_premium(p_user uuid, p_amount_kobo int default null, p_note text default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_until timestamptz;
  v_amount int := coalesce(p_amount_kobo, case when now() < timestamptz '2027-01-01 00:00:00+01' then 150000 else 250000 end);
begin
  if v_amount <= 0 then raise exception 'invalid_amount' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'not_found' using errcode = 'P0001'; end if;

  insert into public.payments (user_id, amount_kobo, note)
  values (p_user, v_amount, coalesce(nullif(trim(p_note), ''), 'Premium, 6 months (recorded by admin)'));

  update public.profiles
  set premium_until = greatest(coalesce(premium_until, now()), now()) + interval '6 months'
  where id = p_user
  returning premium_until into v_until;
  return v_until;
end;
$$;
