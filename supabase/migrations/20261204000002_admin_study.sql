-- Admin: what people are studying, by subject and topic.
-- Practice comes from answered questions. Read comes from lesson opens and finishes, listed by lesson id; the
-- admin page puts the names on them, because the lessons themselves live in EXL Learn.
create function public.admin_study(p_days int default 14)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with since as (
    select ((now() at time zone 'Africa/Lagos')::date - (least(greatest(coalesce(p_days, 14), 1), 365) - 1))::timestamp
             at time zone 'Africa/Lagos' as t
  ),
  answers as materialized (
    select q.subject_id, q.topic_id, a.user_id, a.is_correct
    from public.practice_answers a
    join public.questions q on q.id = a.question_id, since
    where a.answered_at >= since.t
  ),
  opened as (
    select e.props ->> 'lesson' as lesson, count(*) as opens, count(distinct e.visitor_id) as openers
    from public.events e, since
    where e.at >= since.t and e.name = 'lesson_open' and e.props ->> 'lesson' is not null
    group by 1
  ),
  finished as (
    select r.lesson_id::text as lesson, count(*) as finished
    from public.read_completions r, since
    where r.completed_at >= since.t
    group by 1
  )
  select jsonb_build_object(
    'subjects', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.answers desc) from (
        select s.id, s.name, count(*) as answers, count(distinct a.user_id) as people,
               count(a.is_correct) as marked, count(*) filter (where a.is_correct) as correct
        from answers a join public.subjects s on s.id = a.subject_id
        group by s.id, s.name
      ) x
    ), '[]'::jsonb),
    'topics', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.people desc, x.answers desc) from (
        select t.id, t.name, s.name as subject, count(*) as answers, count(distinct a.user_id) as people,
               count(a.is_correct) as marked, count(*) filter (where a.is_correct) as correct
        from answers a
        join public.topics t on t.id = a.topic_id
        join public.subjects s on s.id = t.subject_id
        group by t.id, t.name, s.name
        order by people desc, answers desc
        limit 40
      ) x
    ), '[]'::jsonb),
    'lessons', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.openers desc, x.finished desc) from (
        select coalesce(o.lesson, f.lesson) as lesson, coalesce(o.opens, 0) as opens,
               coalesce(o.openers, 0) as openers, coalesce(f.finished, 0) as finished
        from opened o full join finished f on f.lesson = o.lesson
      ) x
    ), '[]'::jsonb)
  )
$$;

revoke all on function public.admin_study(int) from public, anon, authenticated;
grant execute on function public.admin_study(int) to service_role;
