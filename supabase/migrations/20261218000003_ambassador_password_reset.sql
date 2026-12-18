-- Ambassador password reset. A reset link carries a random token; only its hash is stored here, so a copy of this
-- table can't be used to reset anyone. A token works once and for an hour.
-- Like the other ambassador tables: no policies, no grants for students; the server (service_role) only.

create table public.ambassador_password_resets (
  token_hash text primary key,
  ambassador_id uuid not null references public.ambassadors (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  used_at timestamptz
);
create index ambassador_password_resets_amb on public.ambassador_password_resets (ambassador_id, created_at desc);
alter table public.ambassador_password_resets enable row level security;

-- Sets the new password if the token is real, unused and not expired. Returns false otherwise. The ambassador's session
-- cookie is signed with their password hash, so changing it signs them out on every device.
create function public.ambassador_reset_password(p_token_hash text, p_password text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_amb uuid;
begin
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password' using errcode = 'P0001'; end if;
  update public.ambassador_password_resets
     set used_at = now()
   where token_hash = p_token_hash and used_at is null and expires_at > now()
  returning ambassador_id into v_amb;
  if v_amb is null then return false; end if;
  update public.ambassadors set password_hash = extensions.crypt(p_password, extensions.gen_salt('bf')) where id = v_amb;
  -- Any other link asked for earlier is dead too.
  update public.ambassador_password_resets set used_at = now() where ambassador_id = v_amb and used_at is null;
  delete from public.ambassador_attempts where email = (select email from public.ambassadors where id = v_amb);
  return true;
end;
$$;

revoke execute on function public.ambassador_reset_password(text, text) from public, anon, authenticated;
grant select, insert, update, delete on public.ambassador_password_resets to service_role;
grant execute on function public.ambassador_reset_password(text, text) to service_role;
