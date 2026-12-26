-- The monthly mock board: each entry may name the course the student wants to study.
-- Rules: ../jambprep-design/monthly-mock/SPEC.md. Additive only: the running site keeps working before and after.

alter table public.quiz_attempts add column course text;

-- Kept apart from quiz_start so that starting a mock never depends on this.
create function public.quiz_set_course(p_code text, p_course text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v public.quizzes := private.find_quiz(p_code);
begin
  update public.quiz_attempts
  set course = nullif(left(trim(regexp_replace(coalesce(p_course, ''), '\s+', ' ', 'g')), 60), '')
  where quiz_id = v.id and user_id = v_user and submitted_at is null;
end;
$$;

revoke all on function public.quiz_set_course(text, text) from public, anon, authenticated;
grant execute on function public.quiz_set_course(text, text) to authenticated;

-- As before (20261216000002), with the course.
create or replace function public.quiz_leaderboard(p_code text, p_subject text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.quizzes := private.find_quiz(p_code);
begin
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', r.rank, 'name', private.leaderboard_name(r.name), 'course', r.course, 'correct', r.correct, 'total', r.total,
      'score', r.score, 'me', r.user_id is not distinct from auth.uid()
    ) order by r.rank), '[]'::jsonb)
    from (
      select user_id, name, course, correct, total, score,
        rank() over (order by coalesce(score, correct::numeric / total) desc, duration_sec) as rank
      from public.quiz_attempts
      where quiz_id = v.id and submitted_at is not null and (p_subject is null or sitting in (p_subject, ''))
      order by rank
      limit 50
    ) r
  );
end;
$$;
