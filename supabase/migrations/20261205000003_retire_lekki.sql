-- JAMB has replaced The Lekki Headmaster. Its questions are retired, not deleted, so practice history
-- stays intact and the mobile app removes them on its next sync. The book keeps its record, closed off
-- at the last year we hold questions for.

update public.work_assignments set to_year = 2026
where to_year is null and work_id in (
  select id from public.prescribed_works where title = 'The Lekki Headmaster' and author = 'Kabir Alabi Garba'
);

update public.questions set status = 'retired'
where status <> 'retired' and work_id in (
  select id from public.prescribed_works where title = 'The Lekki Headmaster' and author = 'Kabir Alabi Garba'
);
