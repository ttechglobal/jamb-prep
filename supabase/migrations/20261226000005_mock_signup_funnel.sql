-- How guests get from a mock result to an account: who was offered one, who tapped, who tried, and why it failed.
-- Rules: ../jambprep-design/monthly-mock/SPEC.md. Additive only: the running site keeps working before and after.
-- Numbered before 20261227000001 (the January mock rule) so that either can be applied first.

create or replace function public.track_event(p_visitor text, p_name text, p_props jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_name not in ('landing_view', 'start_click', 'register_view', 'register_submitted', 'onboarding_done', 'read_view', 'lesson_open', 'lesson_stop', 'subscribe_tap', 'section_view', 'install_step', 'reminder_ask', 'invite_shared', 'mock_signup') then
    return;
  end if;
  if length(coalesce(p_visitor, '')) not between 8 and 64 then
    return;
  end if;
  insert into public.events (visitor_id, user_id, name, props)
  values (
    p_visitor,
    auth.uid(),
    p_name,
    case when p_props is not null and jsonb_typeof(p_props) = 'object' and length(p_props::text) <= 500 then p_props else '{}'::jsonb end
  );
end;
$$;

-- Admin, Mock page. People, not taps: each step counts a person once. Reasons count every failed try.
create function public.admin_mock_signup()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with e as (
    select props ->> 'code' as code, props ->> 'step' as step, props ->> 'reason' as reason,
      coalesce(user_id::text, visitor_id) as who
    from public.events
    where name = 'mock_signup' and props ->> 'code' is not null
  )
  select jsonb_build_object('mocks', coalesce((
    select jsonb_object_agg(c.code, jsonb_build_object(
      'shown', (select count(distinct who) from e where e.code = c.code and step = 'shown'),
      'seen', (select count(distinct who) from e where e.code = c.code and step = 'seen'),
      'tapped', (select count(distinct who) from e where e.code = c.code and step = 'tapped'),
      'tried', (select count(distinct who) from e where e.code = c.code and step = 'tried'),
      'done', (select count(distinct who) from e where e.code = c.code and step = 'done'),
      'signIn', (select count(distinct who) from e where e.code = c.code and step = 'sign_in'),
      'reasons', coalesce((
        select jsonb_agg(jsonb_build_object('reason', r.reason, 'times', r.times) order by r.times desc, r.reason)
        from (select reason, count(*)::int as times from e where e.code = c.code and step = 'failed' and reason is not null group by reason) r
      ), '[]'::jsonb)
    ))
    from (select distinct code from e) c
  ), '{}'::jsonb));
$$;

revoke all on function public.admin_mock_signup() from public, anon, authenticated;
grant execute on function public.admin_mock_signup() to service_role;
