-- ===========================================================================
-- 0005 — Member profile pictures
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A member can now upload a profile picture. The image itself lives in Supabase
-- Storage; the database stores only *where* it is, in `profiles.avatar_path`.
--
-- Three decisions are worth writing down, because each one is a place where the
-- obvious implementation is the wrong one.
--
-- 1. The column holds a relative object key (`<user-id>/<random>.<ext>`), never a
--    full URL. A URL would bake the project ref into every row and would have to
--    be rewritten if the project ever moved. Storing the key also lets the
--    database check the *shape* of the value: `profiles_avatar_path_owned_folder`
--    below pins every avatar to a folder named after its owner, so a member
--    cannot point their `avatar_path` at somebody else's object even if they
--    update the column directly with the publishable key. The constraint, not the
--    Server Action, is what makes that impossible.
--
-- 2. The filename carries a random suffix, and a replacement writes a *new*
--    object before the row is repointed. That is what makes a changed picture
--    appear immediately: the URL changes, so nothing has to be purged from a CDN
--    or a browser cache, and two uploads at the same moment cannot collide. The
--    Server Action deletes the previous object afterwards.
--
-- 3. The bucket is public-read and there is deliberately no SELECT policy. An
--    avatar is rendered by the browser from a plain image URL, so a feed page
--    costs no storage round trip per member. Writes still require the owner: the
--    policies below restrict insert, update and delete to the caller's own
--    folder, and public read does not grant the authenticated role the ability to
--    list or download anybody's objects through the storage API.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0004
--
-- `db:validate` parses this file; it does not need a `storage` schema to exist to
-- do so, but applying it does — Supabase always provides one.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- The bucket
-- ---------------------------------------------------------------------------
-- The limits are declared here *and* in src/lib/constants.ts (AVATAR_MAX_BYTES,
-- AVATAR_MIME_TYPES). The browser checks first, so a member gets a readable
-- message; the bucket enforces afterwards, so the check cannot be skipped by
-- posting the request directly. Keep the two in step.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,                                          -- AVATAR_MAX_BYTES (2 MiB)
  array['image/jpeg', 'image/png', 'image/webp']    -- AVATAR_MIME_TYPES
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;


-- ---------------------------------------------------------------------------
-- The column
-- ---------------------------------------------------------------------------
-- Idempotent on purpose. A script that stopped part-way (for instance on a view
-- further down) may already have created the column, and re-running the file has
-- to be able to finish the job rather than halt on `column already exists`.
alter table public.profiles
  add column if not exists avatar_path text;

-- Two rules, both enforced by the database:
--   * the object lives in a folder named after the profile it belongs to;
--   * the name is `<uuid>/<slug>.<jpg|png|webp>` — so a path can never be a URL,
--     a parent-directory hop, or an object this app would not have written.
--
-- Guarded because `add constraint` has no `if not exists`. The check is on the
-- constraint's name and on the table it belongs to, so a constraint of the same
-- name on another table cannot make this one be skipped.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_avatar_path_owned_folder'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_avatar_path_owned_folder
      check (
        avatar_path is null
        or (
          split_part(avatar_path, '/', 1) = id::text
          and avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$'
        )
      );
  end if;
end $$;

comment on column public.profiles.avatar_path is
  'Object key inside the avatars bucket ("<user-id>/<random>.<ext>"), never a URL. NULL means the member has no picture and the UI falls back to their initials.';


-- ---------------------------------------------------------------------------
-- Who may write
-- ---------------------------------------------------------------------------
-- A Supabase project grants table privileges on `storage.objects` to
-- `authenticated`; Row Level Security is what restricts it, exactly as in the
-- public schema (see 0003). These policies are that restriction.
--
-- `(select auth.uid())` rather than a bare `auth.uid()`: wrapping it lets the
-- planner evaluate the call once per statement instead of once per row.

drop policy if exists storage_avatars_insert_own on storage.objects;
create policy storage_avatars_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists storage_avatars_update_own on storage.objects;
create policy storage_avatars_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists storage_avatars_delete_own on storage.objects;
create policy storage_avatars_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );


-- ---------------------------------------------------------------------------
-- Read models
-- ---------------------------------------------------------------------------
-- Every view that carries a member's identity now also carries their picture, so
-- a page never needs a second query per member. They stay `security_invoker`, so
-- `profiles_select_visible` still decides whose avatar a caller may see: a
-- blocked member's picture disappears from the feed at the same moment their
-- name does.
--
-- Replacing a view preserves its privileges, so the grants from 0001/0003 hold.
--
-- Every new column is appended at the END of the select list. `create or replace
-- view` may only *add* columns: it cannot reorder or rename an existing one, so a
-- column inserted in the middle of the list is rejected at apply time with
-- `42P16: cannot change name of view column "bio" to "avatar_path"`. Appending is
-- not a style choice here, it is the only thing Postgres accepts.

-- Discovery: only profiles that opted into being listed, with the signals the
-- UI needs for transparent relevance ordering.
create or replace view public.v_profile_discovery
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.primary_role,
  p.experience_level,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.portfolio_url,
  p.github_url,
  p.created_at,
  p.updated_at,
  coalesce(sk.slugs, '{}') as skill_slugs,
  coalesce(sk.names, '{}') as skill_names,
  public.shared_skill_count(auth.uid(), p.id) as shared_skills,
  public.shared_goal_count(auth.uid(), p.id) as shared_goals,
  p.avatar_path
from public.profiles p
left join lateral (
  select
    array_agg(s.slug order by s.name) as slugs,
    array_agg(s.name order by s.name) as names
  from public.profile_skills ps
  join public.skills s on s.id = ps.skill_id
  where ps.profile_id = p.id
) sk on true
where p.profile_visibility = 'public'
  and p.id <> coalesce(auth.uid(), p.id);

comment on view public.v_profile_discovery is
  'Discovery listing: public profiles only, with shared-skill / shared-goal counts for the viewer.';

-- Single profile view, respecting RLS on profiles (owner sees their own even
-- when it is unlisted or private).
create or replace view public.v_profile_detail
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.primary_role,
  p.experience_level,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.portfolio_url,
  p.github_url,
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  coalesce(sk.ids, '{}') as skill_ids,
  coalesce(sk.slugs, '{}') as skill_slugs,
  coalesce(sk.names, '{}') as skill_names,
  p.avatar_path
from public.profiles p
left join lateral (
  select
    array_agg(s.id order by s.name) as ids,
    array_agg(s.slug order by s.name) as slugs,
    array_agg(s.name order by s.name) as names
  from public.profile_skills ps
  join public.skills s on s.id = ps.skill_id
  where ps.profile_id = p.id
) sk on true;

comment on view public.v_profile_detail is
  'Profile page and editor read model. skill_ids is what the skill picker pre-selects; visibility is decided by RLS on public.profiles.';

-- Member list of a tribe (RLS decides which rows a viewer may see).
create or replace view public.v_tribe_member_list
with (security_invoker = true)
as
select
  m.tribe_id,
  m.user_id,
  m.role,
  m.status,
  m.joined_at,
  p.username,
  p.display_name,
  p.primary_role,
  p.experience_level,
  p.city,
  p.avatar_path
from public.tribe_memberships m
join public.profiles p on p.id = m.user_id;

comment on view public.v_tribe_member_list is
  'Tribe member list for the tribe page; pending requests are only visible to moderators.';

-- Participation list for a session (host + joined participants only).
create or replace view public.v_session_participant_list
with (security_invoker = true)
as
select
  sp.session_id,
  sp.user_id,
  sp.joined_at,
  p.username,
  p.display_name,
  p.primary_role,
  p.experience_level,
  p.avatar_path
from public.session_participants sp
join public.profiles p on p.id = sp.user_id;

comment on view public.v_session_participant_list is
  'Session participants for the session page; visible to the host and joined participants only.';

-- The feed. One row per visible post, with everything a card renders, so the
-- feed never has to run a per-post query.
create or replace view public.v_post_feed
with (security_invoker = true)
as
select
  p.id,
  p.author_id,
  p.tribe_id,
  p.content,
  p.topic_tags,
  p.created_at,
  p.updated_at,
  (p.updated_at > p.created_at) as is_edited,
  ap.username as author_username,
  ap.display_name as author_display_name,
  ap.primary_role as author_primary_role,
  ap.experience_level as author_experience_level,
  ap.city as author_city,
  t.slug as tribe_slug,
  t.name as tribe_name,
  public.post_like_count(p.id) as like_count,
  public.post_comment_count(p.id) as comment_count,
  public.post_is_liked_by(p.id, auth.uid()) as is_liked,
  public.post_is_bookmarked_by(p.id, auth.uid()) as is_bookmarked,
  (p.author_id = auth.uid()) as is_author,
  public.viewer_skill_tag_matches(p.topic_tags) as tag_matches,
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe,
  ap.avatar_path as author_avatar_path
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + the For You relevance signals.';

-- Comments of a post, oldest first, with the author the list needs.
create or replace view public.v_post_comments
with (security_invoker = true)
as
select
  c.id,
  c.post_id,
  c.author_id,
  c.content,
  c.created_at,
  cp.username as author_username,
  cp.display_name as author_display_name,
  cp.primary_role as author_primary_role,
  (c.author_id = auth.uid()) as is_author,
  cp.avatar_path as author_avatar_path
from public.post_comments c
join public.profiles cp on cp.id = c.author_id;

comment on view public.v_post_comments is
  'Comment list for a post. Inner join on profiles keeps step with profile visibility and blocks.';


-- ---------------------------------------------------------------------------
-- The block list
-- ---------------------------------------------------------------------------
-- `blocked_member_summaries()` is SECURITY DEFINER on purpose (see 0002): the
-- caller's own block list must be readable even though `profiles_select_visible`
-- hides the blocked profile. Adding a column changes the function's result type,
-- which `create or replace` cannot do, so the function is dropped and rebuilt
-- and its grants are restated.

drop function if exists public.blocked_member_summaries();

create function public.blocked_member_summaries()
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  blocked_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.blocked_id, p.username, p.display_name, p.avatar_path, b.created_at
  from public.user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

comment on function public.blocked_member_summaries() is
  'The caller''s own block list with the blocked member''s name. Definer rights are required because profiles_select_visible hides blocked profiles.';

revoke execute on function public.blocked_member_summaries() from public, anon;
grant execute on function public.blocked_member_summaries() to authenticated;
