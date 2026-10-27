-- ===========================================================================
-- 0047 - Leaf, the assistant's conversation history
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Leaf answers from Tribly's own data (members, communities, events). The
-- answer itself needs no new schema: every card and every sentence is built
-- from rows the member can already read under RLS. What the product has never
-- had is a place to keep the conversation, so a member can close the tab and
-- come back to the question they asked.
--
-- Two narrow tables and one writer:
--
--   * `leaf_conversations` — one row per conversation, owned by one member.
--   * `leaf_messages`      — the turns, with the assistant's cards stored as a
--                            JSON snapshot of the rows it was allowed to see at
--                            that moment.
--
-- The assistant is not a privilege boundary. It reads through the member's own
-- client (`createSupabaseServerClient()`), so `v_profile_discovery`,
-- `v_tribe_listing` and `v_cowork_session_listing` apply exactly the same RLS
-- they apply to the pages. This migration only persists what was already
-- visible.
--
-- Why the writes are a function
-- ----------------------------
-- A turn is two rows (the member's question and Leaf's reply) plus a bump of
-- the conversation's `updated_at`. That is a composite write, so it belongs in
-- one `security definer` function: it re-derives the caller from `auth.uid()`,
-- never accepts an owner id, enforces a per-member rate limit and a per-
-- conversation cap atomically, and refuses a conversation that belongs to
-- somebody else. The tables themselves have SELECT-only privileges and no
-- INSERT/UPDATE/DELETE policies, so the function is the only door.
--
-- `leaf_messages.cards` is deliberately a snapshot, not a join: a card is a
-- link to a member, community or event that existed when the answer was given.
-- Re-deriving old results later would let a deleted community reappear in
-- history, or hide what the member was actually shown.
--
-- A deployment that has not applied this migration still answers from real
-- data; `src/features/leaf` detects the missing relation/function and reports
-- the conversation as unsaved instead of failing the question.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0046
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 0. `/leaf` is a product route, so it can never be a username
-- ---------------------------------------------------------------------------

-- Mirrors RESERVED_USERNAMES in src/lib/constants.ts (0032 owns the list). The
-- assistant has its own top-level address, so a member named "leaf" would be
-- shadowed by it exactly like a member named "events".
create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(coalesce(candidate, ''))) in (
    'about', 'account', 'admin', 'api', 'assessment', 'auth', 'connections',
    'dashboard', 'discover', 'error', 'events', 'feed', 'feedback',
    'forgot-password', 'friends', 'help', 'irl', 'leaf', 'login', 'logout',
    'me', 'members', 'messages', 'new', 'not-found', 'onboarding', 'privacy',
    'reset-password', 'sessions', 'settings', 'sign-out', 'sign-up', 'support',
    'terms', 'tribly', 'tribes'
  );
$$;

comment on function public.is_reserved_username(text) is
  'True when a username would collide with one of the app''s own top-level routes. Mirrors RESERVED_USERNAMES in src/lib/constants.ts.';

revoke execute on function public.is_reserved_username(text) from public;

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table public.leaf_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null
    check (char_length(btrim(title)) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.leaf_conversations is
  'One Leaf conversation, owned by one member. Reads are own-row only; writes go through append_leaf_turn().';

create table public.leaf_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null
    references public.leaf_conversations(id) on delete cascade,
  role text not null
    check (role in ('user', 'assistant')),
  body text not null
    check (char_length(body) between 1 and 6000),
  intent text
    check (
      intent is null
      or intent in ('people', 'communities', 'events', 'plan', 'overview')
    ),
  -- The typed card list Leaf showed beside this reply. An array, capped at the
  -- eight cards the interface can draw. The server validates every card again
  -- before rendering; this check is only the shape.
  cards jsonb not null default '[]'::jsonb
    check (jsonb_typeof(cards) = 'array' and jsonb_array_length(cards) <= 8),
  created_at timestamptz not null default now()
);

comment on table public.leaf_messages is
  'The turns of a Leaf conversation. Readable by the conversation owner; written only by append_leaf_turn().';

create index leaf_conversations_owner_updated_idx
  on public.leaf_conversations (owner_id, updated_at desc);

create index leaf_messages_conversation_created_idx
  on public.leaf_messages (conversation_id, created_at asc, id asc);

-- ---------------------------------------------------------------------------
-- 2. Row Level Security: own rows only, read-only
-- ---------------------------------------------------------------------------

alter table public.leaf_conversations enable row level security;
alter table public.leaf_messages enable row level security;

create policy leaf_conversations_select_own
  on public.leaf_conversations
  for select
  to authenticated
  using (owner_id = auth.uid());

create policy leaf_messages_select_own
  on public.leaf_messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.leaf_conversations c
      where c.id = conversation_id
        and c.owner_id = auth.uid()
    )
  );

-- No INSERT/UPDATE/DELETE policy exists on either table on purpose. The only
-- writer is the security definer function below.
revoke all on public.leaf_conversations from public, anon, authenticated;
revoke all on public.leaf_messages from public, anon, authenticated;
grant select on public.leaf_conversations to authenticated;
grant select on public.leaf_messages to authenticated;

-- ---------------------------------------------------------------------------
-- 3. The one writer: one turn, two rows, one transaction
-- ---------------------------------------------------------------------------

create or replace function public.append_leaf_turn(
  p_conversation_id uuid,
  p_user_body text,
  p_assistant_body text,
  p_intent text,
  p_cards jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_conversation_id uuid;
  v_owner_id uuid;
  v_turn_count integer;
  v_recent_count integer;
  v_user text := btrim(coalesce(p_user_body, ''));
  v_assistant text := btrim(coalesce(p_assistant_body, ''));
  v_cards jsonb := coalesce(p_cards, '[]'::jsonb);
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if char_length(v_user) < 2 or char_length(v_user) > 2000 then
    raise exception 'LEAF_MESSAGE_INVALID' using errcode = '22023';
  end if;

  if char_length(v_assistant) < 1 or char_length(v_assistant) > 6000 then
    raise exception 'LEAF_MESSAGE_INVALID' using errcode = '22023';
  end if;

  if p_intent is not null
     and p_intent not in ('people', 'communities', 'events', 'plan', 'overview') then
    raise exception 'LEAF_MESSAGE_INVALID' using errcode = '22023';
  end if;

  if jsonb_typeof(v_cards) <> 'array' or jsonb_array_length(v_cards) > 8 then
    raise exception 'LEAF_MESSAGE_INVALID' using errcode = '22023';
  end if;

  -- A member may start a conversation or continue one, never write into
  -- somebody else's. `for update` serialises two turns in the same thread so the
  -- cap below cannot be raced.
  if p_conversation_id is null then
    insert into public.leaf_conversations (owner_id, title)
    values (
      v_caller,
      left(regexp_replace(v_user, '\s+', ' ', 'g'), 80)
    )
    returning id into v_conversation_id;
  else
    select c.owner_id
      into v_owner_id
    from public.leaf_conversations c
    where c.id = p_conversation_id
    for update;

    if not found then
      raise exception 'LEAF_CONVERSATION_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_owner_id <> v_caller then
      raise exception 'NOT_AUTHORIZED' using errcode = '42501';
    end if;

    v_conversation_id := p_conversation_id;
  end if;

  -- Per-member rate limit, inside the same transaction as the write. The
  -- Server Action has a cheap in-process guard too; this is the one that
  -- survives a restart or a second instance.
  select count(*)
    into v_recent_count
  from public.leaf_messages m
  join public.leaf_conversations c on c.id = m.conversation_id
  where c.owner_id = v_caller
    and m.role = 'user'
    and m.created_at > now() - interval '1 minute';

  if v_recent_count >= 10 then
    raise exception 'LEAF_RATE_LIMITED' using errcode = 'P0001';
  end if;

  select count(*)
    into v_turn_count
  from public.leaf_messages m
  where m.conversation_id = v_conversation_id;

  if v_turn_count >= 200 then
    raise exception 'LEAF_CONVERSATION_FULL' using errcode = 'P0001';
  end if;

  insert into public.leaf_messages (conversation_id, role, body, intent, cards)
  values (v_conversation_id, 'user', v_user, p_intent, '[]'::jsonb);

  insert into public.leaf_messages (conversation_id, role, body, intent, cards)
  values (v_conversation_id, 'assistant', v_assistant, p_intent, v_cards);

  update public.leaf_conversations
     set updated_at = now()
   where id = v_conversation_id;

  return v_conversation_id;
end;
$$;

comment on function public.append_leaf_turn(uuid, text, text, text, jsonb) is
  'Stores one Leaf turn (the member question and the assistant reply) and returns the conversation id. The caller comes from auth.uid(); ownership, rate limits and the per-conversation cap are enforced here, in one transaction.';

revoke execute on function public.append_leaf_turn(uuid, text, text, text, jsonb)
  from public, anon;
grant execute on function public.append_leaf_turn(uuid, text, text, text, jsonb)
  to authenticated;
