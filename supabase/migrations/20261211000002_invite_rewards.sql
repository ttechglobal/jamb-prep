-- Invite rewards: a student shares a code, earns points when friends practise and subscribe, and redeems
-- points for airtime or data that the admin pays by hand. Rules in ../jambprep-design/rewards/SPEC.md.
--
--   friend finishes a first round as a signed-in student   inviter +10, friend +50 (once each)
--   friend subscribes (a payment is recorded for them)      inviter +200 (once per friend)
--   1,000 points = N500; redeem in steps of 1,000
--
-- Points live in an append-only list, so a balance is always the sum and a refund is just another row.
-- Students reach all of it through my_rewards() and redeem_points(); the tables have no policies.

alter table public.profiles add column invite_code text unique;
alter table public.profiles add column invited_by uuid references auth.users (id) on delete set null;
create index profiles_invited_by_idx on public.profiles (invited_by) where invited_by is not null;

create table public.reward_points (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  points int not null check (points <> 0),
  reason text not null check (reason in ('friend_practised', 'friend_subscribed', 'joined_with_code', 'redeemed', 'refunded')),
  friend_id uuid references auth.users (id) on delete set null,
  redemption_id uuid,
  created_at timestamptz not null default now()
);
create index reward_points_user_idx on public.reward_points (user_id);
-- A friend earns the inviter each reward once, and a student gets the joining bonus once.
create unique index reward_points_friend_once on public.reward_points (user_id, reason, friend_id) where friend_id is not null;
create unique index reward_points_joined_once on public.reward_points (user_id) where reason = 'joined_with_code';
alter table public.reward_points enable row level security;

create table public.reward_redemptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('airtime', 'data')),
  network text not null check (network in ('mtn', 'airtel', 'glo', '9mobile')),
  phone text not null check (phone ~ '^0[789][01][0-9]{8}$'),
  points int not null check (points > 0 and points % 1000 = 0),
  naira int not null check (naira > 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index reward_redemptions_user_idx on public.reward_redemptions (user_id, created_at desc);
create index reward_redemptions_pending_idx on public.reward_redemptions (created_at) where status = 'pending';
alter table public.reward_redemptions enable row level security;

revoke all on public.reward_points, public.reward_redemptions from anon, authenticated;
grant select, insert, update, delete on public.reward_points, public.reward_redemptions to service_role;

-- Codes ---------------------------------------------------------------------------

-- Same six characters as ambassador codes, and never one an ambassador already has.
create function private.new_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.ambassadors where code = v_code)
          and not exists (select 1 from public.profiles where invite_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- An ambassador's code wins. Otherwise a student's code makes that student the inviter. Never the student's own
-- code, and the first valid code is kept.
create or replace function private.attribute_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'referral_code', ''), '[^A-Za-z0-9]', '', 'g'));
  v_ambassador uuid;
  v_student uuid;
begin
  if length(v_code) <> 6 then return new; end if;
  select id into v_ambassador from public.ambassadors where code = v_code;
  if v_ambassador is not null then
    update public.profiles
    set referral_code_used = v_code, referred_by = v_ambassador
    where id = new.id and referred_by is null and invited_by is null;
    return new;
  end if;
  select id into v_student from public.profiles where invite_code = v_code and id <> new.id;
  if v_student is not null then
    update public.profiles
    set referral_code_used = v_code, invited_by = v_student
    where id = new.id and referred_by is null and invited_by is null;
  end if;
  return new;
end;
$$;

-- The sign-up form and the referral page: the first name behind a code, ambassador or student, or null.
create or replace function public.referral_owner(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  with c as (select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as code)
  select coalesce(
    (select split_part(trim(a.name), ' ', 1) from public.ambassadors a, c where a.code = c.code),
    (select nullif(split_part(trim(p.display_name), ' ', 1), '') from public.profiles p, c where p.invite_code = c.code)
  )
$$;

-- Earning -------------------------------------------------------------------------

-- A friend's first finished round, as a signed-in student, pays the inviter 10 and the friend 50.
create function private.reward_first_round()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inviter uuid;
begin
  if new.status <> 'submitted' or old.status = 'submitted' or coalesce(new.answered_count, 0) < 1 then return new; end if;
  if exists (select 1 from auth.users u where u.id = new.user_id and u.is_anonymous) then return new; end if;
  select invited_by into v_inviter from public.profiles where id = new.user_id;
  if v_inviter is null or v_inviter = new.user_id then return new; end if;
  insert into public.reward_points (user_id, points, reason, friend_id) values (v_inviter, 10, 'friend_practised', new.user_id)
  on conflict (user_id, reason, friend_id) where friend_id is not null do nothing;
  insert into public.reward_points (user_id, points, reason) values (new.user_id, 50, 'joined_with_code')
  on conflict (user_id) where reason = 'joined_with_code' do nothing;
  return new;
end;
$$;

create trigger reward_first_round after update of status on public.practice_sessions
  for each row execute function private.reward_first_round();

-- A recorded payment (the admin grants Premium by hand) pays the inviter 200, once per friend.
create function private.reward_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inviter uuid;
begin
  select invited_by into v_inviter from public.profiles where id = new.user_id;
  if v_inviter is null or v_inviter = new.user_id then return new; end if;
  insert into public.reward_points (user_id, points, reason, friend_id) values (v_inviter, 200, 'friend_subscribed', new.user_id)
  on conflict (user_id, reason, friend_id) where friend_id is not null do nothing;
  return new;
end;
$$;

create trigger reward_payment after insert on public.payments
  for each row execute function private.reward_payment();

-- The student's side ----------------------------------------------------------------

create function public.my_rewards()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_code text;
begin
  if v_me is null or exists (select 1 from auth.users u where u.id = v_me and u.is_anonymous) then
    raise exception 'sign_in' using errcode = 'P0001';
  end if;
  select invite_code into v_code from public.profiles where id = v_me;
  if v_code is null then
    update public.profiles set invite_code = private.new_invite_code() where id = v_me and invite_code is null;
    select invite_code into v_code from public.profiles where id = v_me;
  end if;
  return jsonb_build_object(
    'code', v_code,
    'points', coalesce((select sum(points) from public.reward_points where user_id = v_me), 0),
    'joined_bonus', exists (select 1 from public.reward_points where user_id = v_me and reason = 'joined_with_code'),
    'invited_by_friend', exists (select 1 from public.profiles where id = v_me and invited_by is not null),
    'friends', coalesce((
      select jsonb_agg(f order by f.at desc) from (
        select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'A friend') as name,
               p.created_at as at,
               case when exists (select 1 from public.reward_points r where r.user_id = v_me and r.friend_id = p.id and r.reason = 'friend_subscribed') then 'subscribed'
                    when exists (select 1 from public.reward_points r where r.user_id = v_me and r.friend_id = p.id and r.reason = 'friend_practised') then 'practised'
                    else 'joined' end as status,
               coalesce((select sum(r.points) from public.reward_points r where r.user_id = v_me and r.friend_id = p.id), 0) as points
        from public.profiles p join auth.users u on u.id = p.id
        where p.invited_by = v_me and not u.is_anonymous
      ) f
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'network', x.network, 'phone', x.phone, 'naira', x.naira, 'status', x.status, 'at', x.created_at) order by x.created_at desc)
      from (select * from public.reward_redemptions where user_id = v_me order by created_at desc limit 10) x
    ), '[]'::jsonb)
  );
end;
$$;

-- Spends points. Steps of 1,000 points, N500 each. The row lock makes two taps at once safe.
create function public.redeem_points(p_kind text, p_network text, p_phone text, p_units int)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g');
  v_points int;
  v_balance int;
  v_id uuid;
begin
  if v_me is null or exists (select 1 from auth.users u where u.id = v_me and u.is_anonymous) then
    raise exception 'sign_in' using errcode = 'P0001';
  end if;
  if p_kind not in ('airtime', 'data') or p_network not in ('mtn', 'airtel', 'glo', '9mobile') or coalesce(p_units, 0) not between 1 and 20 then
    raise exception 'invalid_request' using errcode = 'P0001';
  end if;
  if v_phone like '+234%' then v_phone := '0' || substr(v_phone, 5); elsif v_phone like '234%' then v_phone := '0' || substr(v_phone, 4); end if;
  if v_phone !~ '^0[789][01][0-9]{8}$' then raise exception 'invalid_phone' using errcode = 'P0001'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 7));
  v_points := p_units * 1000;
  select coalesce(sum(points), 0) into v_balance from public.reward_points where user_id = v_me;
  if v_balance < v_points then raise exception 'not_enough_points' using errcode = 'P0001'; end if;
  if (select count(*) from public.reward_redemptions where user_id = v_me and status = 'pending') >= 3 then
    raise exception 'too_many_pending' using errcode = 'P0001';
  end if;

  insert into public.reward_redemptions (user_id, kind, network, phone, points, naira)
  values (v_me, p_kind, p_network, v_phone, v_points, p_units * 500)
  returning id into v_id;
  insert into public.reward_points (user_id, points, reason, redemption_id) values (v_me, -v_points, 'redeemed', v_id);
  return v_id;
end;
$$;

-- The admin's side --------------------------------------------------------------------

create function public.admin_rewards_page()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pending', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(nullif(trim(p.display_name), ''), 'Student'), 'kind', x.kind, 'network', x.network,
                                          'phone', x.phone, 'naira', x.naira, 'points', x.points, 'at', x.created_at) order by x.created_at)
      from public.reward_redemptions x left join public.profiles p on p.id = x.user_id where x.status = 'pending'
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(nullif(trim(p.display_name), ''), 'Student'), 'kind', x.kind, 'network', x.network,
                                          'phone', x.phone, 'naira', x.naira, 'status', x.status, 'at', x.resolved_at) order by x.resolved_at desc)
      from (select * from public.reward_redemptions where status <> 'pending' order by resolved_at desc limit 20) x
      left join public.profiles p on p.id = x.user_id
    ), '[]'::jsonb),
    'paid_naira', coalesce((select sum(naira) from public.reward_redemptions where status = 'paid'), 0),
    'points_held', coalesce((select sum(points) from public.reward_points), 0),
    'inviters', (select count(distinct invited_by) from public.profiles where invited_by is not null),
    'friends', (select count(*) from public.profiles where invited_by is not null)
  );
$$;

-- Marks a request paid, or turns it down and gives the points back. Only a pending request can change.
create function public.admin_resolve_redemption(p_id uuid, p_status text, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.reward_redemptions;
begin
  if p_status not in ('paid', 'rejected') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  update public.reward_redemptions
  set status = p_status, note = nullif(trim(coalesce(p_note, '')), ''), resolved_at = now()
  where id = p_id and status = 'pending'
  returning * into v_row;
  if v_row.id is null then return false; end if;
  if p_status = 'rejected' then
    insert into public.reward_points (user_id, points, reason, redemption_id) values (v_row.user_id, v_row.points, 'refunded', v_row.id);
  end if;
  return true;
end;
$$;

revoke all on function private.new_invite_code(), private.reward_first_round(), private.reward_payment() from public, anon, authenticated;
revoke all on function public.my_rewards(), public.redeem_points(text, text, text, int) from public, anon;
grant execute on function public.my_rewards(), public.redeem_points(text, text, text, int) to authenticated, service_role;
revoke all on function public.admin_rewards_page(), public.admin_resolve_redemption(uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_rewards_page(), public.admin_resolve_redemption(uuid, text, text) to service_role;
