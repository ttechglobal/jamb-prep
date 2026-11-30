-- Premium is N1,500 for six months. The ambassador's 20% of that is N300. The payout minimum stays N1,000.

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

  update public.profiles
  set premium_until = greatest(coalesce(premium_until, now()), now()) + interval '6 months'
  where id = p_user
  returning premium_until into v_until;
  return v_until;
end;
$$;
