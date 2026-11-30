-- Premium is now N1,500 for six months (was N1,200 for a year), and an ambassador can ask for a payout
-- once their balance reaches N1,000. The ambassador's 20% of N1,500 is N300.

create or replace function public.admin_grant_premium(p_user uuid, p_amount_kobo int default 150000, p_note text default null)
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
  values (p_user, p_amount_kobo, coalesce(nullif(trim(p_note), ''), 'Premium, 6 months (recorded by admin)'));

  -- Paying again before it ends adds six months to the end date, so nobody loses days by paying early.
  update public.profiles
  set premium_until = greatest(coalesce(premium_until, now()), now()) + interval '6 months'
  where id = p_user
  returning premium_until into v_until;
  return v_until;
end;
$$;

create or replace function public.ambassador_request_payout(p_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_available bigint;
begin
  perform 1 from public.ambassadors where id = p_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if exists (select 1 from public.payout_requests where ambassador_id = p_id and status = 'requested') then
    raise exception 'already_requested' using errcode = 'P0001';
  end if;
  v_available := private.ambassador_earned(p_id) - coalesce((select sum(amount_kobo) from public.payout_requests where ambassador_id = p_id), 0);
  if v_available < 100000 then raise exception 'below_minimum' using errcode = 'P0001'; end if;
  insert into public.payout_requests (ambassador_id, amount_kobo) values (p_id, v_available);
  return v_available;
end;
$$;
