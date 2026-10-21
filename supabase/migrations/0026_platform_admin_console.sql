-- ===========================================================================
-- 0026 - Platform admin console
-- ===========================================================================
-- Platform administration is intentionally separate from community moderation.
-- A row is granted only by a database operator; members cannot create, read or
-- promote admin rows through the product. The console reads aggregate and
-- review data exclusively through the narrow definer functions below.

create table public.platform_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now()
);

comment on table public.platform_admins is
  'Platform-level administrators. Rows are granted only by a database operator.';

alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins admin
    where admin.user_id = auth.uid()
  );
$$;

create or replace function public.admin_dashboard_metrics()
returns table (
  member_count bigint,
  community_count bigint,
  scheduled_event_count bigint,
  open_report_count bigint,
  feedback_count bigint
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

  return query select
    (select count(*) from public.profiles),
    (select count(*) from public.tribes),
    (select count(*) from public.cowork_sessions where status = 'scheduled'),
    (select count(*) from public.user_reports where status = 'open'),
    (select count(*) from public.product_feedback);
end;
$$;

create or replace function public.admin_reports()
returns table (
  id uuid,
  reporter_username text,
  reporter_display_name text,
  subject_type text,
  subject_id uuid,
  reason text,
  details text,
  status text,
  created_at timestamptz,
  reviewed_at timestamptz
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
  select r.id, p.username, p.display_name, r.subject_type, r.subject_id,
    r.reason, r.details, r.status, r.created_at, r.reviewed_at
  from public.user_reports r
  join public.profiles p on p.id = r.reporter_id
  order by (r.status = 'open') desc, r.created_at desc
  limit 100;
end;
$$;

create or replace function public.admin_feedback()
returns table (
  id uuid,
  author_username text,
  author_display_name text,
  body text,
  created_at timestamptz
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
  select f.id, p.username, p.display_name, f.body, f.created_at
  from public.product_feedback f
  join public.profiles p on p.id = f.author_id
  order by f.created_at desc
  limit 100;
end;
$$;

create or replace function public.admin_set_report_status(p_report uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_status not in ('reviewed', 'dismissed') then
    raise exception 'REPORT_STATUS_INVALID' using errcode = '23514';
  end if;

  update public.user_reports
  set status = p_status, reviewed_at = now()
  where id = p_report and status = 'open';

  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;
revoke all on function public.admin_dashboard_metrics() from public;
grant execute on function public.admin_dashboard_metrics() to authenticated;
revoke all on function public.admin_reports() from public;
grant execute on function public.admin_reports() to authenticated;
revoke all on function public.admin_feedback() from public;
grant execute on function public.admin_feedback() to authenticated;
revoke all on function public.admin_set_report_status(uuid, text) from public;
grant execute on function public.admin_set_report_status(uuid, text) to authenticated;
