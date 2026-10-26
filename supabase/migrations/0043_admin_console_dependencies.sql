-- ===========================================================================
-- 0043 — Repair the admin console's missing warning log
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A hosted database can have 0026 and 0041 applied while 0027 was never run.
-- Nothing in the chain noticed: plpgsql resolves table names when a function
-- runs, not when it is created, so `admin_overview_metrics()` (0041) compiled
-- against `public.member_warnings` and only failed at request time with
-- `42P01 undefined_table`.
--
-- The console treated that failure as "the admin functions are not installed"
-- and told the operator to apply 0026, which was already applied. That message
-- is fixed in the application; this migration fixes the schema it was hiding.
--
-- What it does
-- ------------
-- Re-creates the 0027 objects if they are absent:
--
--   * `public.member_warnings` (the table 0041 reads),
--   * its two recipient-scoped RLS policies,
--   * the grants the member-facing warning banner needs,
--   * `public.admin_member_warnings()`, the 0027 read model the compatibility
--     console still uses.
--
-- Every statement is idempotent, so applying this to a database that already
-- ran 0027 is a no-op. `admin_issue_member_warning(text, text)` is deliberately
-- NOT redefined here: 0041 owns the current body (it also writes the audit
-- trail), and this migration must not roll that back.
--
-- RLS is unchanged in shape: a member reads and acknowledges only their own
-- warnings, and only the `security definer` admin function can write a row.
-- Nothing here is granted to `anon`.

create table if not exists public.member_warnings (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  issued_by uuid not null references public.profiles (id) on delete restrict,
  message text not null check (char_length(btrim(message)) between 10 and 500),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz
);

alter table public.member_warnings enable row level security;
revoke all on public.member_warnings from anon;

-- `create policy` has no `if not exists`, so the two policies are replaced. A
-- migration runs in one transaction, so a table is never unprotected between
-- the drop and the create.
drop policy if exists member_warnings_select_recipient on public.member_warnings;
create policy member_warnings_select_recipient on public.member_warnings
  for select to authenticated using (recipient_id = auth.uid());

drop policy if exists member_warnings_acknowledge_recipient on public.member_warnings;
create policy member_warnings_acknowledge_recipient on public.member_warnings
  for update to authenticated using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

revoke all on public.member_warnings from authenticated;
grant select on public.member_warnings to authenticated;
grant update (acknowledged_at) on public.member_warnings to authenticated;

-- The 0027 read model, kept for the compatibility console. 0041's
-- `admin_warning_log()` is the console's primary source; this one is only read
-- when 0041's functions are absent or blocked.
create or replace function public.admin_member_warnings()
returns table (
  id uuid,
  recipient_username text,
  recipient_display_name text,
  message text,
  created_at timestamptz,
  acknowledged_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  return query
  select w.id, p.username, p.display_name, w.message, w.created_at, w.acknowledged_at
  from public.member_warnings w
  join public.profiles p on p.id = w.recipient_id
  order by (w.acknowledged_at is null) desc, w.created_at desc
  limit 100;
end;
$$;

revoke all on function public.admin_member_warnings() from public, anon;
grant execute on function public.admin_member_warnings() to authenticated;
