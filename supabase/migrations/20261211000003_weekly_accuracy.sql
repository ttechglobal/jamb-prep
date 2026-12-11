-- Six weeks of accuracy for one subject: the line at the top of the one-subject progress page.
-- Weeks are rolling 7-day blocks ending today (Lagos), oldest first, so the last block matches the "7 days" view.

create function public.get_my_weekly(p_subject text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.require_user();
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  return coalesce((
    with mine as (
      select (a.answered_at at time zone 'Africa/Lagos')::date as day, a.is_correct
      from public.practice_answers a
      join public.questions q on q.id = a.question_id
      where a.user_id = v_user
        and q.subject_id::text = p_subject
        and a.answered_at >= (v_today - 41)::timestamp at time zone 'Africa/Lagos'
        and a.is_correct is not null
    )
    select jsonb_agg(jsonb_build_object(
      'answered', (select count(*) from mine where day > v_today - 7 * (k + 1) and day <= v_today - 7 * k),
      'correct', (select count(*) from mine where day > v_today - 7 * (k + 1) and day <= v_today - 7 * k and is_correct)
    ) order by k desc)
    from generate_series(0, 5) as k
  ), '[]'::jsonb);
end;
$$;

grant execute on function public.get_my_weekly(text) to authenticated;
