-- Password help for students who can't get an email (phone accounts, or an email that never arrives).
-- A student leaves a request; the owner checks it is really them, then makes a one-time reset link in the admin
-- area and sends it on WhatsApp. The link opens the normal "choose a new password" page, so the account, its
-- premium and its progress stay exactly as they were.
--
-- Like the organisation tables, this has no policies and no grants for students: only the server (service role) reads it.

create table public.password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  -- The sign-in address: the real email, or the stand-in address a phone number becomes.
  login text not null,
  -- Where the owner reaches the student (a Nigerian phone number, usually the WhatsApp one).
  contact text not null,
  status text not null default 'open' check (status in ('open', 'done')),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);

-- One open request per account, so repeating the form can't flood the list.
create unique index password_reset_requests_one_open on public.password_reset_requests (login) where status = 'open';
create index password_reset_requests_status on public.password_reset_requests (status, created_at desc);

alter table public.password_reset_requests enable row level security;
grant select, insert, update, delete on public.password_reset_requests to service_role;
