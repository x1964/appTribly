-- Platform-admin member warnings. Apply after 0026_platform_admin_console.sql.
-- The caller is always derived from auth.uid(); the browser never supplies an
-- administrator id or writes a warning row directly.

create table public.member_warnings (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  issued_by uuid not null references public.profiles (id) on delete restrict,
  message text not null check (char_length(btrim(message)) between 10 and 500),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz
);

alter table public.member_warnings enable row level security;
revoke all on public.member_warnings from anon;

create policy member_warnings_select_recipient on public.member_warnings
  for select to authenticated using (recipient_id = auth.uid());
create policy member_warnings_acknowledge_recipient on public.member_warnings
  for update to authenticated using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

revoke all on public.member_warnings from authenticated;
grant select on public.member_warnings to authenticated;
grant update (acknowledged_at) on public.member_warnings to authenticated;

create or replace function public.admin_issue_member_warning(p_username text, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := auth.uid();
  v_recipient uuid;
  v_message text := btrim(coalesce(p_message, ''));
begin
  if not public.is_platform_admin() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  if char_length(v_message) < 10 or char_length(v_message) > 500 then
    raise exception 'WARNING_MESSAGE_INVALID' using errcode = '23514';
  end if;
  select id into v_recipient from public.profiles where username = lower(btrim(p_username));
  if v_recipient is null then raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_recipient = v_admin then raise exception 'CANNOT_WARN_SELF' using errcode = '23514'; end if;
  insert into public.member_warnings (recipient_id, issued_by, message)
  values (v_recipient, v_admin, v_message);
end;
$$;

create or replace function public.admin_member_warnings()
returns table (id uuid, recipient_username text, recipient_display_name text, message text, created_at timestamptz, acknowledged_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'NOT_AUTHORIZED' using errcode = '42501'; end if;
  return query select w.id, p.username, p.display_name, w.message, w.created_at, w.acknowledged_at
    from public.member_warnings w join public.profiles p on p.id = w.recipient_id
    order by (w.acknowledged_at is null) desc, w.created_at desc limit 100;
end;
$$;

revoke all on function public.admin_issue_member_warning(text, text) from public, anon;
grant execute on function public.admin_issue_member_warning(text, text) to authenticated;
revoke all on function public.admin_member_warnings() from public, anon;
grant execute on function public.admin_member_warnings() to authenticated;
