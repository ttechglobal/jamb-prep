-- Monthly mock, third round: the month's ranking (average of the mocks sat), a student's own mocks, and keeping a
-- guest's mock when they sign in to an account. Rules: ../jambprep-design/monthly-mock/SPEC.md. Additive only.

-- A paper left open past its time is marked before it is counted, so leaving a bad one unsubmitted hides nothing.
create function private.close_expired_mocks(p_user uuid default null)
returns void
language sql
volatile
set search_path = ''
as $$
  select private.close_quiz_attempt(a.id)
  from public.quiz_attempts a
  join public.quizzes z on z.id = a.quiz_id and z.open_to_all
  where a.submitted_at is null and a.deadline_at < now() and (p_user is null or a.user_id = p_user);
$$;

-- p_month is 'YYYY-MM' (Lagos). A student's score is the average of the mocks they sat that month; a mock not sat
-- does not count as zero. Ties: less time on average.
create function public.mock_month(p_month text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  perform private.close_expired_mocks();

  with mocks as (
    select id, code, title, opens_at, closes_at from public.quizzes
    where open_to_all and to_char(opens_at at time zone 'Africa/Lagos', 'YYYY-MM') = p_month
  ),
  sat as (
    select a.user_id, a.name, a.course, a.score, a.duration_sec, a.started_at
    from public.quiz_attempts a join mocks m on m.id = a.quiz_id
    where a.submitted_at is not null and a.score is not null
  ),
  each as (
    select user_id,
      (array_agg(name order by started_at desc))[1] as name,
      (array_agg(course order by started_at desc) filter (where course is not null))[1] as course,
      round(avg(score))::int as score,
      avg(duration_sec) as secs,
      count(*)::int as mocks
    from sat group by user_id
  ),
  ranked as (
    select each.*, rank() over (order by score desc, secs)::int as rank from each
  )
  select jsonb_build_object(
    'takers', (select count(*) from ranked),
    'average', (select round(avg(score))::int from ranked),
    'highest', (select max(score) from ranked),
    'mocks', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'title', title, 'opensAt', opens_at, 'closesAt', closes_at) order by opens_at) from mocks), '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rank, 'name', private.leaderboard_name(r.name), 'course', r.course, 'score', r.score,
        'mocks', r.mocks, 'me', r.user_id is not distinct from v_user) order by r.rank, r.name)
      from (select * from ranked order by rank, name limit 50) r
    ), '[]'::jsonb),
    'me', (
      select jsonb_build_object('rank', r.rank, 'name', private.leaderboard_name(r.name), 'course', r.course, 'score', r.score, 'mocks', r.mocks,
        -- Points needed to pass the next student. Null at the top.
        'gap', (select min(o.score) - r.score + 1 from ranked o where o.rank < r.rank))
      from ranked r where r.user_id = v_user
    )
  ) into v_result;
  return v_result;
end;
$$;

-- The signed-in (or guest) student's own mocks, oldest first.
create function public.my_mocks()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
begin
  perform private.close_expired_mocks(v_user);

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', z.code,
      'title', z.title,
      'opensAt', z.opens_at,
      'name', a.name,
      'course', a.course,
      'score', a.score,
      'correct', a.correct,
      'total', a.total,
      'answered', (select count(*) from jsonb_object_keys(a.answers)),
      'durationSec', a.duration_sec,
      'left', a.left_count,
      'rank', 1 + (
        select count(*) from public.quiz_attempts o
        where o.quiz_id = a.quiz_id and o.submitted_at is not null
          and (o.score > a.score or (o.score = a.score and o.duration_sec < a.duration_sec))
      ),
      'finishers', (select count(*) from public.quiz_attempts o where o.quiz_id = a.quiz_id and o.submitted_at is not null),
      'topics', (
        select coalesce(jsonb_agg(jsonb_build_object('subjectId', t.subject_id, 'topic', t.topic, 'correct', t.correct, 'total', t.total)), '[]'::jsonb)
        from (
          select q.subject_id, q.question ->> 'topicName' as topic,
            count(*) filter (where a.answers ->> q.position::text = q.correct_option)::int as correct,
            count(*)::int as total
          from public.quiz_questions q
          where q.quiz_id = a.quiz_id and q.subject_id = any (a.subject_ids) and q.question ->> 'topicName' is not null
          group by 1, 2
          having count(*) >= 2
        ) t
      )
    ) order by z.opens_at)
    from public.quiz_attempts a
    join public.quizzes z on z.id = a.quiz_id and z.open_to_all
    where a.user_id = v_user and a.submitted_at is not null
  ), '[]'::jsonb);
end;
$$;

-- A guest who signs in to an account they already have keeps their mock: the guest asks for a ticket before signing
-- in, and the account hands it back after.
create table private.mock_tickets (
  ticket uuid primary key default gen_random_uuid(),
  guest_id uuid not null unique references auth.users (id) on delete cascade,
  made_at timestamptz not null default now()
);

create function public.mock_ticket()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_ticket uuid;
begin
  if not private.is_guest() or not exists (
    select 1 from public.quiz_attempts a join public.quizzes z on z.id = a.quiz_id and z.open_to_all where a.user_id = v_user
  ) then
    return null;
  end if;
  insert into private.mock_tickets (guest_id) values (v_user)
  on conflict (guest_id) do update set made_at = now()
  returning ticket into v_ticket;
  return v_ticket;
end;
$$;

-- Moves the guest's mocks to this account, except a mock the account has already sat. Returns how many moved.
create function public.mock_claim(p_ticket uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_guest uuid;
  v_moved int;
begin
  if private.is_guest() then
    return 0;
  end if;
  delete from private.mock_tickets where ticket = p_ticket and made_at > now() - interval '1 hour' returning guest_id into v_guest;
  if v_guest is null or not exists (select 1 from auth.users where id = v_guest and is_anonymous) then
    return 0;
  end if;
  update public.quiz_attempts a set user_id = v_user
  where a.user_id = v_guest
    and exists (select 1 from public.quizzes z where z.id = a.quiz_id and z.open_to_all)
    and not exists (select 1 from public.quiz_attempts b where b.quiz_id = a.quiz_id and b.user_id = v_user and b.sitting = a.sitting);
  get diagnostics v_moved = row_count;
  return v_moved;
end;
$$;

revoke all on function private.close_expired_mocks(uuid) from public, anon, authenticated;
revoke all on function public.mock_month(text), public.my_mocks(), public.mock_ticket(), public.mock_claim(uuid) from public, anon, authenticated;
grant execute on function public.mock_month(text) to anon, authenticated;
grant execute on function public.my_mocks(), public.mock_ticket(), public.mock_claim(uuid) to authenticated;
