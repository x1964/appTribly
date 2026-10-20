-- ===========================================================================
-- 0021 — Direct messages between friends
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `0007` gave a community one append-only chat. It deliberately did not give
-- members a private inbox, because a private inbox needs a rule about who may
-- open one. The product now has that rule: two people may message each other
-- when they are friends (`0011`). This file adds the smallest schema that makes
-- that true without inventing a second social graph.
--
-- What a conversation is
-- ----------------------
-- One row per pair of friends, with the pair stored in a canonical order
-- (`member_a < member_b`) and a unique pair index. That is the same shape
-- `friendships` uses to make a duplicate impossible in either direction: asking
-- twice, or both people opening the composer at once, lands on one conversation
-- instead of two.
--
-- A conversation is not "owned" by whoever created it. Both participants read
-- it, both may write in it while they are friends, and either may delete their
-- own messages. The pair order is a storage detail; the view below always
-- resolves "the other member" from `auth.uid()`.
--
-- Read state
-- ----------
-- Each side stores the instant they last read the conversation
-- (`a_last_read_at`, `b_last_read_at`). Two consequences follow, and both are
-- real facts rather than UI decoration:
--
--   * the inbox's unread count is messages from the other member newer than the
--     viewer's own mark;
--   * an outgoing message's read receipt is true when the other member's mark is
--     at or after the message.
--
-- A message sender marks their own side up to the message they just wrote in the
-- same statement (trigger below), so sending never leaves the sender with a
-- phantom unread. Opening a conversation marks the viewer's side through
-- `mark_direct_conversation_read`.
--
-- Who may write it
-- ----------------
-- `public.direct_conversations` has a SELECT policy and no INSERT / UPDATE /
-- DELETE policy or privilege. Every conversation is created by
-- `start_direct_conversation`, which re-derives the caller from `auth.uid()` and
-- refuses a non-friend, a block, and the caller themselves.
--
-- `public.direct_messages` is append-only. Its INSERT policy requires the sender
-- to be the caller, the caller to be a participant, and the two participants to
-- still be friends with no block between them. A tampered `sender_id`, a
-- conversation the caller is not in, and a message to a former friend are all
-- refused by the database even if the application is bypassed.
--
-- The SELECT policies also hide a conversation once either participant blocks
-- the other. Blocking means "we do not appear to each other"; keeping a readable
-- archive of the conversation would contradict that.
--
-- What this migration does NOT do
-- -------------------------------
-- No group direct messages, no attachments, no reactions, no edits, no
-- forwarding. A message is either what was sent or it is gone. It also does not
-- notify on a new message: the unread count is read from the conversation list,
-- and a notification kind without a dedicated moderation surface would be a
-- second, weaker inbox.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0020
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The conversation and its messages
-- ---------------------------------------------------------------------------

create table public.direct_conversations (
  id uuid primary key default gen_random_uuid(),
  member_a uuid not null references public.profiles (id) on delete cascade,
  member_b uuid not null references public.profiles (id) on delete cascade,
  -- Null is not allowed: a brand-new conversation has been read by neither side
  -- yet, and `now()` is the instant that becomes true for both.
  a_last_read_at timestamptz not null default now(),
  b_last_read_at timestamptz not null default now(),
  created_at timestamptz not null default now(),

  constraint direct_conversations_not_self check (member_a <> member_b),
  constraint direct_conversations_ordered check (member_a < member_b)
);

comment on table public.direct_conversations is
  'One private conversation per pair of friends, stored in canonical member order. Created only by start_direct_conversation(); readable only by its two participants and only while neither has blocked the other.';
comment on column public.direct_conversations.a_last_read_at is
  'When member_a last read the conversation. Drives their unread count and the read receipt member_b sees.';
comment on column public.direct_conversations.b_last_read_at is
  'When member_b last read the conversation. Drives their unread count and the read receipt member_a sees.';

create unique index direct_conversations_pair_idx
  on public.direct_conversations (member_a, member_b);

create index direct_conversations_member_a_created_idx
  on public.direct_conversations (member_a, created_at desc);
create index direct_conversations_member_b_created_idx
  on public.direct_conversations (member_b, created_at desc);

create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.direct_conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  client_id uuid,
  created_at timestamptz not null default now(),

  constraint direct_messages_body_length check (char_length(body) between 1 and 2000),
  constraint direct_messages_body_not_blank check (btrim(body) <> '')
);

comment on table public.direct_messages is
  'Append-only messages inside a direct conversation. Readable by the two participants; written only by the caller as themselves, and only while the pair are friends.';
comment on column public.direct_messages.client_id is
  'Idempotency key from the composer. Makes a retried send harmless and lets the chat recognise its own optimistic echo.';

create index direct_messages_conversation_created_idx
  on public.direct_messages (conversation_id, created_at desc, id desc);

create index direct_messages_sender_created_idx
  on public.direct_messages (sender_id, created_at desc);

create unique index direct_messages_client_id_idx
  on public.direct_messages (conversation_id, client_id)
  where client_id is not null;


-- ---------------------------------------------------------------------------
-- 2. The one question the policies and views ask
-- ---------------------------------------------------------------------------

-- A participant of an unblocked conversation. Definer rights are needed because
-- the policy on direct_messages must answer this before RLS on the conversation
-- would let it look; the answer still only concerns the caller.
create or replace function public.is_direct_conversation_participant(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.direct_conversations c
    where c.id = p_conversation
      and (c.member_a = auth.uid() or c.member_b = auth.uid())
      and not public.blocks_exist_between(c.member_a, c.member_b)
  );
$$;

comment on function public.is_direct_conversation_participant(uuid) is
  'True when the caller is one of the two participants and neither has blocked the other. Never answers about a conversation the caller is not in.';

-- May the caller write into this conversation right now? This is the same rule
-- the INSERT policy applies, exposed so the conversation view can draw a
-- disabled composer honestly after a friendship ends.
create or replace function public.direct_conversation_can_send(p_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.direct_conversations c
    where c.id = p_conversation
      and (c.member_a = auth.uid() or c.member_b = auth.uid())
      and not public.blocks_exist_between(c.member_a, c.member_b)
      and public.friendship_status(
        auth.uid(),
        case
          when c.member_a = auth.uid() then c.member_b
          else c.member_a
        end
      ) = 'friends'
  );
$$;

comment on function public.direct_conversation_can_send(uuid) is
  'True when the caller is a participant, neither side has blocked the other, and the two are still friends. The INSERT policy and the disabled composer read the same answer.';


-- ---------------------------------------------------------------------------
-- 3. Row Level Security
-- ---------------------------------------------------------------------------

alter table public.direct_conversations enable row level security;
alter table public.direct_messages enable row level security;

-- A participant reads the conversation. A block hides it from both sides.
create policy direct_conversations_select_participant on public.direct_conversations
  for select to authenticated
  using (
    (member_a = auth.uid() or member_b = auth.uid())
    and not public.blocks_exist_between(member_a, member_b)
  );

-- No INSERT / UPDATE / DELETE policy: insertion is `start_direct_conversation`,
-- and read state is `mark_direct_conversation_read`.

create policy direct_messages_select_participant on public.direct_messages
  for select to authenticated
  using (public.is_direct_conversation_participant(conversation_id));

-- The sender is always the caller. Friendship is checked at write time, not at
-- conversation creation time, so unfriending stops new messages without
-- deleting the history the two already wrote.
create policy direct_messages_insert_participant on public.direct_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.direct_conversation_can_send(conversation_id)
  );

-- A member may remove their own message and nobody else's. There is no UPDATE
-- policy or privilege: a message is either what was sent or it is gone.
create policy direct_messages_delete_own on public.direct_messages
  for delete to authenticated
  using (
    sender_id = auth.uid()
    and public.is_direct_conversation_participant(conversation_id)
  );


-- ---------------------------------------------------------------------------
-- 4. Starting a conversation
-- ---------------------------------------------------------------------------

-- Returns the existing conversation when the pair already have one, so opening
-- a friend from the picker never creates a duplicate thread.
create or replace function public.start_direct_conversation(p_member uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_a uuid;
  v_b uuid;
  v_id uuid;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if p_member is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_member = v_viewer then
    raise exception 'CANNOT_MESSAGE_SELF' using errcode = '22023';
  end if;

  if public.blocks_exist_between(v_viewer, p_member) then
    raise exception 'BLOCKED_RELATIONSHIP' using errcode = '42501';
  end if;

  if public.friendship_status(v_viewer, p_member) <> 'friends' then
    raise exception 'NOT_FRIENDS' using errcode = '42501';
  end if;

  v_a := least(v_viewer, p_member);
  v_b := greatest(v_viewer, p_member);

  insert into public.direct_conversations (member_a, member_b)
  values (v_a, v_b)
  on conflict (member_a, member_b) do nothing;

  select c.id into v_id
  from public.direct_conversations c
  where c.member_a = v_a
    and c.member_b = v_b;

  return v_id;
end;
$$;

comment on function public.start_direct_conversation(uuid) is
  'Opens (or returns) the direct conversation between the caller and one friend. Refuses self, a block, and a non-friend. The caller is always auth.uid().';


-- ---------------------------------------------------------------------------
-- 5. Read state and message side effects
-- ---------------------------------------------------------------------------

-- Only the caller's own side is moved. The other participant's read mark cannot
-- be raised by this call, so a read receipt cannot be forged.
create or replace function public.mark_direct_conversation_read(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_updated uuid;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  update public.direct_conversations
     set a_last_read_at = case
           when member_a = v_viewer then now()
           else a_last_read_at
         end,
         b_last_read_at = case
           when member_b = v_viewer then now()
           else b_last_read_at
         end
   where id = p_conversation
     and (member_a = v_viewer or member_b = v_viewer)
  returning id into v_updated;

  if v_updated is null then
    raise exception 'CONVERSATION_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.mark_direct_conversation_read(uuid) is
  'Marks the caller''s side of one conversation as read. Refuses a conversation the caller is not in.';

-- A sender is necessarily reading the thread they just wrote in. Move their
-- side to the message timestamp (never backwards), so a message from themselves
-- can never appear as an unread message in their own inbox.
create or replace function public.touch_direct_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.direct_conversations
     set a_last_read_at = case
           when member_a = new.sender_id
             then greatest(a_last_read_at, new.created_at)
           else a_last_read_at
         end,
         b_last_read_at = case
           when member_b = new.sender_id
             then greatest(b_last_read_at, new.created_at)
           else b_last_read_at
         end
   where id = new.conversation_id;

  return new;
end;
$$;

comment on function public.touch_direct_conversation_on_message() is
  'Moves the sender''s read mark to the message they just wrote, never backwards. Definer rights: this is bookkeeping on a row the sender may not update directly.';

create trigger direct_messages_touch_conversation
  after insert on public.direct_messages
  for each row execute function public.touch_direct_conversation_on_message();

-- Same abuse guard as the community chat: 20 messages per minute across every
-- direct conversation, so it stops a script rather than a conversation.
create or replace function public.enforce_direct_message_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
  from public.direct_messages m
  where m.sender_id = new.sender_id
    and m.created_at > now() - interval '1 minute';

  if v_recent >= 20 then
    raise exception 'MESSAGE_RATE_LIMITED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.enforce_direct_message_rate_limit() is
  'Rejects more than 20 direct messages per minute per sender. Definer rights: the count must see every message, not only the ones RLS would show.';

create trigger direct_messages_enforce_rate_limit
  before insert on public.direct_messages
  for each row execute function public.enforce_direct_message_rate_limit();


-- ---------------------------------------------------------------------------
-- 6. Read models
-- ---------------------------------------------------------------------------

-- The inbox. `other` is resolved from auth.uid(), so the same row describes the
-- conversation from either participant's side. The lateral reads are one query
-- each inside the view; they are covered by the conversation/time index, and
-- the alternative — asking the client to fetch a preview per row — would be the
-- same number of reads with more latency.
create or replace view public.v_direct_conversation_list
with (security_invoker = true)
as
select
  c.id,
  c.created_at,
  case
    when c.member_a = auth.uid() then c.member_b
    else c.member_a
  end as other_id,
  other.username as other_username,
  other.display_name as other_display_name,
  other.avatar_path as other_avatar_path,
  other.primary_role as other_primary_role,
  lm.id as last_message_id,
  lm.body as last_message_body,
  lm.sender_id as last_message_sender_id,
  lm.created_at as last_message_at,
  coalesce(unread.unread_count, 0)::integer as unread_count,
  public.direct_conversation_can_send(c.id) as can_send
from public.direct_conversations c
left join public.profiles other
  on other.id = case
    when c.member_a = auth.uid() then c.member_b
    else c.member_a
  end
left join lateral (
  select m.id, m.body, m.sender_id, m.created_at
  from public.direct_messages m
  where m.conversation_id = c.id
  order by m.created_at desc, m.id desc
  limit 1
) lm on true
left join lateral (
  select count(*)::integer as unread_count
  from public.direct_messages m
  where m.conversation_id = c.id
    and m.sender_id <> auth.uid()
    and m.created_at > case
      when c.member_a = auth.uid() then c.a_last_read_at
      else c.b_last_read_at
    end
) unread on true
where c.member_a = auth.uid() or c.member_b = auth.uid();

comment on view public.v_direct_conversation_list is
  'The caller''s direct conversations, seen from their side: the other participant, the newest message (if any), the real unread count, and whether the caller may still send. Never returns a conversation the caller is not in.';

-- One message with its author resolved and the read receipt for an outgoing
-- message. Incoming messages carry `is_read = null`: the column means "the
-- recipient has read what the viewer sent", not a general status on every row.
create or replace view public.v_direct_message_list
with (security_invoker = true)
as
select
  m.id,
  m.conversation_id,
  m.sender_id,
  m.client_id,
  m.body,
  m.created_at,
  p.username as author_username,
  p.display_name as author_display_name,
  p.avatar_path as author_avatar_path,
  (m.sender_id = auth.uid()) as is_author,
  case
    when m.sender_id <> auth.uid() then null
    when c.member_a = auth.uid() then c.b_last_read_at >= m.created_at
    else c.a_last_read_at >= m.created_at
  end as is_read
from public.direct_messages m
join public.direct_conversations c on c.id = m.conversation_id
left join public.profiles p on p.id = m.sender_id;

comment on view public.v_direct_message_list is
  'Direct messages with the author resolved and a real read receipt on outgoing rows. RLS on direct_messages decides which rows exist for the viewer.';


-- ---------------------------------------------------------------------------
-- 7. Privileges
-- ---------------------------------------------------------------------------

-- Conversations are read-only to the application; writing is the two functions.
grant select on public.direct_conversations to authenticated;
revoke insert, update, delete on public.direct_conversations from anon, authenticated;
revoke all on public.direct_conversations from anon;

-- Messages are append-only and deletable by their sender. No update privilege.
grant select, insert, delete on public.direct_messages to authenticated;
revoke update on public.direct_messages from anon, authenticated;
revoke all on public.direct_messages from anon;

grant select on public.v_direct_conversation_list to authenticated;
grant select on public.v_direct_message_list to authenticated;
revoke all on public.v_direct_conversation_list from anon;
revoke all on public.v_direct_message_list from anon;

revoke execute on function public.is_direct_conversation_participant(uuid) from public, anon;
revoke execute on function public.direct_conversation_can_send(uuid) from public, anon;
revoke execute on function public.start_direct_conversation(uuid) from public, anon;
revoke execute on function public.mark_direct_conversation_read(uuid) from public, anon;

grant execute on function public.is_direct_conversation_participant(uuid) to authenticated;
grant execute on function public.direct_conversation_can_send(uuid) to authenticated;
grant execute on function public.start_direct_conversation(uuid) to authenticated;
grant execute on function public.mark_direct_conversation_read(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 8. Realtime
-- ---------------------------------------------------------------------------
-- Both tables are needed: inserts for new messages, updates for the read receipt
-- and the unread count. Realtime evaluates the same policies as a normal query,
-- because the subscriber connects with the member's own JWT.

alter table public.direct_messages replica identity full;
alter table public.direct_conversations replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'direct_messages'
    ) then
      alter publication supabase_realtime add table public.direct_messages;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'direct_conversations'
    ) then
      alter publication supabase_realtime add table public.direct_conversations;
    end if;
  end if;
end;
$$;
