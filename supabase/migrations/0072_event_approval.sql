-- 0072_event_approval.sql
--
-- Member-created events now need a platform admin's approval before they go
-- live, and approving one broadcasts a notification to every member.
--
--   1. `cowork_sessions.status` gains 'pending' and becomes the default, so a
--      member's insert can never land as 'scheduled'. Column-level INSERT and
--      UPDATE grants keep `status` (and `host_id`) out of a member's hands, and
--      a trigger is the second wall for paths the grants cannot see.
--   2. The select policy lets the host, platform admins and community managers
--      see 'pending' rows; everybody else still only sees 'scheduled' and
--      'cancelled' events, exactly as before.
--   3. `notifications` learns two kinds — 'event_live' (the broadcast, subject
--      is the session) and 'event_rejected' (the host's own outcome, no
--      subject) — and 'session' becomes a legal subject type.
--   4. `admin_pending_sessions()` lists the queue and
--      `admin_review_session()` approves or rejects one row, broadcasting the
--      approval inside the same transaction. Both re-derive the admin from
--      `auth.uid()`; nothing trusts the caller.
--   5. `admin_actions.target_type` learns 'session' so the review is audited.
--   6. `v_notification_list` is recreated with the session branch so an
--      event_live row is only drawn while the session is still scheduled and
--      still openable by the viewer.

-- ---------------------------------------------------------------------------
-- 1. Status vocabulary and the write guards
-- ---------------------------------------------------------------------------

alter table public.cowork_sessions drop constraint cowork_sessions_status_valid;
alter table public.cowork_sessions add constraint cowork_sessions_status_valid
  check (status in ('pending', 'scheduled', 'cancelled'));

alter table public.cowork_sessions alter column status set default 'pending';

comment on column public.cowork_sessions.status is
  'pending: waiting for platform-admin review; scheduled: live; cancelled: withdrawn. Only admin_review_session() may leave pending for scheduled.';

-- Members may no longer name the columns the database owns. `status` is absent
-- on purpose: the default is 'pending', and a member who somehow supplied it
-- would hit the trigger below anyway.
revoke insert on public.cowork_sessions from authenticated;
grant insert (
  host_id, title, description, starts_at, duration_minutes, format,
  location_text, capacity, activity_category, city, cover_key,
  community_id
) on public.cowork_sessions to authenticated;

-- Same treatment on update: `host_id` cannot be reassigned and `status` stays
-- granted only so the host's own cancel (`-> 'cancelled'`) keeps working; the
-- trigger is what decides which transition is legal.
revoke update on public.cowork_sessions from authenticated;
grant update (
  title, description, starts_at, duration_minutes, format, location_text,
  capacity, activity_category, city, cover_key, community_id,
  status
) on public.cowork_sessions to authenticated;

create or replace function public.cowork_sessions_guard_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Service-role and migration contexts carry no member identity; the grants
  -- above already bind `authenticated`, so only a real member session is
  -- constrained here.
  if auth.uid() is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not public.is_platform_admin() then
      new.status := 'pending';
    end if;
    return new;
  end if;

  -- UPDATE: a member may only move a session to 'cancelled' (the host's own
  -- withdraw). Platform admins move it freely — that is how the review
  -- function publishes an event.
  if new.status is distinct from old.status
     and new.status <> 'cancelled'
     and not public.is_platform_admin() then
    raise exception 'SESSION_STATUS_LOCKED' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.cowork_sessions_guard_status() from public, anon, authenticated;

drop trigger if exists cowork_sessions_guard_status on public.cowork_sessions;
create trigger cowork_sessions_guard_status
  before insert or update on public.cowork_sessions
  for each row execute function public.cowork_sessions_guard_status();

-- ---------------------------------------------------------------------------
-- 2. Who can see a pending event
-- ---------------------------------------------------------------------------

drop policy if exists cowork_sessions_select_authenticated on public.cowork_sessions;

create policy cowork_sessions_select_authenticated on public.cowork_sessions
  for select to authenticated
  using (
    -- The host always sees their own submission, whatever state it is in.
    host_id = auth.uid()
    -- Platform admins review the queue.
    or public.is_platform_admin()
    -- Live and withdrawn events keep the 0044 community-visibility rule.
    or (
      status in ('scheduled', 'cancelled')
      and (
        community_id is null
        or public.tribe_viewable_by(community_id, auth.uid())
      )
    )
    -- A community manager may watch their community's pending submissions.
    or (
      status = 'pending'
      and community_id is not null
      and public.can_moderate_tribe(community_id, auth.uid())
    )
  );

comment on policy cowork_sessions_select_authenticated on public.cowork_sessions is
  'Pending events are visible to their host, platform admins and the owning community''s managers only; scheduled and cancelled events keep the community-visibility rule.';

-- ---------------------------------------------------------------------------
-- 3. Notification vocabulary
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
    'admin_warning',
    'event_live',
    'event_rejected'
  )
);

alter table public.notifications drop constraint notifications_subject_valid;
alter table public.notifications add constraint notifications_subject_valid check (
  (subject_type is null and subject_id is null)
  or (
    subject_type in ('post', 'tribe', 'circle', 'conversation', 'session')
    and subject_id is not null
  )
);

comment on constraint notifications_subject_valid on public.notifications is
  'A post, a tribe, a circle, a conversation or a session names a subject the member can open; nothing else does.';

alter table public.admin_actions drop constraint admin_actions_target_type_valid;
alter table public.admin_actions add constraint admin_actions_target_type_valid
  check (target_type in ('report', 'member', 'feedback', 'session'));

-- ---------------------------------------------------------------------------
-- 4. The review queue and the review itself
-- ---------------------------------------------------------------------------

create or replace function public.admin_pending_sessions()
returns table (
  id uuid,
  title text,
  format text,
  activity_category text,
  city text,
  starts_at timestamptz,
  duration_minutes integer,
  capacity smallint,
  community_name text,
  host_username text,
  host_display_name text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  return query
    select
      s.id,
      s.title,
      s.format,
      s.activity_category,
      s.city,
      s.starts_at,
      s.duration_minutes,
      s.capacity,
      t.name,
      hp.username,
      hp.display_name,
      s.created_at
    from public.cowork_sessions s
    left join public.tribes t on t.id = s.community_id
    left join public.profiles hp on hp.id = s.host_id
    where s.status = 'pending'
    order by s.created_at asc, s.id asc;
end;
$$;

comment on function public.admin_pending_sessions() is
  'The platform-admin event review queue: every cowork_sessions row still in pending, oldest first.';

create or replace function public.admin_review_session(
  p_session_id uuid,
  p_approve boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.cowork_sessions;
  v_host uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select * into v_session
  from public.cowork_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.status <> 'pending' then
    raise exception 'SESSION_NOT_PENDING' using errcode = 'P0001';
  end if;

  v_host := v_session.host_id;

  if p_approve then
    if v_session.starts_at <= now() then
      raise exception 'SESSION_ALREADY_STARTED' using errcode = 'P0001';
    end if;

    update public.cowork_sessions
    set status = 'scheduled', updated_at = now()
    where id = p_session_id;

    -- The broadcast: one notification per reachable member. A community event
    -- only reaches members who may open that community; a directory event
    -- reaches everybody. Suspended members and the host are skipped — the host
    -- already knows, and a suspended account gets no new inbox rows.
    insert into public.notifications (recipient_id, actor_id, kind, subject_type, subject_id)
    select
      p.id,
      v_host,
      'event_live',
      'session',
      p_session_id
    from public.profiles p
    where p.id <> v_host
      and p.suspended_at is null
      and (
        v_session.community_id is null
        or public.tribe_viewable_by(v_session.community_id, p.id)
      )
    on conflict do nothing;

    perform public.record_admin_action(
      'session.approved',
      'session',
      v_session.title,
      'Event approved and announced to members.'
    );
  else
    -- Rejection removes the submission outright: a pending event was never
    -- public, so there is nothing to keep visible. Meeting links and any
    -- stray rows cascade with it.
    delete from public.cowork_sessions where id = p_session_id;

    if v_host <> auth.uid() then
      insert into public.notifications (recipient_id, actor_id, kind, subject_type, subject_id)
      values (v_host, auth.uid(), 'event_rejected', null, null);
    end if;

    perform public.record_admin_action(
      'session.rejected',
      'session',
      v_session.title,
      'Event submission rejected.'
    );
  end if;
end;
$$;

comment on function public.admin_review_session(uuid, boolean) is
  'Platform-admin event review. Approving publishes the session and notifies every reachable member; rejecting deletes the pending submission and tells the host.';

revoke all on function public.admin_pending_sessions() from public, anon;
grant execute on function public.admin_pending_sessions() to authenticated;

revoke all on function public.admin_review_session(uuid, boolean) from public, anon;
grant execute on function public.admin_review_session(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. The read model learns the session subject
-- ---------------------------------------------------------------------------

-- Identical to the 0035 definition plus one branch: an event_live row is drawn
-- only while its session is still scheduled and still openable by the viewer —
-- a cancelled or community-hidden event takes its notifications with it.
create or replace view public.v_notification_list
with (security_invoker = true)
as
select
  n.id,
  n.kind,
  n.created_at,
  n.read_at,
  n.actor_id,
  ap.username as actor_username,
  ap.display_name as actor_display_name,
  ap.avatar_path as actor_avatar_path,
  n.subject_type,
  n.subject_id,
  t.slug as subject_tribe_slug,
  t.name as subject_tribe_name,
  c.id as subject_circle_id,
  c.name as subject_circle_name
from public.notifications n
join public.profiles ap on ap.id = n.actor_id
left join public.tribes t on t.id = n.subject_id and n.subject_type = 'tribe'
left join public.circles c on c.id = n.subject_id and n.subject_type = 'circle'
left join public.direct_conversations dc
  on dc.id = n.subject_id and n.subject_type = 'conversation'
where (
    (n.subject_id is null and n.kind not in ('friend_request', 'friend_accepted'))
    or (n.subject_type = 'post' and public.post_is_visible(n.subject_id))
    or (
      n.subject_type = 'tribe'
      and t.id is not null
      and (
        public.is_active_tribe_member(n.subject_id, auth.uid())
        or public.is_invited_to_tribe(n.subject_id, auth.uid())
      )
    )
    or (
      n.subject_type = 'circle'
      and c.id is not null
      and public.is_circle_member(c.id, auth.uid())
    )
    or (
      n.subject_type = 'conversation'
      and dc.id is not null
      and public.is_direct_conversation_participant(n.subject_id)
    )
    or (
      n.subject_type = 'session'
      and exists (
        select 1
        from public.cowork_sessions s
        where s.id = n.subject_id
          and s.status = 'scheduled'
          and (
            s.community_id is null
            or public.tribe_viewable_by(s.community_id, auth.uid())
          )
      )
    )
  )
  and (
    n.kind <> 'friend_request'
    or public.friendship_status(auth.uid(), n.actor_id) = 'pending_incoming'
  )
  and (
    n.kind <> 'friend_accepted'
    or public.friendship_status(auth.uid(), n.actor_id) = 'friends'
  );

comment on view public.v_notification_list is
  'The bell''s read model: one row per notification whose actor the viewer can still read and whose subject the viewer can still open, newest first. The unread badge is counted through this view, so the number never claims an item the panel cannot draw. Direct-message rows disappear with the conversation or a block; event rows disappear when the session stops being openable.';

grant select on public.v_notification_list to authenticated;
revoke all on public.v_notification_list from anon;
