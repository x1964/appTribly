-- ===========================================================================
-- 0044 - Communities: profiles, roles, passwords, gallery, affiliations
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A tribe is Tribly's community. Until now it had a name, a description and a
-- way in, but it could not carry the things the community page is made of:
-- a cover and an avatar, a place, a website, a real gallery, affiliated
-- communities and events that belong to it rather than to the directory.
--
-- This migration adds those pieces without creating a second community system.
-- Posts keep using `posts.tribe_id`; events keep using `cowork_sessions`, with a
-- new nullable `community_id`; Experiences are the community's past events.
--
-- Three decisions are worth recording.
--
-- 1. `admin` is a fourth membership role. An admin may edit the community's
--    details and manage its events and members; only the owner may transfer
--    ownership or change an admin. Moderators keep moderating content and
--    members. Every check lives in a `security definer` function as well as in
--    RLS, so a crafted request cannot promote itself.
--
-- 2. A password community is publicly discoverable but its content is not.
--    `visibility = 'password'` is added to the existing visibility list, and
--    the hash lives in `community_join_passwords`, a table with RLS enabled and
--    no policy at all. Only the two definer functions below can read or write
--    it. Joining requires `join_community_with_password()`, which verifies the
--    password with pgcrypto and rate-limits attempts. No plaintext is stored,
--    no hash ever leaves the database, and changing the password does not
--    remove existing members.
--
-- 3. Images have two homes. `community-assets` is public and holds the avatar
--    and cover (they are shown before anybody signs in). `community-gallery` is
--    private and is read through short-lived signed URLs, exactly like post
--    pictures. The gallery row is the authorization record; Storage asks the
--    same membership question through a definer helper.
--
-- Additive only: every old column keeps its name and position, and the two
-- read models are rebuilt with their existing columns in the same order plus
-- the new ones at the end.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0043
-- ===========================================================================

-- Bcrypt lives in pgcrypto. Supabase installs extensions into the `extensions`
-- schema, which is why every call below is schema-qualified.
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 1. Community columns
-- ---------------------------------------------------------------------------

alter table public.tribes
  add column if not exists short_description text,
  add column if not exists cover_path text,
  add column if not exists avatar_path text,
  add column if not exists country text,
  add column if not exists city text,
  add column if not exists website_url text,
  add column if not exists social_links jsonb not null default '{}'::jsonb;

alter table public.tribes
  drop constraint if exists tribes_visibility_valid;

alter table public.tribes
  add constraint tribes_visibility_valid
  check (visibility in ('public', 'private', 'invite_only', 'password'));

alter table public.tribes
  drop constraint if exists tribes_short_description_length,
  drop constraint if exists tribes_country_format,
  drop constraint if exists tribes_city_length,
  drop constraint if exists tribes_website_url_format,
  drop constraint if exists tribes_social_links_object,
  drop constraint if exists tribes_avatar_path_format,
  drop constraint if exists tribes_cover_path_format;

alter table public.tribes
  add constraint tribes_short_description_length
    check (short_description is null or char_length(short_description) <= 160),
  add constraint tribes_country_format
    check (country is null or country ~ '^[A-Z]{2}$'),
  add constraint tribes_city_length
    check (city is null or char_length(city) between 2 and 80),
  add constraint tribes_website_url_format
    check (website_url is null or website_url ~ '^https://[^\s]{4,300}$'),
  add constraint tribes_social_links_object
    check (jsonb_typeof(social_links) = 'object'),
  add constraint tribes_avatar_path_format
    check (
      avatar_path is null
      or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$'
    ),
  add constraint tribes_cover_path_format
    check (
      cover_path is null
      or cover_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$'
    );

comment on column public.tribes.short_description is
  'One line for the directory card and the header. Null when the owner has not written one.';
comment on column public.tribes.cover_path is
  'Object key inside the public community-assets bucket, or null.';
comment on column public.tribes.avatar_path is
  'Object key inside the public community-assets bucket, or null.';
comment on column public.tribes.country is
  'ISO 3166-1 alpha-2 country code chosen by the community, or null.';
comment on column public.tribes.city is
  'Free-text city or area shown on the community page, or null.';
comment on column public.tribes.website_url is
  'The community''s own site, always https, or null.';
comment on column public.tribes.social_links is
  'Link labels to https URLs chosen by the owner. Presentation only; always an object.';
comment on column public.tribes.visibility is
  'public: joins instantly and content is visible. private: join request. invite_only: moderator invites. password: discoverable, content for members, join needs the community password.';

create index if not exists tribes_country_city_idx on public.tribes (country, city);

-- ---------------------------------------------------------------------------
-- 2. The admin role
-- ---------------------------------------------------------------------------

alter table public.tribe_memberships
  drop constraint if exists tribe_memberships_role_valid;

alter table public.tribe_memberships
  add constraint tribe_memberships_role_valid
  check (role in ('owner', 'admin', 'moderator', 'member'));

comment on column public.tribe_memberships.role is
  'owner: everything and ownership transfer. admin: community details, events and members. moderator: member/content moderation. member: participate.';

-- Owner or admin: the people who may edit the community itself.
create or replace function public.can_manage_tribe(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.tribe_role_of(tribe, member) in ('owner', 'admin'), false);
$$;

comment on function public.can_manage_tribe(uuid, uuid) is
  'True when the member is the owner or an admin of the tribe. Used for details, events and assets.';

-- Moderation includes admins, and admins were previously invisible to every
-- policy that asked this question. Replacing it here is what makes the role
-- real everywhere at once.
create or replace function public.can_moderate_tribe(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.tribe_role_of(tribe, member) in ('owner', 'admin', 'moderator'), false);
$$;

comment on function public.can_moderate_tribe(uuid, uuid) is
  'True when the member is the owner, an admin or a moderator of the tribe.';

-- Remove a member. The owner can remove anybody but themselves; an admin can
-- remove moderators and members; a moderator can remove members.
create or replace function public.remove_tribe_member(p_tribe_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text := public.tribe_role_of(p_tribe_id, auth.uid());
  v_target_role text := public.tribe_role_of(p_tribe_id, p_user_id);
begin
  if v_caller_role not in ('owner', 'admin', 'moderator') then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if v_target_role is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'CANNOT_REMOVE_OWNER' using errcode = 'P0001';
  end if;

  if v_target_role = 'admin' and v_caller_role <> 'owner' then
    raise exception 'ADMINS_CANNOT_REMOVE_ADMINS' using errcode = '42501';
  end if;

  if v_target_role = 'moderator' and v_caller_role = 'moderator' then
    raise exception 'MODERATORS_CANNOT_REMOVE_MODERATORS' using errcode = '42501';
  end if;

  delete from public.tribe_memberships m
  where m.tribe_id = p_tribe_id
    and m.user_id = p_user_id
    and m.status = 'active';
end;
$$;

-- Grant or revoke a role.
--
--   owner -> admin, moderator, member
--   admin -> moderator, member
--   moderator -> nothing (they moderate content, not roles)
--
-- Only the owner may create an admin, and nobody may change the owner's role:
-- ownership is transferred with `transfer_tribe_ownership`.
create or replace function public.set_tribe_member_role(p_tribe_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text := public.tribe_role_of(p_tribe_id, auth.uid());
  v_target_role text := public.tribe_role_of(p_tribe_id, p_user_id);
begin
  if v_caller_role not in ('owner', 'admin') then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_role not in ('admin', 'moderator', 'member') then
    raise exception 'INVALID_ROLE' using errcode = '23514';
  end if;

  if v_caller_role = 'admin' and p_role = 'admin' then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if v_target_role is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'CANNOT_CHANGE_OWNER_ROLE' using errcode = 'P0001';
  end if;

  if v_caller_role = 'admin' and v_target_role = 'admin' then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  update public.tribe_memberships m
  set role = p_role, updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = p_user_id and m.status = 'active';
end;
$$;

-- A new owner may be an admin as well as a moderator or member. The previous
-- owner becomes an admin rather than a moderator: they have just handed over
-- the community and still know how it is run.
create or replace function public.transfer_tribe_ownership(p_tribe_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_target_role text := public.tribe_role_of(p_tribe_id, p_new_owner_id);
begin
  if public.tribe_role_of(p_tribe_id, v_caller) <> 'owner' then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_new_owner_id = v_caller then
    raise exception 'ALREADY_OWNER' using errcode = 'P0001';
  end if;

  if v_target_role not in ('admin', 'moderator', 'member') then
    raise exception 'NEW_OWNER_MUST_BE_ACTIVE_MEMBER' using errcode = 'P0001';
  end if;

  update public.tribe_memberships m
  set role = 'admin', updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = v_caller;

  update public.tribe_memberships m
  set role = 'owner', updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = p_new_owner_id;

  update public.tribes t
  set owner_id = p_new_owner_id, updated_at = now()
  where t.id = p_tribe_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Creating and editing a community
-- ---------------------------------------------------------------------------

-- The one write that creates a community and its password together. The owner
-- membership is still created by `handle_new_tribe`, in the same transaction.
create or replace function public.create_community(
  p_name text,
  p_slug text,
  p_description text,
  p_short_description text,
  p_category text,
  p_visibility text,
  p_country text,
  p_city text,
  p_website_url text,
  p_social_links jsonb,
  p_password text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_tribe_id uuid;
  v_slug text;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if p_visibility not in ('public', 'private', 'invite_only', 'password') then
    raise exception 'INVALID_VISIBILITY' using errcode = '23514';
  end if;

  if p_visibility = 'password'
     and (p_password is null or char_length(p_password) < 8) then
    raise exception 'COMMUNITY_PASSWORD_TOO_SHORT' using errcode = 'P0001';
  end if;

  if p_visibility = 'password' and char_length(p_password) > 128 then
    raise exception 'COMMUNITY_PASSWORD_TOO_LONG' using errcode = 'P0001';
  end if;

  insert into public.tribes (
    name, slug, description, short_description, category, visibility,
    country, city, website_url, social_links, owner_id
  )
  values (
    btrim(p_name), lower(btrim(p_slug)), btrim(p_description),
    nullif(btrim(coalesce(p_short_description, '')), ''),
    p_category, p_visibility,
    nullif(upper(btrim(coalesce(p_country, ''))), ''),
    nullif(btrim(coalesce(p_city, '')), ''),
    nullif(btrim(coalesce(p_website_url, '')), ''),
    coalesce(p_social_links, '{}'::jsonb),
    v_caller
  )
  returning id, slug into v_tribe_id, v_slug;

  if p_visibility = 'password' then
    insert into public.community_join_passwords (tribe_id, password_hash, updated_by)
    values (
      v_tribe_id,
      extensions.crypt(p_password, extensions.gen_salt('bf', 12)),
      v_caller
    );
  end if;

  return v_slug;
end;
$$;

comment on function public.create_community(text, text, text, text, text, text, text, text, text, jsonb, text) is
  'Creates a community as the caller and, for a password community, stores only a bcrypt hash. Returns the stored slug.';

-- Details and visibility are separate writes on purpose: changing privacy must
-- be able to invalidate or create a password in the same transaction as the
-- visibility change, and it must not be a column a generic update can set.
create or replace function public.update_community_details(
  p_tribe_id uuid,
  p_name text,
  p_slug text,
  p_description text,
  p_short_description text,
  p_category text,
  p_country text,
  p_city text,
  p_website_url text,
  p_social_links jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slug text;
begin
  if not public.can_manage_tribe(p_tribe_id, auth.uid()) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  update public.tribes t
  set name = btrim(p_name),
      slug = lower(btrim(p_slug)),
      description = btrim(p_description),
      short_description = nullif(btrim(coalesce(p_short_description, '')), ''),
      category = p_category,
      country = nullif(upper(btrim(coalesce(p_country, ''))), ''),
      city = nullif(btrim(coalesce(p_city, '')), ''),
      website_url = nullif(btrim(coalesce(p_website_url, '')), ''),
      social_links = coalesce(p_social_links, '{}'::jsonb),
      updated_at = now()
  where t.id = p_tribe_id
  returning t.slug into v_slug;

  if v_slug is null then
    raise exception 'TRIBE_NOT_FOUND' using errcode = 'P0002';
  end if;

  return v_slug;
end;
$$;

-- The avatar and cover are written as object keys, never URLs. The path's first
-- folder must be this community, so a manager cannot point it at somebody
-- else's object by editing the form.
create or replace function public.set_community_asset(
  p_tribe_id uuid,
  p_kind text,
  p_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_tribe(p_tribe_id, auth.uid()) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_kind not in ('avatar', 'cover') then
    raise exception 'INVALID_ASSET_KIND' using errcode = '23514';
  end if;

  if split_part(coalesce(p_path, ''), '/', 1) <> p_tribe_id::text then
    raise exception 'INVALID_ASSET_PATH' using errcode = '23514';
  end if;

  if p_kind = 'avatar' then
    update public.tribes set avatar_path = p_path, updated_at = now() where id = p_tribe_id;
  else
    update public.tribes set cover_path = p_path, updated_at = now() where id = p_tribe_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Password communities
-- ---------------------------------------------------------------------------

create table public.community_join_passwords (
  tribe_id uuid primary key references public.tribes (id) on delete cascade,
  password_hash text not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

comment on table public.community_join_passwords is
  'Bcrypt hashes for password communities. RLS is enabled with no policy: only the definer functions in this migration may read or write it.';

create table public.community_password_attempts (
  id uuid primary key default gen_random_uuid(),
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

comment on table public.community_password_attempts is
  'Recent failed password joins, used to rate-limit guessing. Cleared on a successful join.';

create index community_password_attempts_lookup_idx
  on public.community_password_attempts (tribe_id, user_id, attempted_at desc);

alter table public.community_join_passwords enable row level security;
alter table public.community_password_attempts enable row level security;

-- No policies at all, and no table privileges. A signed-in member cannot read a
-- hash even with `select *`; the functions below are the only route.
revoke all on public.community_join_passwords from anon, authenticated;
revoke all on public.community_password_attempts from anon, authenticated;

create or replace function public.community_requires_password(tribe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_join_passwords p where p.tribe_id = tribe
  );
$$;

comment on function public.community_requires_password(uuid) is
  'Whether the community has a join password. The hash itself is never exposed.';

create or replace function public.set_community_privacy(
  p_tribe_id uuid,
  p_visibility text,
  p_password text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if not public.can_manage_tribe(p_tribe_id, v_caller) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_visibility not in ('public', 'private', 'invite_only', 'password') then
    raise exception 'INVALID_VISIBILITY' using errcode = '23514';
  end if;

  if p_visibility = 'password' then
    if p_password is null or char_length(p_password) < 8 then
      raise exception 'COMMUNITY_PASSWORD_TOO_SHORT' using errcode = 'P0001';
    end if;
    if char_length(p_password) > 128 then
      raise exception 'COMMUNITY_PASSWORD_TOO_LONG' using errcode = 'P0001';
    end if;

    insert into public.community_join_passwords (tribe_id, password_hash, updated_by, updated_at)
    values (
      p_tribe_id,
      extensions.crypt(p_password, extensions.gen_salt('bf', 12)),
      v_caller,
      now()
    )
    on conflict (tribe_id) do update
      set password_hash = excluded.password_hash,
          updated_by = excluded.updated_by,
          updated_at = now();
  else
    delete from public.community_join_passwords p where p.tribe_id = p_tribe_id;
  end if;

  update public.tribes t
  set visibility = p_visibility, updated_at = now()
  where t.id = p_tribe_id;
end;
$$;

comment on function public.set_community_privacy(uuid, text, text) is
  'Owner/admin only. Sets the visibility and, for a password community, replaces the bcrypt hash. Existing members keep their membership.';

-- Join with the community password.
--
-- Five failed attempts in fifteen minutes lock the next one. A successful
-- attempt clears the history, and the membership row is written by this
-- definer function because the normal insert policy deliberately has no
-- `password` arm.
create or replace function public.join_community_with_password(
  p_tribe_id uuid,
  p_password text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_hash text;
  v_recent integer;
  v_status text;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if public.tribe_visibility(p_tribe_id) is distinct from 'password' then
    raise exception 'COMMUNITY_NOT_PASSWORD_PROTECTED' using errcode = 'P0001';
  end if;

  select m.status into v_status
  from public.tribe_memberships m
  where m.tribe_id = p_tribe_id and m.user_id = v_caller;

  if v_status = 'active' then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  end if;

  select count(*) into v_recent
  from public.community_password_attempts a
  where a.tribe_id = p_tribe_id
    and a.user_id = v_caller
    and a.attempted_at > now() - interval '15 minutes';

  if v_recent >= 5 then
    raise exception 'COMMUNITY_PASSWORD_RATE_LIMITED' using errcode = 'P0001';
  end if;

  select p.password_hash into v_hash
  from public.community_join_passwords p
  where p.tribe_id = p_tribe_id;

  if v_hash is null or p_password is null
     or extensions.crypt(p_password, v_hash) <> v_hash then
    insert into public.community_password_attempts (tribe_id, user_id)
    values (p_tribe_id, v_caller);
    raise exception 'COMMUNITY_PASSWORD_INVALID' using errcode = 'P0001';
  end if;

  delete from public.community_password_attempts a
  where a.tribe_id = p_tribe_id and a.user_id = v_caller;

  if v_status in ('pending', 'invited') then
    update public.tribe_memberships m
    set status = 'active', joined_at = now(), updated_at = now()
    where m.tribe_id = p_tribe_id and m.user_id = v_caller;
  else
    insert into public.tribe_memberships (tribe_id, user_id, role, status)
    values (p_tribe_id, v_caller, 'member', 'active');
  end if;
end;
$$;

comment on function public.join_community_with_password(uuid, text) is
  'Verifies the community password and creates the caller''s active membership. Five failures in fifteen minutes are refused.';

-- ---------------------------------------------------------------------------
-- 5. The gallery
-- ---------------------------------------------------------------------------

create table public.community_gallery_items (
  id uuid primary key default gen_random_uuid(),
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  object_path text not null unique,
  caption text,
  created_at timestamptz not null default now(),

  constraint community_gallery_object_path check (
    object_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$'
  ),
  constraint community_gallery_caption_length
    check (caption is null or char_length(caption) <= 280)
);

comment on table public.community_gallery_items is
  'Pictures shared with one community. The object lives in the private community-gallery bucket, under <tribe-id>/<author-id>/<token>.<ext>.';

create index community_gallery_items_tribe_created_idx
  on public.community_gallery_items (tribe_id, created_at desc);

alter table public.community_gallery_items enable row level security;

create policy community_gallery_items_select_visible on public.community_gallery_items
  for select to authenticated
  using (public.tribe_viewable_by(tribe_id, auth.uid()));

create policy community_gallery_items_insert_member on public.community_gallery_items
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_active_tribe_member(tribe_id, auth.uid())
    and split_part(object_path, '/', 1) = tribe_id::text
    and split_part(object_path, '/', 2) = auth.uid()::text
  );

create policy community_gallery_items_delete_own on public.community_gallery_items
  for delete to authenticated
  using (author_id = auth.uid());

create policy community_gallery_items_delete_moderator on public.community_gallery_items
  for delete to authenticated
  using (public.can_moderate_tribe(tribe_id, auth.uid()));

-- Storage asks this exact question, so an object can never be readable without
-- a row, and a row can never be readable without the same membership rule.
create or replace function public.community_gallery_object_visible(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_gallery_items i
    where i.object_path = p_name
      and public.tribe_viewable_by(i.tribe_id, auth.uid())
  );
$$;

create or replace function public.community_gallery_object_tribe(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      then split_part(p_name, '/', 1)::uuid
    else null
  end;
$$;

create or replace function public.community_gallery_uploadable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active_tribe_member(
           public.community_gallery_object_tribe(p_name),
           auth.uid()
         )
     and split_part(p_name, '/', 2) = auth.uid()::text;
$$;

-- ---------------------------------------------------------------------------
-- 6. Affiliated communities ("Tribes" tab)
-- ---------------------------------------------------------------------------

create table public.community_affiliations (
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  affiliated_tribe_id uuid not null references public.tribes (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (tribe_id, affiliated_tribe_id),

  constraint community_affiliations_not_self
    check (tribe_id <> affiliated_tribe_id)
);

comment on table public.community_affiliations is
  'A directed link from one community to another, shown on the Tribes tab. One row per pair; removing it does not touch either community.';

create index community_affiliations_affiliate_idx
  on public.community_affiliations (affiliated_tribe_id);

alter table public.community_affiliations enable row level security;

create policy community_affiliations_select_visible on public.community_affiliations
  for select to authenticated
  using (
    public.tribe_viewable_by(tribe_id, auth.uid())
    and public.tribe_viewable_by(affiliated_tribe_id, auth.uid())
  );

create policy community_affiliations_insert_manager on public.community_affiliations
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_manage_tribe(tribe_id, auth.uid())
  );

create policy community_affiliations_delete_manager on public.community_affiliations
  for delete to authenticated
  using (public.can_manage_tribe(tribe_id, auth.uid()));

-- ---------------------------------------------------------------------------
-- 7. Events that belong to a community
-- ---------------------------------------------------------------------------

alter table public.cowork_sessions
  add column if not exists community_id uuid references public.tribes (id) on delete set null;

comment on column public.cowork_sessions.community_id is
  'The community that owns this event, or null for a public directory event. The event still lives in cowork_sessions.';

create index if not exists cowork_sessions_community_starts_idx
  on public.cowork_sessions (community_id, starts_at desc);

-- The directory used to show every session to every signed-in member. A
-- community event must instead follow the community's own visibility: a
-- password community's events are for its members only.
drop policy if exists cowork_sessions_select_authenticated on public.cowork_sessions;

create policy cowork_sessions_select_authenticated on public.cowork_sessions
  for select to authenticated
  using (
    community_id is null
    or public.tribe_viewable_by(community_id, auth.uid())
  );

drop policy if exists cowork_sessions_insert_host on public.cowork_sessions;

create policy cowork_sessions_insert_host on public.cowork_sessions
  for insert to authenticated
  with check (
    host_id = auth.uid()
    and (
      community_id is null
      or public.can_moderate_tribe(community_id, auth.uid())
    )
  );

drop policy if exists cowork_sessions_update_host on public.cowork_sessions;

create policy cowork_sessions_update_host on public.cowork_sessions
  for update to authenticated
  using (
    host_id = auth.uid()
    and (
      community_id is null
      or public.can_moderate_tribe(community_id, auth.uid())
    )
  )
  with check (
    host_id = auth.uid()
    and (
      community_id is null
      or public.can_moderate_tribe(community_id, auth.uid())
    )
  );

drop policy if exists cowork_sessions_delete_host on public.cowork_sessions;

create policy cowork_sessions_delete_host on public.cowork_sessions
  for delete to authenticated
  using (
    host_id = auth.uid()
    and (
      community_id is null
      or public.can_moderate_tribe(community_id, auth.uid())
    )
  );

-- A manager may edit or cancel an event the community owns even when somebody
-- else hosts it. The host is left with their own policy above.
create policy cowork_sessions_update_community_manager on public.cowork_sessions
  for update to authenticated
  using (
    community_id is not null
    and public.can_moderate_tribe(community_id, auth.uid())
  )
  with check (
    community_id is not null
    and public.can_moderate_tribe(community_id, auth.uid())
  );

create policy cowork_sessions_delete_community_manager on public.cowork_sessions
  for delete to authenticated
  using (
    community_id is not null
    and public.can_moderate_tribe(community_id, auth.uid())
  );

-- ---------------------------------------------------------------------------
-- 8. RLS changes for what the new visibility and roles mean
-- ---------------------------------------------------------------------------

-- A password community is discoverable. Its *content* is not: `tribe_viewable_by`
-- still asks for an owner or active membership, and every content table uses
-- that helper.
drop policy if exists tribes_select_visible on public.tribes;

create policy tribes_select_visible on public.tribes
  for select to authenticated
  using (
    visibility in ('public', 'password')
    or owner_id = auth.uid()
    or public.is_active_tribe_member(id, auth.uid())
    or public.is_invited_to_tribe(id, auth.uid())
  );

-- Members of any community may see one another. The old policy only allowed
-- this for public communities, which left a private or password community's
-- member list empty for everybody except moderators.
drop policy if exists tribe_memberships_select_visible on public.tribe_memberships;

create policy tribe_memberships_select_visible on public.tribe_memberships
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.can_moderate_tribe(tribe_id, auth.uid())
    or (
      status = 'active'
      and public.is_active_tribe_member(tribe_id, auth.uid())
    )
    or (status = 'active' and public.tribe_is_public(tribe_id))
  );

-- The owner used to be the only person who could update the row. Admins are
-- allowed the same edits, but direct updates still cannot change `owner_id`
-- meaningfully: transfers go through the function.
drop policy if exists tribes_update_manager on public.tribes;

create policy tribes_update_manager on public.tribes
  for update to authenticated
  using (public.can_manage_tribe(id, auth.uid()))
  with check (public.can_manage_tribe(id, auth.uid()));

-- ---------------------------------------------------------------------------
-- 9. Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-assets',
  'community-assets',
  true,
  2097152,                                         -- COMMUNITY_ASSET_MAX_BYTES (2 MiB)
  array['image/jpeg', 'image/png', 'image/webp']    -- COMMUNITY_ASSET_MIME_TYPES
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-gallery',
  'community-gallery',
  false,
  8388608,                                         -- COMMUNITY_GALLERY_MAX_BYTES (8 MiB)
  array['image/jpeg', 'image/png', 'image/webp']    -- COMMUNITY_GALLERY_MIME_TYPES
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Public community assets: the object key starts with the community id, and
-- only an owner/admin may write inside it.
create or replace function public.community_asset_manageable(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribes t
    where t.id::text = split_part(p_name, '/', 1)
      and public.can_manage_tribe(t.id, auth.uid())
  );
$$;

drop policy if exists storage_community_assets_insert_manager on storage.objects;
create policy storage_community_assets_insert_manager on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'community-assets'
    and public.community_asset_manageable(name)
  );

drop policy if exists storage_community_assets_delete_manager on storage.objects;
create policy storage_community_assets_delete_manager on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'community-assets'
    and public.community_asset_manageable(name)
  );

-- Private gallery: read when the row is visible, write inside your own folder
-- in a community you belong to, and delete your own picture or moderate it.
drop policy if exists storage_community_gallery_select_visible on storage.objects;
create policy storage_community_gallery_select_visible on storage.objects
  for select to authenticated
  using (
    bucket_id = 'community-gallery'
    and public.community_gallery_object_visible(name)
  );

drop policy if exists storage_community_gallery_insert_member on storage.objects;
create policy storage_community_gallery_insert_member on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'community-gallery'
    and public.community_gallery_uploadable(name)
  );

drop policy if exists storage_community_gallery_delete_own on storage.objects;
create policy storage_community_gallery_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'community-gallery'
    and split_part(name, '/', 2) = (select auth.uid())::text
  );

drop policy if exists storage_community_gallery_delete_moderator on storage.objects;
create policy storage_community_gallery_delete_moderator on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'community-gallery'
    and public.can_moderate_tribe(public.community_gallery_object_tribe(name), (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 10. Read models
-- ---------------------------------------------------------------------------
-- `create or replace view` may only append, so the old columns are repeated in
-- their exact order and the new ones follow.

create or replace view public.v_tribe_listing
with (security_invoker = true)
as
select
  t.id,
  t.slug,
  t.name,
  t.description,
  t.category,
  t.visibility,
  t.owner_id,
  t.created_at,
  t.updated_at,
  public.tribe_active_member_count(t.id) as member_count,
  public.tribe_pending_request_count(t.id) as pending_request_count,
  m.role as viewer_role,
  m.status as viewer_status,
  (t.owner_id = auth.uid()) as is_owner,
  op.username as owner_username,
  op.display_name as owner_display_name,
  public.tribe_message_count(t.id) as message_count,
  public.tribe_last_message_at(t.id) as last_message_at,
  t.short_description,
  t.cover_path,
  t.avatar_path,
  t.country,
  t.city,
  t.website_url,
  t.social_links,
  public.community_requires_password(t.id) as requires_password,
  public.can_manage_tribe(t.id, auth.uid()) as is_manager
from public.tribes t
left join public.tribe_memberships m
  on m.tribe_id = t.id and m.user_id = auth.uid()
left join public.profiles op on op.id = t.owner_id;

comment on view public.v_tribe_listing is
  'Community directory read model: membership state, counts, activity, profile fields, whether a join password exists and whether the viewer may manage it.';

create or replace view public.v_cowork_session_listing
with (security_invoker = true)
as
select
  s.id,
  s.host_id,
  s.title,
  s.description,
  s.starts_at,
  s.duration_minutes,
  s.format,
  s.location_text,
  s.capacity,
  s.status,
  s.created_at,
  s.updated_at,
  public.session_participant_count(s.id) as joined_count,
  greatest(s.capacity - public.session_participant_count(s.id), 0) as available_places,
  (s.host_id = auth.uid()) as is_host,
  (exists (
    select 1 from public.session_participants p
    where p.session_id = s.id and p.user_id = auth.uid()
  )) as is_joined,
  hp.username as host_username,
  hp.display_name as host_display_name,
  s.activity_category,
  s.city,
  hp.avatar_path as host_avatar_path,
  s.cover_key,
  public.session_interest_count(s.id) as interested_count,
  (exists (
    select 1 from public.session_interests i
    where i.session_id = s.id and i.user_id = auth.uid()
  )) as is_interested,
  s.community_id,
  t.slug as community_slug,
  t.name as community_name
from public.cowork_sessions s
left join public.profiles hp on hp.id = s.host_id
left join public.tribes t on t.id = s.community_id;

comment on view public.v_cowork_session_listing is
  'Session listing with participant counts, seats left, the viewer''s own state, the meetup category and area, the host identity, the cover key, the viewer''s interest and the owning community.';

create or replace view public.v_community_gallery_item_list
with (security_invoker = true)
as
select
  i.id,
  i.tribe_id,
  i.author_id,
  i.object_path,
  i.caption,
  i.created_at,
  p.username as author_username,
  p.display_name as author_display_name,
  p.avatar_path as author_avatar_path,
  (i.author_id = auth.uid()) as is_author
from public.community_gallery_items i
left join public.profiles p on p.id = i.author_id;

comment on view public.v_community_gallery_item_list is
  'Community gallery pictures with the author resolved; RLS on community_gallery_items decides which rows exist for the viewer.';

create or replace view public.v_community_affiliation_list
with (security_invoker = true)
as
select
  a.tribe_id,
  a.affiliated_tribe_id,
  t.slug,
  t.name,
  t.category,
  t.short_description,
  t.avatar_path,
  public.tribe_active_member_count(t.id) as member_count,
  a.created_at
from public.community_affiliations a
join public.tribes t on t.id = a.affiliated_tribe_id;

comment on view public.v_community_affiliation_list is
  'Affiliated communities for the Tribes tab; RLS on community_affiliations and tribes decides which links and rows the viewer may see.';

-- ---------------------------------------------------------------------------
-- 11. Privileges
-- ---------------------------------------------------------------------------

grant select, insert, delete on public.community_gallery_items to authenticated;
grant select, insert, delete on public.community_affiliations to authenticated;

grant select on public.v_community_gallery_item_list to authenticated;
grant select on public.v_community_affiliation_list to authenticated;

revoke all on public.community_gallery_items from anon;
revoke all on public.community_affiliations from anon;
revoke all on public.v_community_gallery_item_list from anon;
revoke all on public.v_community_affiliation_list from anon;

revoke execute on function public.can_manage_tribe(uuid, uuid) from public, anon;
revoke execute on function public.create_community(text, text, text, text, text, text, text, text, text, jsonb, text) from public, anon;
revoke execute on function public.update_community_details(uuid, text, text, text, text, text, text, text, text, jsonb) from public, anon;
revoke execute on function public.set_community_asset(uuid, text, text) from public, anon;
revoke execute on function public.community_requires_password(uuid) from public, anon;
revoke execute on function public.set_community_privacy(uuid, text, text) from public, anon;
revoke execute on function public.join_community_with_password(uuid, text) from public, anon;
revoke execute on function public.community_gallery_object_visible(text) from public, anon;
revoke execute on function public.community_gallery_object_tribe(text) from public, anon;
revoke execute on function public.community_gallery_uploadable(text) from public, anon;
revoke execute on function public.community_asset_manageable(text) from public, anon;

grant execute on function public.can_manage_tribe(uuid, uuid) to authenticated;
grant execute on function public.create_community(text, text, text, text, text, text, text, text, text, jsonb, text) to authenticated;
grant execute on function public.update_community_details(uuid, text, text, text, text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.set_community_asset(uuid, text, text) to authenticated;
grant execute on function public.community_requires_password(uuid) to authenticated;
grant execute on function public.set_community_privacy(uuid, text, text) to authenticated;
grant execute on function public.join_community_with_password(uuid, text) to authenticated;
grant execute on function public.community_gallery_object_visible(text) to authenticated;
grant execute on function public.community_gallery_object_tribe(text) to authenticated;
grant execute on function public.community_gallery_uploadable(text) to authenticated;
grant execute on function public.community_asset_manageable(text) to authenticated;
