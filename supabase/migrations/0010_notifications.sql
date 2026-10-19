-- ===========================================================================
-- 0010 — Notifications
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The product has always known when something happened *to* a member, and has
-- never told them. A post could be liked and answered without its author
-- hearing about it; a member could be invited into a tribe and the invitation
-- waited on a dashboard they had to remember to open. 0009 made the silence
-- louder: a follow was added and the followed member is not told.
--
-- This migration adds the inbox — one table, one read model and the write path
-- that fills them — so the navbar bell can show a member what happened while
-- they were away.
--
-- Who writes a notification
-- -------------------------
-- Nobody in the application. `public.notifications` has no INSERT policy at
-- all: the only writer is the small helper plus the `security definer` triggers
-- below, which fire on the row that was really written (a like, a comment, a
-- follow, a membership). A member therefore cannot forge "X liked your post",
-- cannot announce themselves to a stranger, and cannot write into somebody
-- else's inbox — the capability does not exist in the API surface. The helper
-- is revoked from every role so it is not reachable as RPC either; a function
-- returning `trigger` is not callable through the API at all.
--
-- What a notification is not
-- --------------------------
-- It is not a copy of the content and not a sentence. The row records a fact —
-- who, what kind, about what — and the wording is composed in the interface from
-- `src/features/notifications/rules.ts`. Rewording "started following you" is a
-- UI change, not a migration.
--
-- It is also not a claim that the subject is still there. `v_notification_list`
-- hides a notification the moment its subject leaves the member's sight — a
-- deleted post, a withdrawn invitation, an actor on the other side of a block —
-- and the unread badge is counted through that same view, so the number always
-- matches the panel. It is the rule the feed and the comment count already use.
--
-- What this migration does NOT do
-- -------------------------------
-- No Realtime: the badge is read on the next navigation, which is honest and
-- needs no subscription (see docs/PRODUCT_SPEC.md §7). No notification for a
-- join request waiting on a moderator (the pending count on the tribe page and
-- the directory already say so, and a moderator does not need a second, unread
-- copy), for a removed member (the tribe they can no longer open says it), or
-- for a declined request (declining deliberately records nothing — see 0001).
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0009
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The inbox
-- ---------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  subject_type text,
  subject_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz,

  constraint notifications_kind_valid check (
    kind in ('follow', 'post_like', 'post_comment', 'tribe_invitation', 'membership_approved')
  ),
  -- A post kind always names its post and a tribe kind always names its tribe;
  -- `follow` names neither, because the subject of "started following you" is
  -- the actor, which the row already carries.
  constraint notifications_subject_valid check (
    (subject_type is null and subject_id is null)
    or (subject_type in ('post', 'tribe') and subject_id is not null)
  ),
  -- The helper refuses a self-notification before it gets here. The constraint
  -- is the backstop: it is what makes "somebody else did this" true of every row.
  constraint notifications_not_self check (actor_id <> recipient_id)
);

comment on table public.notifications is
  'One fact per row: this member acted, that way, on this subject. Written only by the triggers in 0010 — there is no INSERT policy and no write path in the application.';
comment on column public.notifications.kind is
  'Mirrored by NOTIFICATION_KINDS in src/lib/constants.ts. The wording is built from this value in the interface, never stored here.';
comment on column public.notifications.subject_type is
  'post: subject_id is a post the recipient wrote. tribe: subject_id is a tribe the recipient belongs to or was invited to. Null: the actor is the subject.';
comment on column public.notifications.read_at is
  'When the member opened the panel and saw it. The only column a member may change.';
comment on column public.notifications.actor_id is
  'Who did it. Cascades with the profile: a deleted member takes the notifications about them with them, so no row ever names somebody who is not there.';

-- One member's list, newest first. The unread badge reads the same index with
-- `read_at is null`, so it needs no index of its own.
create index notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

-- A like can be taken back and given again, and a script can do it in a loop.
-- While the recipient has not opened the panel, the same actor repeating the
-- same act on the same subject produces nothing new; once it has been read, the
-- act is news again. This index is what `create_notification` inserts against
-- with ON CONFLICT DO NOTHING — so a repeated like can never fail the member's
-- request with a unique violation, and can never fill the inbox either.
create unique index notifications_unread_actor_subject_idx
  on public.notifications (
    recipient_id,
    actor_id,
    kind,
    coalesce(subject_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  where read_at is null;


-- ---------------------------------------------------------------------------
-- 2. Row Level Security
-- ---------------------------------------------------------------------------

alter table public.notifications enable row level security;

-- A member reads their own inbox and nothing else. Every row in it was written
-- by a trigger about them, so this is the whole read surface.
create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = auth.uid());

-- Marking as read. Column privileges (below) restrict the UPDATE to `read_at`,
-- so "read" is the only thing a member can change about a notification: neither
-- the kind, the actor, the subject nor the recipient can be rewritten.
create policy notifications_update_own on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- No INSERT policy and no DELETE policy, on purpose (see the header). The
-- triggers write; a member cannot add, forge or delete.


-- ---------------------------------------------------------------------------
-- 3. The write path
-- ---------------------------------------------------------------------------
--
-- One helper owns the two rules that must hold for every kind — never notify a
-- member about their own act, and never repeat an unread one — and one small
-- trigger per event says only who, what and about what. The triggers therefore
-- carry no branching, and the rules cannot drift between them.

create or replace function public.create_notification(
  p_recipient uuid,
  p_actor uuid,
  p_kind text,
  p_subject_type text default null,
  p_subject_id uuid default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (recipient_id, actor_id, kind, subject_type, subject_id)
  select p_recipient, p_actor, p_kind, p_subject_type, p_subject_id
  where p_recipient is not null
    and p_actor is not null
    and p_recipient <> p_actor
  on conflict do nothing;
$$;

comment on function public.create_notification(uuid, uuid, text, text, uuid) is
  'The only writer of public.notifications. Definer rights, because the table has no INSERT policy; revoked from every role, because it is internal — a trigger is its only caller.';

-- Somebody chose to keep reading you. Following is one-way and needs no
-- permission, so this is a fact about the follower, not a request.
create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_notification(new.following_id, new.follower_id, 'follow');
  return null;
end;
$$;

comment on function public.notify_on_follow() is
  'Tells the followed member, and is the only place an unread follow can be learned about — the follower and following counts deliberately expose no list of who is behind them.';

create or replace function public.notify_on_post_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  select p.author_id into v_author from public.posts p where p.id = new.post_id;
  perform public.create_notification(v_author, new.user_id, 'post_like', 'post', new.post_id);
  return null;
end;
$$;

comment on function public.notify_on_post_like() is
  'Tells the post''s author. A like on a post that is already gone notifies nobody: the lookup returns null and the helper refuses it.';

create or replace function public.notify_on_post_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  select p.author_id into v_author from public.posts p where p.id = new.post_id;
  perform public.create_notification(v_author, new.author_id, 'post_comment', 'post', new.post_id);
  return null;
end;
$$;

comment on function public.notify_on_post_comment() is
  'Tells the post''s author. A reply under somebody else''s comment notifies the post''s author, never that commenter: comment threads have no second level here.';

create or replace function public.notify_on_tribe_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_notification(
    new.user_id,
    new.invited_by,
    'tribe_invitation',
    'tribe',
    new.tribe_id
  );
  return null;
end;
$$;

comment on function public.notify_on_tribe_invitation() is
  'Tells the invitee. `invited_by` is null on every row a member created for themselves, and the helper refuses a null actor, so a self-service join notifies nobody.';

-- A request was approved: by `approve_tribe_membership`, or by
-- `invite_tribe_member` when a moderator answers an outstanding request with an
-- invitation. Both move the row pending -> active, and both are somebody else's
-- decision. Accepting an *invitation* moves invited -> active and is the
-- member's own act, so the trigger ignores it.
create or replace function public.notify_on_membership_approved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_notification(
    new.user_id,
    auth.uid(),
    'membership_approved',
    'tribe',
    new.tribe_id
  );
  return null;
end;
$$;

comment on function public.notify_on_membership_approved() is
  'Tells the member their request was approved. Needs no actor column: only `can_moderate_tribe` reaches the two functions that trigger it, and auth.uid() is the moderator who called one.';

create trigger follows_notify
  after insert on public.follows
  for each row execute function public.notify_on_follow();

create trigger post_likes_notify
  after insert on public.post_likes
  for each row execute function public.notify_on_post_like();

create trigger post_comments_notify
  after insert on public.post_comments
  for each row execute function public.notify_on_post_comment();

create trigger tribe_memberships_notify_invitation
  after insert on public.tribe_memberships
  for each row
  when (new.status = 'invited')
  execute function public.notify_on_tribe_invitation();

create trigger tribe_memberships_notify_approved
  after update on public.tribe_memberships
  for each row
  when (old.status = 'pending' and new.status = 'active')
  execute function public.notify_on_membership_approved();


-- ---------------------------------------------------------------------------
-- 4. The read model
-- ---------------------------------------------------------------------------
--
-- security_invoker, so public.notifications' own policy decides the rows and the
-- joins to profiles and tribes are filtered by their policies. That is what
-- makes the two rules below free: an actor the member may no longer read (a
-- block, a private profile) drops the row, and a subject they may no longer
-- open does the same.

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
  t.name as subject_tribe_name
from public.notifications n
join public.profiles ap on ap.id = n.actor_id
left join public.tribes t on t.id = n.subject_id and n.subject_type = 'tribe'
where (
    n.subject_id is null
    or (n.subject_type = 'post' and public.post_is_visible(n.subject_id))
    or (
      n.subject_type = 'tribe'
      and t.id is not null
      and (
        public.is_active_tribe_member(n.subject_id, auth.uid())
        or public.is_invited_to_tribe(n.subject_id, auth.uid())
      )
    )
  );

comment on view public.v_notification_list is
  'The bell''s read model: one row per notification whose actor the viewer can still read and whose subject the viewer can still open, newest first. The unread badge is counted through this view, so the number never claims an item the panel cannot draw.';


-- ---------------------------------------------------------------------------
-- 5. Privileges (explicit: never rely on project default privileges — see 0003)
-- ---------------------------------------------------------------------------

-- Read your own inbox; change only when you read it.
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke all on public.notifications from anon;

grant select on public.v_notification_list to authenticated;
revoke all on public.v_notification_list from anon;

-- The writer is internal. Revoking from `public` takes it from `authenticated`
-- too (every role is a member of PUBLIC), which is the point: nobody can call
-- it, and the definer triggers below, running as its owner, still can.
revoke execute on function public.create_notification(uuid, uuid, text, text, uuid) from public, anon;
