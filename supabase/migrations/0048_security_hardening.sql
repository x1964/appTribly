-- ===========================================================================
-- 0048 - Security hardening
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- An audit of the schema as it stands after 0047 found four gaps between what
-- docs/SECURITY.md promises and what Postgres enforces:
--
--   1. `circle_share_links` never had RLS enabled. Its owner-only policy was
--      inert, so any signed-in member could read every circle's invite token
--      and join a circle they were never invited to.
--   2. The `shared_interest_*` / `shared_goal_count` helpers accepted both
--      member ids from the caller. Passing a victim's id twice returned that
--      member's own interest list, bypassing `profiles_select_visible`.
--   3. `public.profiles` was readable column-for-column, including the raw
--      `birth_date`, which the product only ever shows as a zodiac sign.
--   4. `post_images.object_path` was not tied to the uploader's folder, so a
--      row could point at a deleted member's orphaned Storage object.
--
-- It also closes two smaller ones found in the same pass: a removed community
-- member could detach a post from a community they can no longer see (the
-- trigger's existence check ran under their RLS), and a manager could record an
-- affiliation to a community they cannot view.
--
-- This migration is additive except for the explicit `drop view` below, which
-- is required because `create or replace view` cannot delete a column. The view
-- is recreated in place from the 0037 definition with one column removed, and
-- its grants are restored.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0047
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Circle invite tokens are the owner's, not the directory's
-- ---------------------------------------------------------------------------
-- 0022 created the table and `circle_share_links_select_owner`, then granted
-- SELECT to `authenticated` without ever enabling RLS. Policies do nothing on a
-- table where RLS is off, so the grant read every row. The policy is already
-- correct; it only needs to take effect.

alter table public.circle_share_links enable row level security;

comment on table public.circle_share_links is
  'The current invite token of one circle. RLS is enabled (0048): only the circle owner may select it, and only the join_circle_by_token() function reads it for anybody else.';


-- ---------------------------------------------------------------------------
-- 2. Shared-interest helpers answer for the caller only
-- ---------------------------------------------------------------------------
-- Every internal caller passes `auth.uid()` as `viewer` (v_profile_detail,
-- v_profile_discovery and v_post_feed). The argument existed for the SQL shape,
-- not for the client, so a direct RPC call with two victim ids could read that
-- member's private picks. `viewer = auth.uid()` makes the helper answer one
-- question: "what do *I* share with them".

create or replace function public.shared_interest_count(viewer uuid, other uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(cardinality((
    select array(
      select unnest(v.interests) intersect select unnest(o.interests)
    )
    from public.profiles v, public.profiles o
    where v.id = viewer
      and o.id = other
      and viewer = auth.uid()
  )), 0);
$$;

create or replace function public.shared_interest_list(viewer uuid, other uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select array(
      select unnest(v.interests) intersect select unnest(o.interests)
    )
    from public.profiles v, public.profiles o
    where v.id = viewer
      and o.id = other
      and viewer = auth.uid()
  ), '{}'::text[]);
$$;

create or replace function public.shared_goal_count(viewer uuid, other uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(cardinality(array(
    select unnest(v.collaboration_goals)
    intersect
    select unnest(o.collaboration_goals)
  )), 0)
  from public.profiles v, public.profiles o
  where v.id = viewer
    and o.id = other
    and viewer = auth.uid();
$$;

comment on function public.shared_interest_count(uuid, uuid) is
  'How many interests two members have in common. Answers only when `viewer` is the caller (0048).';
comment on function public.shared_interest_list(uuid, uuid) is
  'The interests two members have in common. Answers only when `viewer` is the caller (0048).';
comment on function public.shared_goal_count(uuid, uuid) is
  'How many collaboration goals two members have in common. Answers only when `viewer` is the caller (0048).';

revoke execute on function public.shared_interest_count(uuid, uuid) from public, anon;
revoke execute on function public.shared_interest_list(uuid, uuid) from public, anon;
revoke execute on function public.shared_goal_count(uuid, uuid) from public, anon;
grant execute on function public.shared_interest_count(uuid, uuid) to authenticated;
grant execute on function public.shared_interest_list(uuid, uuid) to authenticated;
grant execute on function public.shared_goal_count(uuid, uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 3. "Am I following them?" answers for the caller only
-- ---------------------------------------------------------------------------
-- Same shape as §2: a relationship oracle if the follower id is arbitrary.
-- Every internal caller already passes `auth.uid()`.

create or replace function public.is_following(p_follower uuid, p_following uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_follower is not null
     and p_following is not null
     and p_follower = auth.uid()
     and exists (
       select 1 from public.follows f
       where f.follower_id = p_follower
         and f.following_id = p_following
     );
$$;

comment on function public.is_following(uuid, uuid) is
  'True when the caller follows the second member. The first argument must be the caller (0048). Used by the profile and feed views, so no caller reads public.follows directly.';

revoke execute on function public.is_following(uuid, uuid) from public, anon;
grant execute on function public.is_following(uuid, uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 4. Date of birth is not readable by other members
-- ---------------------------------------------------------------------------
-- `profiles_select_visible` decides rows; it cannot decide columns. The
-- table-wide SELECT from 0003 therefore exposed `birth_date` to every member for
-- every non-private profile, however the UI chose to render it.
--
-- Column privileges are the narrow tool Postgres gives us: `authenticated` keeps
-- every column except `birth_date`. `insert`/`update` stay table-wide so the
-- owner's own editor still works, and RLS still narrows those writes to their
-- own row.
--
-- `v_profile_detail` is a `security_invoker` view, so it cannot expose a column
-- the invoker may not read. It is recreated without `birth_date`; the card's
-- zodiac sign is computed from the date inside a definer function, so the view
-- carries the derived sign and never the date.
--
-- The member's own editor still needs the date they typed. That one read is
-- `viewer_birth_date()`, which returns `auth.uid()`'s own value and nothing else.

revoke select on public.profiles from authenticated;

grant select (
  id,
  username,
  display_name,
  avatar_path,
  bio,
  interests,
  collaboration_goals,
  city,
  profile_visibility,
  onboarding_completed_at,
  occupation,
  gender,
  country,
  verified_at,
  created_at,
  updated_at
) on public.profiles to authenticated;

revoke all on public.profiles from anon;

create or replace function public.viewer_birth_date()
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select p.birth_date
  from public.profiles p
  where p.id = auth.uid();
$$;

comment on function public.viewer_birth_date() is
  'The caller''s own date of birth (0048). The only read path for the raw date after birth_date was withheld from the authenticated role.';

revoke execute on function public.viewer_birth_date() from public, anon;
grant execute on function public.viewer_birth_date() to authenticated;

-- The same twelve boundaries as `zodiacFor()` in src/features/profiles/rules.ts.
-- Only the sign name crosses the boundary; the date stays in the function.
create or replace function public.profile_zodiac(p_profile uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when b.birth_date is null then null
    when extract(month from b.birth_date) = 1 then
      case when extract(day from b.birth_date) >= 20 then 'Aquarius' else 'Capricorn' end
    when extract(month from b.birth_date) = 2 then
      case when extract(day from b.birth_date) >= 19 then 'Pisces' else 'Aquarius' end
    when extract(month from b.birth_date) = 3 then
      case when extract(day from b.birth_date) >= 21 then 'Aries' else 'Pisces' end
    when extract(month from b.birth_date) = 4 then
      case when extract(day from b.birth_date) >= 20 then 'Taurus' else 'Aries' end
    when extract(month from b.birth_date) = 5 then
      case when extract(day from b.birth_date) >= 21 then 'Gemini' else 'Taurus' end
    when extract(month from b.birth_date) = 6 then
      case when extract(day from b.birth_date) >= 21 then 'Cancer' else 'Gemini' end
    when extract(month from b.birth_date) = 7 then
      case when extract(day from b.birth_date) >= 23 then 'Leo' else 'Cancer' end
    when extract(month from b.birth_date) = 8 then
      case when extract(day from b.birth_date) >= 23 then 'Virgo' else 'Leo' end
    when extract(month from b.birth_date) = 9 then
      case when extract(day from b.birth_date) >= 23 then 'Libra' else 'Virgo' end
    when extract(month from b.birth_date) = 10 then
      case when extract(day from b.birth_date) >= 23 then 'Scorpio' else 'Libra' end
    when extract(month from b.birth_date) = 11 then
      case when extract(day from b.birth_date) >= 22 then 'Sagittarius' else 'Scorpio' end
    when extract(month from b.birth_date) = 12 then
      case when extract(day from b.birth_date) >= 22 then 'Capricorn' else 'Sagittarius' end
  end
  from public.profiles b
  where b.id = p_profile
    and public.profile_is_readable(p_profile);
$$;

comment on function public.profile_zodiac(uuid) is
  'The zodiac sign derived from a readable member''s birth date (0048). Returns the sign name only, never the date.';

revoke execute on function public.profile_zodiac(uuid) from public, anon;
grant execute on function public.profile_zodiac(uuid) to authenticated;

drop view if exists public.v_profile_detail;

create view public.v_profile_detail
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  p.avatar_path,
  public.is_following(auth.uid(), p.id) as is_followed_by_viewer,
  public.follower_count(p.id) as follower_count,
  public.following_count(p.id) as following_count,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.friend_count(p.id) as friend_count,
  p.occupation,
  p.country,
  public.profile_zodiac(p.id) as zodiac,
  (p.verified_at is not null) as is_verified
from public.profiles p;

comment on view public.v_profile_detail is
  'Profile page and editor read model. Visibility is decided by RLS on public.profiles and the caller''s column privileges; the follow and friendship columns describe the viewer''s own relationship to the profile. The raw birth date is deliberately absent (0048): the view carries only the derived zodiac sign, and only the member can read their own date through viewer_birth_date().';

grant select on public.v_profile_detail to authenticated;
revoke all on public.v_profile_detail from anon;


-- ---------------------------------------------------------------------------
-- 5. A post picture belongs to the folder of the member who uploaded it
-- ---------------------------------------------------------------------------
-- The row was trusted to describe the object: any path that matched the shape
-- was accepted, and the Storage policy grants a signed URL when *a* visible row
-- names the object. A deleted post leaves its object behind, so an attacker
-- could claim a victim's orphaned key with a row of their own.
--
-- The fix binds the row to the uploader in three places: a constraint, the
-- insert policy, and the one function that writes the rows. `not valid` keeps a
-- legacy row from blocking the migration; new and updated rows are checked.

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'post_images_object_path_author_folder'
      and conrelid = 'public.post_images'::regclass
  ) then
    alter table public.post_images
      add constraint post_images_object_path_author_folder
      check (split_part(object_path, '/', 1) = author_id::text)
      not valid;
  end if;
end $$;

drop policy if exists post_images_insert_own on public.post_images;

create policy post_images_insert_own on public.post_images
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_post_author(post_id, auth.uid())
    and split_part(object_path, '/', 1) = auth.uid()::text
  );

create or replace function public.post_image_visible(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.post_images pi
    where pi.object_path = p_name
      and split_part(pi.object_path, '/', 1) = pi.author_id::text
      and public.post_is_visible(pi.post_id)
  );
$$;

comment on function public.post_image_visible(text) is
  'True when the picture at this object key belongs to a post the caller may see and the key sits in its uploader''s folder (0048). Used by the Storage SELECT policy.';

create or replace function public.replace_post_images(
  p_post uuid,
  p_keep uuid[],
  p_new_paths text[]
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid := auth.uid();
  v_removed text[] := '{}';
  v_kept integer;
begin
  if v_author is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if not public.is_post_author(p_post, v_author) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  -- Check every new key before touching a row: a key outside the caller's
  -- folder is not theirs to attach, whatever the row says.
  if exists (
    select 1
    from unnest(coalesce(p_new_paths, '{}'::text[])) as u(path)
    where split_part(u.path, '/', 1) <> v_author::text
  ) then
    raise exception 'POST_IMAGE_PATH_INVALID' using errcode = '42501';
  end if;

  select coalesce(array_agg(pi.object_path), '{}')
    into v_removed
    from public.post_images pi
   where pi.post_id = p_post
     and not (pi.id = any(coalesce(p_keep, '{}'::uuid[])));

  delete from public.post_images
   where post_id = p_post
     and not (id = any(coalesce(p_keep, '{}'::uuid[])));

  select count(*) into v_kept
    from public.post_images
   where post_id = p_post;

  if v_kept + coalesce(array_length(p_new_paths, 1), 0) > 4 then
    raise exception 'POST_IMAGE_LIMIT' using errcode = 'P0001';
  end if;

  with kept as (
    select pi.id, row_number() over (order by pi.position, pi.created_at) - 1 as rn
      from public.post_images pi
     where pi.post_id = p_post
  )
  update public.post_images pi
     set position = kept.rn
    from kept
   where pi.id = kept.id;

  insert into public.post_images (post_id, author_id, object_path, position)
  select p_post, v_author, u.path, v_kept + u.ordinality - 1
    from unnest(coalesce(p_new_paths, '{}'::text[])) with ordinality as u(path, ordinality);

  return v_removed;
end;
$$;

comment on function public.replace_post_images(uuid, uuid[], text[]) is
  'Replaces the pictures of a post: keeps the listed ids, drops the rest and adds the new ones. Every new key must sit in the caller''s own folder (0048). Returns the object keys that were dropped so the caller can remove them from Storage.';


-- ---------------------------------------------------------------------------
-- 6. A community post cannot be detached by somebody who can no longer see it
-- ---------------------------------------------------------------------------
-- `posts_enforce_distribution()` is `security invoker`, so its existence check
-- ran under the caller's RLS: a removed member could not see the community row,
-- the check found "no community", and the post was detached and then readable
-- by everybody as a standalone post. The question is about the community, not
-- about the caller's access to it, so it moves to a definer helper.

create or replace function public.community_exists(p_community uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_community is not null
     and exists (select 1 from public.tribes t where t.id = p_community);
$$;

comment on function public.community_exists(uuid) is
  'True when a community row exists, regardless of whether the caller may see it. Used by the post distribution trigger (0048).';

revoke execute on function public.community_exists(uuid) from public, anon;
grant execute on function public.community_exists(uuid) to authenticated;

create or replace function public.posts_enforce_distribution()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.tribe_id is null then
      new.distribution_scope := 'global';
    else
      new.distribution_scope := 'community_only';
    end if;
    new.global_published_at := null;
    new.global_published_by := null;
    return new;
  end if;

  if new.tribe_id is distinct from old.tribe_id then
    if old.tribe_id is not null and new.tribe_id is null
       and public.community_exists(old.tribe_id) then
      raise exception 'COMMUNITY_POST_MUST_STAY_IN_COMMUNITY' using errcode = '42501';
    end if;

    if new.tribe_id is null and old.tribe_id is not null then
      new.distribution_scope := 'community_only';
    elsif new.tribe_id is null then
      new.distribution_scope := 'global';
    else
      new.distribution_scope := 'community_only';
    end if;
    new.global_published_at := null;
    new.global_published_by := null;
  end if;

  if new.distribution_scope is distinct from old.distribution_scope
     and coalesce(current_setting('tribly.community_publication', true), '') <> 'on' then
    raise exception 'PUBLICATION_STATE_MANAGED' using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.posts_enforce_distribution() is
  'Derives posts.distribution_scope on insert, resets it when a post changes community, and refuses a scope change that did not come from publish_post_to_global()/remove_post_from_global(). The community existence check is definer-backed since 0048.';


-- ---------------------------------------------------------------------------
-- 7. An affiliation points at a community the manager can actually see
-- ---------------------------------------------------------------------------
-- The insert policy checked the manager's rights on the source community only,
-- so a private community's uuid could be recorded from outside. The SELECT
-- policy already hides such a row; this stops it being written at all.

drop policy if exists community_affiliations_insert_manager on public.community_affiliations;

create policy community_affiliations_insert_manager on public.community_affiliations
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.can_manage_tribe(tribe_id, auth.uid())
    and public.tribe_viewable_by(affiliated_tribe_id, auth.uid())
  );


-- ---------------------------------------------------------------------------
-- 8. Public EXECUTE on the helpers above
-- ---------------------------------------------------------------------------
-- PostgreSQL grants EXECUTE to PUBLIC by default. Sections 2 and 3 revoked that
-- for the functions they replaced; this is the belt-and-braces pass over the
-- remaining helpers from the same family, so a re-run in a fresh database
-- cannot leave an anonymous caller holding them.

revoke execute on function public.shared_interest_count(uuid, uuid) from public, anon;
revoke execute on function public.shared_interest_list(uuid, uuid) from public, anon;
revoke execute on function public.shared_goal_count(uuid, uuid) from public, anon;
revoke execute on function public.is_following(uuid, uuid) from public, anon;
revoke execute on function public.community_exists(uuid) from public, anon;
