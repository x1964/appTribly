-- ===========================================================================
-- 0035 — Direct-message notifications
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Direct messages have a real event (a message row), a real recipient (the
-- other participant) and a real destination (`/messages?dm=<conversation>`).
-- 0021 deliberately left them out of the bell because the inbox already shows
-- an unread count per conversation. That is still true, but it means a member
-- who is reading the feed has no signal that a private message arrived until
-- they open Messages. The reference product treats a direct message as inbox
-- news, and Tribly already has the pieces.
--
-- This migration adds one kind and one subject type. The writer is still the
-- single helper from 0010: a trigger on the message row names the recipient and
-- the conversation; the helper refuses a self-notification and collapses
-- repeated unread messages from the same sender in the same conversation into
-- one row. Opening the conversation marks the notification read as well, so the
-- bell and the message read mark cannot disagree for long.
--
-- It does not store message text. The notification carries only the conversation
-- id; the panel draws "X sent you a message", and the destination re-checks that
-- the viewer is still a participant.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0034
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Widen the two constraints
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
    'direct_message'
  )
);

alter table public.notifications drop constraint notifications_subject_valid;
alter table public.notifications add constraint notifications_subject_valid check (
  (subject_type is null and subject_id is null)
  or (subject_type in ('post', 'tribe', 'circle', 'conversation') and subject_id is not null)
);

comment on constraint notifications_subject_valid on public.notifications is
  'A post, a tribe, a circle or a direct conversation names a subject the member can open; nothing else does.';

comment on column public.notifications.subject_type is
  'post: subject_id is a post the recipient wrote. tribe: a tribe the recipient belongs to or was invited to. circle: a circle the recipient belongs to. conversation: a direct conversation the recipient participates in. Null: the actor is the subject.';


-- ---------------------------------------------------------------------------
-- 2. The event
-- ---------------------------------------------------------------------------

-- The recipient is the participant who did not send the message. The actor is
-- the sender, taken from the row that was really written — never from a client
-- payload. A message in a conversation that has somehow lost its row notifies
-- nobody: the lookup returns null and the helper refuses it.
create or replace function public.notify_on_direct_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_a uuid;
  v_b uuid;
begin
  select c.member_a, c.member_b into v_a, v_b
  from public.direct_conversations c
  where c.id = new.conversation_id;

  perform public.create_notification(
    case when v_a = new.sender_id then v_b else v_a end,
    new.sender_id,
    'direct_message',
    'conversation',
    new.conversation_id
  );

  return null;
end;
$$;

comment on function public.notify_on_direct_message() is
  'Tells the other participant that a message arrived. One unread row per sender per conversation, because the existing partial unique index collapses repeats until it is read.';

create trigger direct_messages_notify
  after insert on public.direct_messages
  for each row execute function public.notify_on_direct_message();


-- ---------------------------------------------------------------------------
-- 3. Reading the conversation reads its notification
-- ---------------------------------------------------------------------------

-- The Messages workspace owns the conversation's read mark. When the member
-- opens the thread, `mark_direct_conversation_read` moves one side; when they
-- send a message, `touch_direct_conversation_on_message` moves their side to the
-- message they just wrote. Either act means that side has seen the conversation,
-- so its direct-message notification is no longer news.
--
-- Definer rights: this is bookkeeping on a table the member may only update one
-- column of. It only touches the recipient whose own read mark moved.
create or replace function public.mark_direct_message_notifications_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.a_last_read_at is distinct from old.a_last_read_at then
    update public.notifications
       set read_at = now()
     where recipient_id = new.member_a
       and kind = 'direct_message'
       and subject_type = 'conversation'
       and subject_id = new.id
       and read_at is null;
  end if;

  if new.b_last_read_at is distinct from old.b_last_read_at then
    update public.notifications
       set read_at = now()
     where recipient_id = new.member_b
       and kind = 'direct_message'
       and subject_type = 'conversation'
       and subject_id = new.id
       and read_at is null;
  end if;

  return null;
end;
$$;

comment on function public.mark_direct_message_notifications_read() is
  'Marks the moving member''s direct-message notification read when they open or write in the conversation. It never touches the other participant''s row.';

create trigger direct_conversations_notify_read
  after update of a_last_read_at, b_last_read_at on public.direct_conversations
  for each row execute function public.mark_direct_message_notifications_read();


-- ---------------------------------------------------------------------------
-- 4. The read model, with the conversation visibility test
-- ---------------------------------------------------------------------------

-- The columns the previous definition had keep their names and their places.
-- A conversation subject is returned only while the viewer is still one of its
-- participants and neither side has blocked the other, which is the same
-- predicate that protects the thread itself.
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
  'The bell''s read model: one row per notification whose actor the viewer can still read and whose subject the viewer can still open, newest first. The unread badge is counted through this view, so the number never claims an item the panel cannot draw. Direct-message rows disappear with the conversation or a block.';

grant select on public.v_notification_list to authenticated;
revoke all on public.v_notification_list from anon;
