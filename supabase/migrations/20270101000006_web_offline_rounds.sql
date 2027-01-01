-- Rounds played offline on the web are uploaded through app_upload_round, like the phone app's. Record them as
-- 'web_offline' so usage numbers do not count them as phone app use. The same daily ceiling covers both.
-- Rules: ../jambprep-design/offline-web/SPEC.md.
--
-- Only two lines of the function change, so it is edited in place rather than copied out again.
do $migration$
declare
  v_def text := pg_get_functiondef('public.app_upload_round(jsonb)'::regprocedure);
  v_new text;
begin
  v_new := replace(v_def, $$config ->> 'source' = 'app' and submitted_at$$, $$config ->> 'source' in ('app', 'web_offline') and submitted_at$$);
  v_new := replace(v_new, $$'source', 'app'$$, $$'source', case when p_round ->> 'source' = 'web' then 'web_offline' else 'app' end$$);
  if v_new = v_def or position('web_offline' in v_new) = 0 then
    raise exception 'app_upload_round is not as expected; nothing changed';
  end if;
  execute v_new;
end;
$migration$;
