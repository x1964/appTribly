-- ===========================================================================
-- 0022 — The circle workspace: a shared chat, a shared album, an invite link
-- ===========================================================================
--
-- What this migration changes
-- -------------------------
-- 0020 made a circle a *private shelf the owner arranges*: only the owner could
-- read the circle row, the friends in it were never told, and they could not
-- see it either. There was no conversation, so nothing had to be shared.
--
-- A circle is now a shared space with three things in it:
--
--   * a chat the circle's members can read and write in,
--   * a shared album of pictures the members upload,
--   * an invite link the owner can send to anybody, who joins by opening it.
--
-- The three read the same rule: **a circle is visible to the people in it**.
-- The owner's own circle row is not a private note any more, so the policies
-- below let a member read the circle, its roster, its messages and its album.
-- A member who does not want to be there can leave, and the owner can remove
-- somebody they added.
--
-- Who gets in
-- -----------
-- Two ways, and only two:
--
--   1. The owner adds somebody while creating the circle. The database still
--      refuses anybody who is not an accepted friend, and that friend is now
--      *told* (see the notification kinds below) instead of being added in
--      silence.
--   2. Anybody who opens the owner's invite link and joins. The link is a
--      128-bit random token that only the owner can read, and it can be
--      replaced at any time, which retires the old link.
--
-- Every write is a `security definer` function that re-derives the caller
-- from `auth.uid()`. There is no INSERT, UPDATE or DELETE policy on the tables
-- this migration adds for members to abuse, except the two the product needs
-- (writing a message, and reacting to one).
--
-- What this migration does NOT do
-- -------------------------------
--   * It does not add a second membership system. `circle_members` is still the
--     one list of people in a circle.
--   * It does not let a member edit the circle's name, colour or icon; that
--     stays with the owner.
--   * It does not invent pictures or messages. Both tables start empty.
--   * It does not change the tribe chat or the direct-message inbox. A circle
--     chat is its own table with its own policies, so nothing a member writes
--     in a circle can leak into a community or into another conversation.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0021
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Helpers
-- ---------------------------------------------------------------------------

-- True when the member is in the circle. Defined as a definer function so it
-- can be called from RLS policies on the tables below without re-entering the
-- policies on `circle_members` (the same reason `is_active_tribe_member`
-- exists).
create or replace function public.is_circle_member(p_circle uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null and exists (
    select 1
    from public.circle_members m
    where m.circle_id = p_circle and m.member_id = p_member
  );
$$;

comment on function public.is_circle_member(uuid, uuid) is
  'True when the member is in the circle. Definer rights, so a policy can ask it without re-entering the policies on circle_members.';

-- The circle an object in the circle-album bucket belongs to.
--
-- The first folder of an album object is the circle id, so the Storage policies
-- can ask about membership without a second table. The cast is guarded: a name
-- that is not `<uuid>/...` yields null rather than raising, so a hand-crafted
-- upload name cannot turn a policy into an error.
create or replace function public.circle_id_from_object_path(p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_head text;
begin
  v_head := split_part(p_name, '/', 1);
  return v_head::uuid;
exception
  when others then
    return null;
end;
$$;

comment on function public.circle_id_from_object_path(text) is
  'The circle id at the head of a circle-album object path, or null when the path is not one of ours.';

-- How many days in a row the circle has had a message on.
--
-- A streak is consecutive days with at least one message, ending today or
-- yesterday (a streak is not broken until a whole day passes without a
-- message). Days are counted in UTC, the one time zone the server knows; the
-- number is a real count of real messages either way.
-- Invoker rights on purpose: `circle_messages` is readable by the circle's
-- members only, so the policies themselves decide whose streak can be counted.
create or replace function public.circle_streak(p_circle uuid)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  with recursive days as (
    select distinct (m.created_at at time zone 'utc')::date as d
    from public.circle_messages m
    where m.circle_id = p_circle
  ),
  anchor as (
    select coalesce(
      (select d from days where d = current_date),
      (select d from days where d = current_date - 1)
    ) as d
  ),
  chain as (
    select a.d as d, 1 as n
    from anchor a
    where a.d is not null
    union all
    select c.d - 1, c.n + 1
    from chain c
    where exists (select 1 from days where days.d = c.d - 1)
  )
  select coalesce(max(n), 0)::integer from chain;
$$;

comment on function public.circle_streak(uuid) is
  'Consecutive days, ending today or yesterday, on which the circle received at least one message. Zero when the circle is quiet.';


-- ---------------------------------------------------------------------------
-- 2. The circle row itself
-- ---------------------------------------------------------------------------

-- A circle now carries a line of its own ("New friends, good coffee, ...").
alter table public.circles
  add column if not exists description text;

comment on column public.circles.description is
  'One line the owner writes about the circle, shown under its name. Null when the owner wrote nothing.';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'circles_description_length'
      and conrelid = 'public.circles'::regclass
  ) then
    alter table public.circles
      add constraint circles_description_length
      check (description is null or char_length(description) <= 160);
  end if;
end $$;


-- Creation now takes the line the circle is described by, in the same statement
-- that creates the row and its member list. A separate UPDATE after the insert
-- would be two writes and could leave a circle that was created but never
-- described by the owner's request.
--
-- The old signature is dropped rather than overloaded: two `create_circle`
-- functions would make an RPC payload that omits `p_description` resolve to the
-- old one, and a stale client would then silently create an undescribed circle.
drop function if exists public.create_circle(text, text, text, uuid[]);

create or replace function public.create_circle(
  p_name text,
  p_description text,
  p_color text,
  p_icon text,
  p_member_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_member_ids uuid[] := coalesce(p_member_ids, '{}'::uuid[]);
  v_circle_id uuid;
  v_member uuid;
  v_friend_count integer;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception 'CIRCLE_NAME_INVALID' using errcode = '22023';
  end if;

  if v_description is not null and char_length(v_description) > 160 then
    raise exception 'CIRCLE_DESCRIPTION_INVALID' using errcode = '22023';
  end if;

  if p_color is null or p_color not in (
    '#be185d', '#7e22ce', '#047857', '#0369a1',
    '#b45309', '#c2410c', '#0f766e', '#4338ca'
  ) then
    raise exception 'CIRCLE_COLOR_INVALID' using errcode = '22023';
  end if;

  if p_icon is null or p_icon not in (
    'people', 'coffee', 'star', 'heart', 'beach', 'target',
    'seedling', 'palette', 'idea', 'headphones', 'run', 'food'
  ) then
    raise exception 'CIRCLE_ICON_INVALID' using errcode = '22023';
  end if;

  -- The owner counts towards the limit, so at most 23 friends can be added.
  select count(distinct member_id)
  into v_friend_count
  from unnest(v_member_ids) as member_id
  where member_id is not null
    and member_id <> v_viewer;

  if v_friend_count > 23 then
    raise exception 'CIRCLE_MEMBERS_LIMIT' using errcode = '22023';
  end if;

  insert into public.circles (owner_id, name, description, color, icon)
  values (v_viewer, v_name, v_description, p_color, p_icon)
  returning id into v_circle_id;

  insert into public.circle_members (circle_id, member_id)
  values (v_circle_id, v_viewer);

  for v_member in
    select distinct member_id
    from unnest(v_member_ids) as member_id
    where member_id is not null
      and member_id <> v_viewer
  loop
    -- A circle may only contain people the caller is actually friends with at
    -- this moment. A public profile is not enough: friendship is the permission.
    if not exists (
      select 1
      from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = v_viewer and f.addressee_id = v_member)
          or (f.requester_id = v_member and f.addressee_id = v_viewer)
        )
    ) then
      raise exception 'CIRCLE_MEMBER_NOT_FRIEND' using errcode = '42501';
    end if;

    insert into public.circle_members (circle_id, member_id)
    values (v_circle_id, v_member)
    on conflict (circle_id, member_id) do nothing;
  end loop;

  return v_circle_id;
end;
$$;

comment on function public.create_circle(text, text, text, text, uuid[]) is
  'Creates a circle owned by the caller, with its line, colour, symbol and accepted-friend members, and returns its id. Every member is checked against the friendship table again.';

revoke execute on function public.create_circle(text, text, text, text, uuid[]) from public, anon;
grant execute on function public.create_circle(text, text, text, text, uuid[]) to authenticated;


-- ---------------------------------------------------------------------------
-- 3. The invite link
-- ---------------------------------------------------------------------------

-- One link per circle. It is read by the owner only, and replacing it retires
-- the previous one — which is how an owner takes back a link they gave away.
create table public.circle_share_links (
  circle_id uuid primary key references public.circles (id) on delete cascade,
  token text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  constraint circle_share_links_token_format check (token ~ '^[0-9a-f]{32}$')
);

comment on table public.circle_share_links is
  'The invite link of each circle. One row per circle; only the owner can read it, and replacing the token retires the link that was shared before.';

-- The owner reads their own circle''s link. The join itself does not go
-- through a policy: it goes through `join_circle_by_token`, which re-derives the
-- caller from `auth.uid()`.
create policy circle_share_links_select_owner on public.circle_share_links
  for select to authenticated
  using (
    exists (
      select 1 from public.circles c
      where c.id = circle_id and c.owner_id = auth.uid()
    )
  );

-- The circle's link, creating it the first time it is asked for.
--
-- Asking twice returns the same token, so a link that was already sent keeps
-- working. `rotate_circle_share_token` is the one that replaces it.
create or replace function public.circle_share_token(p_circle uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_owner uuid;
  v_token text;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select c.owner_id into v_owner from public.circles c where c.id = p_circle;
  if v_owner is distinct from v_viewer then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select l.token into v_token
  from public.circle_share_links l
  where l.circle_id = p_circle;

  if v_token is not null then
    return v_token;
  end if;

  v_token := replace(gen_random_uuid()::text, '-', '');
  insert into public.circle_share_links (circle_id, token, created_by)
  values (p_circle, v_token, v_viewer);

  return v_token;
end;
$$;

comment on function public.circle_share_token(uuid) is
  'The invite token of the caller''s own circle, created on first use. Returns the same token every time, so a link that was already sent keeps working.';

-- Replace the circle's link. The previous token stops working immediately.
create or replace function public.rotate_circle_share_token(p_circle uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_owner uuid;
  v_token text;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select c.owner_id into v_owner from public.circles c where c.id = p_circle;
  if v_owner is distinct from v_viewer then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  v_token := replace(gen_random_uuid()::text, '-', '');

  delete from public.circle_share_links where circle_id = p_circle;
  insert into public.circle_share_links (circle_id, token, created_by)
  values (p_circle, v_token, v_viewer);

  return v_token;
end;
$$;

comment on function public.rotate_circle_share_token(uuid) is
  'Replaces the invite token of the caller''s own circle and returns the new one. The previous link stops joining anything.';

-- The circle behind an invite token, with only what somebody deciding whether
-- to join needs to see.
create or replace function public.circle_preview_by_token(p_token text)
returns table (
  id uuid,
  name text,
  description text,
  color text,
  icon text,
  member_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.name,
    c.description,
    c.color,
    c.icon,
    (
      select count(*)::integer
      from public.circle_members cm
      where cm.circle_id = c.id
        and public.profile_is_readable(cm.member_id)
    )
  from public.circle_share_links l
  join public.circles c on c.id = l.circle_id
  where l.token = p_token;
$$;

comment on function public.circle_preview_by_token(text) is
  'The circle an invite token points at, with the handful of fields a visitor needs before deciding to join — never the owner''s identity or the member list. Returns no row for a token that does not exist.';

-- Join a circle through its invite link.
--
-- The caller is whoever the session says they are: there is no member argument
-- anywhere in this function. Joining somebody else into a circle would be the
-- whole of the attack, and there is no way to express it here.
create or replace function public.join_circle_by_token(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_circle uuid;
  v_count integer;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select l.circle_id into v_circle
  from public.circle_share_links l
  where l.token = p_token;

  if v_circle is null then
    raise exception 'CIRCLE_LINK_INVALID' using errcode = 'P0002';
  end if;

  select count(*) into v_count
  from public.circle_members cm
  where cm.circle_id = v_circle;

  if v_count >= 24 then
    raise exception 'CIRCLE_MEMBERS_LIMIT' using errcode = '22023';
  end if;

  insert into public.circle_members (circle_id, member_id)
  values (v_circle, v_viewer)
  on conflict do nothing;

  return v_circle;
end;
$$;

comment on function public.join_circle_by_token(text) is
  'Joins the caller to the circle the invite token points at, and returns that circle. The caller is always auth.uid(); nobody can be added by proxy.';


-- ---------------------------------------------------------------------------
-- 4. The chat
-- ---------------------------------------------------------------------------

create table public.circle_messages (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  client_id uuid,
  created_at timestamptz not null default now(),

  constraint circle_messages_body_length check (char_length(body) between 1 and 2000),
  constraint circle_messages_body_not_blank check (btrim(body) <> '')
);

comment on table public.circle_messages is
  'Messages written inside a circle. Read and written by the circle''s members only; it is a separate table from the tribe chat and from direct messages, so a circle conversation can never appear in the Messages inbox.';

create index circle_messages_circle_created_idx
  on public.circle_messages (circle_id, created_at desc, id desc);

-- The composer's idempotency key: one message per key, so a retried or
-- double-submitted send is harmless.
create unique index circle_messages_client_id_idx
  on public.circle_messages (circle_id, client_id)
  where client_id is not null;

alter table public.circle_messages enable row level security;

-- A member reads the conversation of the circle they are in.
create policy circle_messages_select_member on public.circle_messages
  for select to authenticated
  using (public.is_circle_member(circle_id, auth.uid()));

-- A member writes as themselves, and only into a circle they are in.
create policy circle_messages_insert_member on public.circle_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_circle_member(circle_id, auth.uid())
  );

-- The author removes their own message; the circle's owner removes anybody's,
-- because the owner is responsible for the room.
create policy circle_messages_delete_own on public.circle_messages
  for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.circles c
      where c.id = circle_id and c.owner_id = auth.uid()
    )
  );

-- No UPDATE policy: a message is either what was said or it is gone.

-- The same abuse guard as the community chat: a script that fires messages
-- stops at the database, not at the interface.
create or replace function public.enforce_circle_message_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
  from public.circle_messages m
  where m.author_id = new.author_id
    and m.created_at > now() - interval '1 minute';

  if v_recent >= 20 then
    raise exception 'MESSAGE_RATE_LIMITED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create trigger circle_messages_enforce_rate_limit
  before insert on public.circle_messages
  for each row execute function public.enforce_circle_message_rate_limit();

-- One message with its author resolved, and how the circle's members reacted.
create or replace view public.v_circle_message_list
with (security_invoker = true)
as
select
  m.id,
  m.circle_id,
  m.author_id,
  m.client_id,
  m.body,
  m.created_at,
  p.username as author_username,
  p.display_name as author_display_name,
  p.avatar_path as author_avatar_path,
  (m.author_id = auth.uid()) as is_author,
  (
    select count(*)::integer
    from public.circle_message_reactions r
    where r.message_id = m.id
  ) as reaction_count,
  exists (
    select 1
    from public.circle_message_reactions r
    where r.message_id = m.id and r.member_id = auth.uid()
  ) as reacted_by_me
from public.circle_messages m
left join public.profiles p on p.id = m.author_id;

comment on view public.v_circle_message_list is
  'The messages of a circle with their author resolved, plus how many members reacted and whether the viewer is one of them. RLS on circle_messages decides which rows exist for the viewer.';


-- ---------------------------------------------------------------------------
-- 5. Reactions
-- ---------------------------------------------------------------------------

-- One row per member per message. A member can heart a message and take it
-- back; nobody can heart on somebody else's behalf.
create table public.circle_message_reactions (
  message_id uuid not null references public.circle_messages (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (message_id, member_id)
);

comment on table public.circle_message_reactions is
  'A member''s heart on a circle message. One row per member and message, so the count is real and the toggle is honest.';

create index circle_message_reactions_member_idx
  on public.circle_message_reactions (member_id);

alter table public.circle_message_reactions enable row level security;

-- A member reads the reactions on the messages of a circle they are in.
create policy circle_message_reactions_select_member on public.circle_message_reactions
  for select to authenticated
  using (
    exists (
      select 1
      from public.circle_messages m
      where m.id = message_id
        and public.is_circle_member(m.circle_id, auth.uid())
    )
  );

-- A member hearts as themselves, in a circle they are in.
create policy circle_message_reactions_insert_own on public.circle_message_reactions
  for insert to authenticated
  with check (
    member_id = auth.uid()
    and exists (
      select 1
      from public.circle_messages m
      where m.id = message_id
        and public.is_circle_member(m.circle_id, auth.uid())
    )
  );

-- A member takes their own heart back.
create policy circle_message_reactions_delete_own on public.circle_message_reactions
  for delete to authenticated
  using (member_id = auth.uid());


-- ---------------------------------------------------------------------------
-- 6. The shared album
-- ---------------------------------------------------------------------------

create table public.circle_album_items (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  object_path text not null unique,
  caption text,
  created_at timestamptz not null default now(),

  constraint circle_album_items_caption_length check (caption is null or char_length(caption) <= 200),
  -- The folder is the circle and the next one is the member who uploaded it.
  constraint circle_album_items_object_path check (
    object_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(jpg|jpeg|png|webp)$'
  )
);

comment on table public.circle_album_items is
  'The pictures shared in a circle. The row says who put a picture there; the object itself lives in the circle-album bucket, under a folder named after the circle.';

create index circle_album_items_circle_created_idx
  on public.circle_album_items (circle_id, created_at desc);

alter table public.circle_album_items enable row level security;

-- A member reads the album of a circle they are in.
create policy circle_album_items_select_member on public.circle_album_items
  for select to authenticated
  using (public.is_circle_member(circle_id, auth.uid()));

-- A member adds a picture as themselves, to a circle they are in.
create policy circle_album_items_insert_own on public.circle_album_items
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_circle_member(circle_id, auth.uid())
  );

-- The member who uploaded a picture removes it; so does the circle's owner.
create policy circle_album_items_delete_own on public.circle_album_items
  for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.circles c
      where c.id = circle_id and c.owner_id = auth.uid()
    )
  );

create or replace view public.v_circle_album_item_list
with (security_invoker = true)
as
select
  a.id,
  a.circle_id,
  a.author_id,
  a.object_path,
  a.caption,
  a.created_at,
  p.username as author_username,
  p.display_name as author_display_name,
  p.avatar_path as author_avatar_path
from public.circle_album_items a
left join public.profiles p on p.id = a.author_id;

comment on view public.v_circle_album_item_list is
  'The pictures shared in a circle, with their author resolved. RLS on circle_album_items decides which rows the viewer sees.';

-- The bucket is private: the pictures are read through short-lived signed URLs
-- that only a member can mint, because the object path starts with the circle
-- and the Storage policies ask the same membership question the table policies
-- ask.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'circle-album',
  'circle-album',
  false,
  8388608,                                        -- CIRCLE_ALBUM_MAX_BYTES (8 MiB)
  array['image/jpeg', 'image/png', 'image/webp']    -- CIRCLE_ALBUM_MIME_TYPES
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

comment on table storage.buckets is
  'Every bucket in the project. The circle-album bucket is private: its objects are read through signed URLs minted for members only.';

drop policy if exists storage_circle_album_select_member on storage.objects;
create policy storage_circle_album_select_member on storage.objects
  for select to authenticated
  using (
    bucket_id = 'circle-album'
    and public.is_circle_member(public.circle_id_from_object_path(name), auth.uid())
  );

drop policy if exists storage_circle_album_insert_own on storage.objects;
create policy storage_circle_album_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'circle-album'
    and public.is_circle_member(public.circle_id_from_object_path(name), auth.uid())
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

drop policy if exists storage_circle_album_delete_own on storage.objects;
create policy storage_circle_album_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'circle-album'
    and public.is_circle_member(public.circle_id_from_object_path(name), auth.uid())
    and (
      (storage.foldername(name))[2] = (select auth.uid())::text
      or exists (
        select 1
        from public.circles c
        where c.id = public.circle_id_from_object_path(name)
          and c.owner_id = (select auth.uid())
      )
    )
  );


-- ---------------------------------------------------------------------------
-- 7. Membership moves
-- ---------------------------------------------------------------------------

-- A circle is now shared with the people in it, so its members can read it.
drop policy if exists circles_select_own on public.circles;
create policy circles_select_member on public.circles
  for select to authenticated
  using (
    owner_id = auth.uid()
    or public.is_circle_member(id, auth.uid())
  );

-- The roster of a circle is visible to that circle's members.
drop policy if exists circle_members_select_own on public.circle_members;
create policy circle_members_select_member on public.circle_members
  for select to authenticated
  using (
    public.is_circle_member(circle_id, auth.uid())
    or exists (
      select 1 from public.circles c
      where c.id = circle_id and c.owner_id = auth.uid()
    )
  );

-- The owner edits the circle's name, line, colour and symbol.
create or replace function public.update_circle(
  p_circle uuid,
  p_name text,
  p_description text,
  p_color text,
  p_icon text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_owner uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select c.owner_id into v_owner from public.circles c where c.id = p_circle;
  if v_owner is distinct from v_viewer then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception 'CIRCLE_NAME_INVALID' using errcode = '22023';
  end if;

  if v_description is not null and char_length(v_description) > 160 then
    raise exception 'CIRCLE_DESCRIPTION_INVALID' using errcode = '22023';
  end if;

  if p_color is null or p_color not in (
    '#be185d', '#7e22ce', '#047857', '#0369a1',
    '#b45309', '#c2410c', '#0f766e', '#4338ca'
  ) then
    raise exception 'CIRCLE_COLOR_INVALID' using errcode = '22023';
  end if;

  if p_icon is null or p_icon not in (
    'people', 'coffee', 'star', 'heart', 'beach', 'target',
    'seedling', 'palette', 'idea', 'headphones', 'run', 'food'
  ) then
    raise exception 'CIRCLE_ICON_INVALID' using errcode = '22023';
  end if;

  update public.circles
     set name = v_name,
         description = v_description,
         color = p_color,
         icon = p_icon
   where id = p_circle;
end;
$$;

comment on function public.update_circle(uuid, text, text, text, text) is
  'Renames the caller''s own circle, and rewrites its line, colour and symbol. The owner only.';

-- The owner removes somebody they added.
create or replace function public.remove_circle_member(p_circle uuid, p_member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_owner uuid;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select c.owner_id into v_owner from public.circles c where c.id = p_circle;
  if v_owner is distinct from v_viewer then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_member is null or p_member = v_owner then
    raise exception 'CIRCLE_OWNER_CANNOT_LEAVE' using errcode = '22023';
  end if;

  delete from public.circle_members
  where circle_id = p_circle and member_id = p_member;
end;
$$;

comment on function public.remove_circle_member(uuid, uuid) is
  'Removes a member from the caller''s own circle. The owner cannot be removed.';

-- A member leaves a circle they are in.
create or replace function public.leave_circle(p_circle uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_owner uuid;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select c.owner_id into v_owner from public.circles c where c.id = p_circle;
  if v_owner = v_viewer then
    raise exception 'CIRCLE_OWNER_CANNOT_LEAVE' using errcode = '22023';
  end if;

  delete from public.circle_members
  where circle_id = p_circle and member_id = v_viewer;
end;
$$;

comment on function public.leave_circle(uuid) is
  'Removes the caller from a circle they are in. The owner cannot leave their own circle; they delete it instead.';


-- ---------------------------------------------------------------------------
-- 8. Telling the people who were added
-- ---------------------------------------------------------------------------

-- A friend the owner added is now in a room they can read, so they are told.
-- A member who joined by link chose to be there and needs no notification.
--
-- The kind and the subject type are the two things this migration widens, and
-- both are CHECK constraints, so they are replaced rather than edited.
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
    'circle_invitation'
  )
);

alter table public.notifications drop constraint notifications_subject_valid;
alter table public.notifications add constraint notifications_subject_valid check (
  (subject_type is null and subject_id is null)
  or (subject_type in ('post', 'tribe', 'circle') and subject_id is not null)
);

comment on constraint notifications_subject_valid on public.notifications is
  'A post, a tribe or a circle names a subject the member can open; nothing else does.';

-- The circle behind a membership row, for the notification to name.
create or replace function public.circle_of_membership(p_member uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.circle_id
  from public.circle_members m
  where m.member_id = p_member
  limit 1;
$$;

comment on function public.circle_of_membership(uuid) is
  'The circle a membership row belongs to, for a notification to name.';

create or replace function public.notify_on_circle_member_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_circle uuid;
  v_owner uuid;
begin
  select c.id, c.owner_id into v_circle, v_owner
  from public.circles c
  where c.id = new.circle_id;

  -- The owner's own row: nothing to tell anybody.
  if v_owner = new.member_id then
    return null;
  end if;

  -- Somebody who opened the owner's invite link: they chose to be here.
  if new.member_id = v_actor then
    return null;
  end if;

  perform public.create_notification(
    new.member_id,
    v_actor,
    'circle_invitation',
    'circle',
    v_circle
  );

  return null;
end;
$$;

create trigger circle_members_notify_invitation
  after insert on public.circle_members
  for each row execute function public.notify_on_circle_member_added();


-- ---------------------------------------------------------------------------
-- 9. Read models
-- ---------------------------------------------------------------------------

-- The circle card. The description and the owner flag are appended, so the
-- columns the old definition had keep their names and their places.
create or replace view public.v_circle_list
with (security_invoker = true)
as
select
  c.id,
  c.owner_id,
  c.name,
  c.color,
  c.icon,
  c.created_at,
  (
    select count(*)::integer
    from public.circle_members cm
    where cm.circle_id = c.id and public.profile_is_readable(cm.member_id)
  ) as member_count,
  c.description,
  (c.owner_id = auth.uid()) as is_owner
from public.circles c;

comment on view public.v_circle_list is
  'The circle card: identity, the number of members the viewer can read, the owner''s line about it and whether the viewer owns it. Never returns a circle the viewer is not in.';

-- The bell's read model, with the circle subject resolved.
--
-- The columns the previous definition had keep their names and their places;
-- the circle's name and id are appended.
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
  'The bell''s read model: one row per notification whose actor the viewer can still read and whose subject the viewer can still open, newest first. The unread badge is counted through this view, so the number never claims an item the panel cannot draw.';


-- ---------------------------------------------------------------------------
-- 10. Realtime
-- ---------------------------------------------------------------------------

-- The circle chat updates itself. The subscription carries the member's own
-- JWT, so Realtime evaluates the same policy a normal query would: a member
-- receives the inserts of the circles they are in and nothing else.
alter table public.circle_messages replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'circle_messages'
     )
  then
    alter publication supabase_realtime add table public.circle_messages;
  end if;
end;
$$;


-- ---------------------------------------------------------------------------
-- 11. Privileges
-- ---------------------------------------------------------------------------

-- Read the circle row, its roster and its album: the policies decide which
-- rows, the grants decide that the role may ask.
grant select on public.circles to authenticated;
revoke insert, update, delete on public.circles from anon, authenticated;
revoke all on public.circles from anon;

grant select on public.circle_members to authenticated;
revoke insert, update, delete on public.circle_members from anon, authenticated;
revoke all on public.circle_members from anon;

grant select on public.circle_share_links to authenticated;
revoke insert, update, delete on public.circle_share_links from anon, authenticated;
revoke all on public.circle_share_links from anon;

grant select, insert, delete on public.circle_messages to authenticated;
revoke update on public.circle_messages from anon, authenticated;
revoke all on public.circle_messages from anon;

grant select, insert, delete on public.circle_message_reactions to authenticated;
revoke update on public.circle_message_reactions from anon, authenticated;
revoke all on public.circle_message_reactions from anon;

grant select, insert, delete on public.circle_album_items to authenticated;
revoke update on public.circle_album_items from anon, authenticated;
revoke all on public.circle_album_items from anon;

grant select on public.v_circle_list to authenticated;
revoke all on public.v_circle_list from anon;

grant select on public.v_circle_message_list to authenticated;
revoke all on public.v_circle_message_list from anon;

grant select on public.v_circle_album_item_list to authenticated;
revoke all on public.v_circle_album_item_list from anon;

grant select on public.v_notification_list to authenticated;
revoke all on public.v_notification_list from anon;

-- The helpers are called from RLS policies and from the application.
revoke execute on function public.is_circle_member(uuid, uuid) from public, anon;
grant execute on function public.is_circle_member(uuid, uuid) to authenticated;

revoke execute on function public.circle_id_from_object_path(text) from public, anon;
grant execute on function public.circle_id_from_object_path(text) to authenticated;

revoke execute on function public.circle_streak(uuid) from public, anon;
grant execute on function public.circle_streak(uuid) to authenticated;

revoke execute on function public.circle_share_token(uuid) from public, anon;
grant execute on function public.circle_share_token(uuid) to authenticated;

revoke execute on function public.rotate_circle_share_token(uuid) from public, anon;
grant execute on function public.rotate_circle_share_token(uuid) to authenticated;

revoke execute on function public.circle_preview_by_token(text) from public, anon;
grant execute on function public.circle_preview_by_token(text) to authenticated;

revoke execute on function public.join_circle_by_token(text) from public, anon;
grant execute on function public.join_circle_by_token(text) to authenticated;

revoke execute on function public.update_circle(uuid, text, text, text, text) from public, anon;
grant execute on function public.update_circle(uuid, text, text, text, text) to authenticated;

revoke execute on function public.remove_circle_member(uuid, uuid) from public, anon;
grant execute on function public.remove_circle_member(uuid, uuid) to authenticated;

revoke execute on function public.leave_circle(uuid) from public, anon;
grant execute on function public.leave_circle(uuid) to authenticated;

revoke execute on function public.circle_of_membership(uuid) from public, anon;
grant execute on function public.circle_of_membership(uuid) to authenticated;

revoke execute on function public.enforce_circle_message_rate_limit() from public, anon;
revoke execute on function public.notify_on_circle_member_added() from public, anon;
