-- 0057 — Member-warning dismissal: acknowledge, notify, expire.
--
-- The safety-team banner (`member_warnings`, 0027) had no way out: a member
-- could not close it, and the row lived forever. This migration gives the
-- recipient three things the interface now uses:
--
--   1. `acknowledge_member_warning(uuid)` — the member marks their own warning
--      read. It is a definer function rather than a direct UPDATE so the same
--      call can also run the housekeeping delete: a DELETE policy on
--      `member_warnings` would let a member erase the audit trail, so expiry is
--      owned here, where the recipient check and the clock live together.
--   2. A notification of kind `admin_warning`, written by
--      `admin_issue_member_warning` itself — the only writer, like every other
--      kind. The row records who acted (the issuing admin) and nothing about
--      the message body, so the inbox stays a pointer, not a copy.
--   3. `purge_member_warnings()` — deletes acknowledgements older than a day,
--      scheduled daily through pg_cron when the extension exists (the same
--      guard 0055 uses). Without pg_cron the function is still callable and the
--      acknowledge path purges on every dismissal, so rows never linger once a
--      member has closed them.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0056
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Widen the kind catalogue
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_valid;
alter table public.notifications add constraint notifications_kind_valid check (
  kind in (
    'follow',
    'post_like',
    'post_comment',
    'tribe_invitation',
    'membership_approved',
    'friend_request',
    'friend_accepted',
    'circle_invitation',
    'direct_message',
    'admin_warning'
  )
);


-- ---------------------------------------------------------------------------
-- 2. The issuer also files the inbox row
-- ---------------------------------------------------------------------------
--
-- Identical to the 0041 definition plus one `create_notification` call. The
-- actor is the issuing admin (never the recipient — CANNOT_WARN_SELF already
-- guarantees they differ), the subject is null because a warning is about the
-- member, not a post or a tribe.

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

  perform public.create_notification(v_recipient, v_admin, 'admin_warning');

  perform public.record_admin_action(
    'warning.issued',
    'member',
    '@' || v_username,
    null
  );
end;
$$;


-- ---------------------------------------------------------------------------
-- 3. Acknowledgement and expiry
-- ---------------------------------------------------------------------------

-- How long a dismissed warning is kept before it is deleted. The banner only
-- ever shows unacknowledged rows, so this window is the member's own record of
-- having read the message — one day, then it is gone.
create or replace function public.purge_member_warnings()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.member_warnings
  where acknowledged_at is not null
    and acknowledged_at < now() - interval '24 hours';
end;
$$;

comment on function public.purge_member_warnings() is
  'Deletes dismissed member warnings older than 24 hours. Definer rights because member_warnings has no DELETE policy; the audit row stays whole until the member has had a day with it closed.';

create or replace function public.acknowledge_member_warning(p_warning uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  -- Idempotent like markNotificationRead: a row that is already acknowledged,
  -- belongs to somebody else or no longer exists is the state the caller asked
  -- for. The recipient predicate is the same defence-in-depth the UPDATE
  -- policy already gives a direct write.
  update public.member_warnings
  set acknowledged_at = now()
  where id = p_warning
    and recipient_id = v_user
    and acknowledged_at is null;

  perform public.purge_member_warnings();
end;
$$;

comment on function public.acknowledge_member_warning(uuid) is
  'The member closes their own safety-team banner. Sets acknowledged_at for the caller''s row only, then runs the daily purge so dismissed warnings never outlive their day.';

revoke all on function public.purge_member_warnings() from public, anon, authenticated;
revoke all on function public.acknowledge_member_warning(uuid) from public, anon;
grant execute on function public.acknowledge_member_warning(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 4. Schedule the purge when pg_cron exists (same guard as 0055)
-- ---------------------------------------------------------------------------

do $$
declare
  v_job_id bigint;
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    select jobid into v_job_id from cron.job where jobname = 'tribly-member-warning-purge' limit 1;
    if v_job_id is not null then
      perform cron.unschedule(v_job_id);
    end if;
    perform cron.schedule(
      'tribly-member-warning-purge',
      '17 4 * * *',
      'select public.purge_member_warnings();'
    );
  end if;
end
$$;
