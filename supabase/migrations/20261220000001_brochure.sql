-- Our copy of the JAMB brochure, universities only (../jambprep-design/ask/SPEC.md).
-- Not used: the brochure is served as plain files (public/brochure) to spare the database. Anyone may read it: it is public information.

create table public.brochure_schools (
  id int primary key,
  name text not null,
  state text not null default ''
);

create table public.brochure_courses (
  school_id int not null references public.brochure_schools (id) on delete cascade,
  id int not null,
  course text not null,
  utme_subjects text not null default '',
  olevel text not null default '',
  direct_entry text not null default '',
  remarks text not null default '',
  -- When JAMB last changed the record.
  updated date,
  primary key (school_id, id)
);

alter table public.brochure_schools enable row level security;
alter table public.brochure_courses enable row level security;

create policy "anyone reads schools" on public.brochure_schools for select to anon, authenticated using (true);
create policy "anyone reads courses" on public.brochure_courses for select to anon, authenticated using (true);

revoke all on public.brochure_schools, public.brochure_courses from anon, authenticated;
grant select on public.brochure_schools, public.brochure_courses to anon, authenticated;
grant select, insert, update, delete on public.brochure_schools, public.brochure_courses to service_role;
