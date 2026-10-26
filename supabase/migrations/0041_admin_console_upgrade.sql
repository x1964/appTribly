-- ===========================================================================
-- 0041 - Admin console upgrade: triage, directory and audit trail
-- ===========================================================================
--
-- The console in 0026/0027/0037 could read five counters, resolve a report,
-- verify a profile and send a warning. This migration gives the operator the
-- three things a real console needs beyond that:
--
--   1. **A triage state for feedback.** A note a member sent was readable but
--      never closable, so the inbox could not be worked. `reviewed_at` and
--      `reviewed_by` are written only by the guarded function below.
--   2. **An audit trail.** `admin_actions` records who did what, to whom and
--      when. Every write function in this file appends one row through
--      `record_admin_action()`, and the console reads it back. A member can
--      neither read nor write the table: it is written by definer functions
--      only.
--   3. **Read models the console can render.** Overview metrics (including
--      7/30-day growth and what needs attention), a report queue with the
--      reported subject resolved to something human, a member directory with
--      per-member counts, the warning log and the feedback inbox.
--
-- Authorization is unchanged: every function re-derives the caller from
-- `auth.uid()` and checks `public.is_platform_admin()`. No policy is widened,
-- no table is made readable, and no caller supplies its own identity.
--
-- Apply after 0040:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Feedback triage
-- ---------------------------------------------------------------------------

alter table public.product_feedback
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null;

comment on column public.product_feedback.reviewed_at is
  'Set only by admin_set_feedback_reviewed(); null means the note is still in the operator inbox.';
comment on column public.product_feedback.reviewed_by is
  'The platform administrator who closed the note. Null when unreviewed.';

create index if not exists product_feedback_reviewed_idx
  on public.product_feedback (reviewed_at, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Audit trail
-- ---------------------------------------------------------------------------

create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.profiles (id) on delete cascade,
  action text not null,
  target_type text not null,
  target_label text,
  detail text,
  created_at timestamptz not null default now(),

  constraint admin_actions_action_length
    check (char_length(action) between 3 and 60),
  constraint admin_actions_target_type_valid
    check (target_type in ('report', 'member', 'feedback'))
);

comment on table public.admin_actions is
  'Platform-administration audit trail. Written only by definer functions; no member may read or write it.';

create index admin_actions_created_idx on public.admin_actions (created_at desc);

alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated;

-- The single write path. Not executable by members, so an authenticated caller
-- cannot forge an audit entry; only the definer functions below, which run as
-- the table owner, reach it.
create or replace function public.record_admin_action(
  p_action text,
  p_target_type text,
  p_target_label text,
  p_detail text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  insert into public.admin_actions (actor_id, action, target_type, target_label, detail)
  values (auth.uid(), p_action, p_target_type, p_target_label, p_detail);
end;
$$;

revoke all on function public.record_admin_action(text, text, text, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Write functions, each logging one audit row
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_report_status(p_report uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subject_type text;
  v_subject_id uuid;
  v_subject_label text;
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_status not in ('reviewed', 'dismissed') then
    raise exception 'REPORT_STATUS_INVALID' using errcode = '23514';
  end if;

  update public.user_reports
  set status = p_status, reviewed_at = now()
  where id = p_report and status = 'open'
  returning subject_type, subject_id into v_subject_type, v_subject_id;

  if not found then
    raise exception 'REPORT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_subject_label := case v_subject_type
    when 'profile' then (select '@' || p.username from public.profiles p where p.id = v_subject_id)
    when 'tribe' then (select t.name from public.tribes t where t.id = v_subject_id)
    when 'session' then (select c.title from public.cowork_sessions c where c.id = v_subject_id)
  end;

  perform public.record_admin_action(
    'report.' || p_status,
    'report',
    coalesce(v_subject_label, v_subject_type || ' report'),
    'Report ' || p_status || '.'
  );
end;
$$;

create or replace function public.admin_issue_member_warning(p_username text, p_message text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := auth.uid();
  v_recipient uuid;
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_message text := btrim(coalesce(p_message, ''));
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;
  if char_length(v_message) < 10 or char_length(v_message) > 500 then
    raise exception 'WARNING_MESSAGE_INVALID' using errcode = '23514';
  end if;

  select id into v_recipient from public.profiles where username = v_username;
  if v_recipient is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_recipient = v_admin then
    raise exception 'CANNOT_WARN_SELF' using errcode = '23514';
  end if;

  insert into public.member_warnings (recipient_id, issued_by, message)
  values (v_recipient, v_admin, v_message);

  perform public.record_admin_action(
    'warning.issued',
    'member',
    '@' || v_username,
    null
  );
end;
$$;

create or replace function public.admin_set_profile_verification(
  p_profile_id uuid,
  p_verified boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_profile_id = auth.uid() then
    raise exception 'PROFILE_CANNOT_VERIFY_SELF' using errcode = '42501';
  end if;

  if p_verified is null then
    raise exception 'PROFILE_VERIFICATION_INVALID' using errcode = '22023';
  end if;

  update public.profiles
  set verified_at = case when p_verified then coalesce(verified_at, now()) else null end
  where id = p_profile_id;

  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  select username into v_username from public.profiles where id = p_profile_id;

  perform public.record_admin_action(
    case when p_verified then 'profile.verified' else 'profile.unverified' end,
    'member',
    '@' || v_username,
    null
  );
end;
$$;

create or replace function public.admin_set_feedback_reviewed(
  p_feedback uuid,
  p_reviewed boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author_id uuid;
  v_username text;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_reviewed is null then
    raise exception 'FEEDBACK_REVIEW_INVALID' using errcode = '22023';
  end if;

  update public.product_feedback
  set reviewed_at = case when p_reviewed then coalesce(reviewed_at, now()) else null end,
      reviewed_by = case when p_reviewed then auth.uid() else null end
  where id = p_feedback
  returning author_id into v_author_id;

  if not found then
    raise exception 'FEEDBACK_NOT_FOUND' using errcode = 'P0002';
  end if;

  select username into v_username from public.profiles where id = v_author_id;

  perform public.record_admin_action(
    case when p_reviewed then 'feedback.reviewed' else 'feedback.reopened' end,
    'feedback',
    '@' || v_username,
    null
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Read models
-- ---------------------------------------------------------------------------

create or replace function public.admin_overview_metrics()
returns table (
  member_count bigint,
  new_member_count_7d bigint,
  new_member_count_30d bigint,
  community_count bigint,
  upcoming_event_count bigint,
  upcoming_event_count_7d bigint,
  post_count_7d bigint,
  open_report_count bigint,
  oldest_open_report_at timestamptz,
  feedback_count bigint,
  unreviewed_feedback_count bigint,
  unacknowledged_warning_count bigint,
  verified_profile_count bigint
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
    (select count(*) from public.profiles where created_at >= now() - interval '7 days'),
    (select count(*) from public.profiles where created_at >= now() - interval '30 days'),
    (select count(*) from public.tribes),
    (select count(*) from public.cowork_sessions
       where status = 'scheduled' and starts_at >= now()),
    (select count(*) from public.cowork_sessions
       where status = 'scheduled'
         and starts_at >= now()
         and starts_at < now() + interval '7 days'),
    (select count(*) from public.posts where created_at >= now() - interval '7 days'),
    (select count(*) from public.user_reports where status = 'open'),
    (select min(created_at) from public.user_reports where status = 'open'),
    (select count(*) from public.product_feedback),
    (select count(*) from public.product_feedback where reviewed_at is null),
    (select count(*) from public.member_warnings where acknowledged_at is null),
    (select count(*) from public.profiles where verified_at is not null);
end;
$$;

create or replace function public.admin_report_status_counts()
returns table (open_count bigint, reviewed_count bigint, dismissed_count bigint)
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
    count(*) filter (where r.status = 'open'),
    count(*) filter (where r.status = 'reviewed'),
    count(*) filter (where r.status = 'dismissed')
  from public.user_reports r;
end;
$$;

-- The safety queue with its subject resolved. A report stores a polymorphic
-- id, which is correct for storage and useless on screen: this returns the
-- member, community or session it points at, plus the parts the console needs
-- to link to it (profile username, tribe slug, session id).
create or replace function public.admin_report_queue(p_status text default null)
returns table (
  id uuid,
  reporter_username text,
  reporter_display_name text,
  subject_type text,
  subject_id uuid,
  subject_label text,
  subject_username text,
  subject_slug text,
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

  if p_status is not null and p_status not in ('open', 'reviewed', 'dismissed') then
    raise exception 'REPORT_STATUS_INVALID' using errcode = '23514';
  end if;

  return query
  select
    r.id,
    p.username,
    p.display_name,
    r.subject_type,
    r.subject_id,
    case r.subject_type
      when 'profile' then (
        select sp.display_name || ' (@' || sp.username || ')'
        from public.profiles sp where sp.id = r.subject_id
      )
      when 'tribe' then (
        select t.name from public.tribes t where t.id = r.subject_id
      )
      when 'session' then (
        select c.title from public.cowork_sessions c where c.id = r.subject_id
      )
    end,
    case r.subject_type
      when 'profile' then (
        select sp.username from public.profiles sp where sp.id = r.subject_id
      )
    end,
    case r.subject_type
      when 'tribe' then (
        select t.slug from public.tribes t where t.id = r.subject_id
      )
    end,
    r.reason,
    r.details,
    r.status,
    r.created_at,
    r.reviewed_at
  from public.user_reports r
  join public.profiles p on p.id = r.reporter_id
  where p_status is null or r.status = p_status
  order by (r.status = 'open') desc, r.created_at desc
  limit 100;
end;
$$;

-- One member directory. An empty query returns the newest members, which is
-- what the overview shows; a query searches username and display name. Each
-- row carries the counts an operator needs before acting.
create or replace function public.admin_directory(p_query text)
returns table (
  profile_id uuid,
  username text,
  display_name text,
  is_verified boolean,
  is_admin boolean,
  city text,
  joined_at timestamptz,
  post_count bigint,
  warning_count bigint,
  open_report_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := lower(btrim(coalesce(p_query, '')));
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if char_length(v_query) > 80 then
    raise exception 'PROFILE_SEARCH_INVALID' using errcode = '22023';
  end if;

  return query
  select
    p.id,
    p.username,
    p.display_name,
    p.verified_at is not null,
    exists (select 1 from public.platform_admins a where a.user_id = p.id),
    p.city,
    p.created_at,
    (select count(*) from public.posts po where po.author_id = p.id),
    (select count(*) from public.member_warnings w where w.recipient_id = p.id),
    (select count(*) from public.user_reports ur
       where ur.subject_type = 'profile' and ur.subject_id = p.id and ur.status = 'open')
  from public.profiles p
  where p.id <> auth.uid()
    and (
      v_query = ''
      or strpos(lower(p.username), v_query) > 0
      or strpos(lower(p.display_name), v_query) > 0
    )
  order by
    (v_query <> '' and lower(p.username) = v_query) desc,
    (p.verified_at is not null) desc,
    p.created_at desc
  limit case when v_query = '' then 8 else 30 end;
end;
$$;

create or replace function public.admin_warning_log()
returns table (
  id uuid,
  recipient_username text,
  recipient_display_name text,
  issued_by_username text,
  issued_by_display_name text,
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
  select
    w.id,
    recipient.username,
    recipient.display_name,
    issuer.username,
    issuer.display_name,
    w.message,
    w.created_at,
    w.acknowledged_at
  from public.member_warnings w
  join public.profiles recipient on recipient.id = w.recipient_id
  join public.profiles issuer on issuer.id = w.issued_by
  order by (w.acknowledged_at is null) desc, w.created_at desc
  limit 100;
end;
$$;

create or replace function public.admin_action_log()
returns table (
  id uuid,
  actor_username text,
  actor_display_name text,
  action text,
  target_type text,
  target_label text,
  detail text,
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
  select
    a.id,
    actor.username,
    actor.display_name,
    a.action,
    a.target_type,
    a.target_label,
    a.detail,
    a.created_at
  from public.admin_actions a
  join public.profiles actor on actor.id = a.actor_id
  order by a.created_at desc
  limit 50;
end;
$$;

create or replace function public.admin_feedback_inbox(p_filter text default 'all')
returns table (
  id uuid,
  author_username text,
  author_display_name text,
  body text,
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

  if p_filter not in ('all', 'unreviewed', 'reviewed') then
    raise exception 'FEEDBACK_FILTER_INVALID' using errcode = '23514';
  end if;

  return query
  select f.id, p.username, p.display_name, f.body, f.created_at, f.reviewed_at
  from public.product_feedback f
  join public.profiles p on p.id = f.author_id
  where p_filter = 'all'
     or (p_filter = 'unreviewed' and f.reviewed_at is null)
     or (p_filter = 'reviewed' and f.reviewed_at is not null)
  order by (f.reviewed_at is null) desc, f.created_at desc
  limit 100;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Privileges
-- ---------------------------------------------------------------------------

revoke all on function public.admin_set_report_status(uuid, text) from public;
grant execute on function public.admin_set_report_status(uuid, text) to authenticated;

revoke all on function public.admin_issue_member_warning(text, text) from public, anon;
grant execute on function public.admin_issue_member_warning(text, text) to authenticated;

revoke all on function public.admin_set_profile_verification(uuid, boolean) from public, anon;
grant execute on function public.admin_set_profile_verification(uuid, boolean) to authenticated;

revoke all on function public.admin_set_feedback_reviewed(uuid, boolean) from public, anon;
grant execute on function public.admin_set_feedback_reviewed(uuid, boolean) to authenticated;

revoke all on function public.admin_overview_metrics() from public, anon;
grant execute on function public.admin_overview_metrics() to authenticated;

revoke all on function public.admin_report_status_counts() from public, anon;
grant execute on function public.admin_report_status_counts() to authenticated;

revoke all on function public.admin_report_queue(text) from public, anon;
grant execute on function public.admin_report_queue(text) to authenticated;

revoke all on function public.admin_directory(text) from public, anon;
grant execute on function public.admin_directory(text) to authenticated;

revoke all on function public.admin_warning_log() from public, anon;
grant execute on function public.admin_warning_log() to authenticated;

revoke all on function public.admin_action_log() from public, anon;
grant execute on function public.admin_action_log() to authenticated;

revoke all on function public.admin_feedback_inbox(text) from public, anon;
grant execute on function public.admin_feedback_inbox(text) to authenticated;
