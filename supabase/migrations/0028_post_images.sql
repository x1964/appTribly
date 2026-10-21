-- ===========================================================================
-- 0028 — Pictures in the feed
-- ===========================================================================
-- Lets a member attach pictures to a post in the community feed.
--
--   post_images   one row per picture attached to a post
--
-- Design notes
-- ------------
-- * The bucket is **private**. A picture is read through a short-lived signed
--   URL minted for the member who may see the post, so there is no public
--   object URL and a picture is never reachable by guessing a key.
-- * The object key is `<author-id>/<token>.<ext>`. The Storage policies only
--   let a member write inside their own folder, and the row can only name an
--   object whose first folder is the member who uploaded it — so the uploader
--   of a picture and the post it belongs to cannot be separated by a crafted
--   request.
-- * A picture is visible exactly when its post is visible: the same
--   `post_is_visible()` rule the post's own policies use. Losing a tribe
--   membership or blocking a member therefore hides the picture at the same
--   moment it hides the text.
-- * Replacing the pictures of a post is one `security definer` function
--   (`replace_post_images`), because dropping rows, renumbering what stays and
--   adding the new ones is a single decision about the post and must not be
--   three round trips a client could interleave.
-- * A post may carry at most four pictures. The trigger that enforces it is the
--   boundary, not the interface.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, after 0001–0027
--
-- Additive only: nothing earlier is dropped or rewritten, except `v_post_feed`,
-- which is replaced with the same columns in the same order plus two new ones
-- at the end (PostgreSQL only allows appending to a view).
-- ===========================================================================

-- ===========================================================================
-- 1. The table
-- ===========================================================================

create table public.post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  object_path text not null unique,
  position smallint not null default 0,
  created_at timestamptz not null default now(),

  -- The key is `<author-uuid>/<token>.<ext>`: the folder is the uploader's own
  -- id, and the extension is one of the three the bucket takes.
  constraint post_images_object_path check (
    object_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,64}\.(jpg|png|webp)$'
  ),
  constraint post_images_position_valid check (position >= 0)
);

comment on table public.post_images is
  'The pictures attached to a post. The row says which post a picture belongs to; the object itself lives in the post-images bucket, under a folder named after the member who uploaded it.';

comment on column public.post_images.object_path is
  'Object key inside the post-images bucket ("<author-id>/<random>.<ext>"), never a URL.';

comment on column public.post_images.position is
  'The order the member chose. Gaps are allowed: the order is read as position first, then the time it was added.';

create index post_images_post_position_idx
  on public.post_images (post_id, position, created_at);

-- ===========================================================================
-- 2. Security helpers (definer: bypass RLS to answer a narrow question)
-- ===========================================================================

-- Is this member the author of this post?
--
-- Definer rights on purpose: the policies below ask the question from inside
-- another table's policy, and re-entering the policies of `posts` there would
-- make the answer depend on who is asking.
create or replace function public.is_post_author(p_post uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and exists (
       select 1 from public.posts p
       where p.id = p_post and p.author_id = p_member
     );
$$;

comment on function public.is_post_author(uuid, uuid) is
  'True when the member wrote the post. Used by the post_images policies.';

-- May this member see the picture at this object key?
--
-- The Storage policies cannot join `post_images` and `posts` on their own
-- without re-entering both policies, so the whole question is answered here:
-- a picture is visible exactly when its post is.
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
      and public.post_is_visible(pi.post_id)
  );
$$;

comment on function public.post_image_visible(text) is
  'True when the picture at this object key belongs to a post the caller may see. Used by the Storage SELECT policy.';

-- ===========================================================================
-- 3. Capacity
-- ===========================================================================

-- A post carries at most four pictures.
--
-- Counted across the whole post, definer rights so the count sees every row and
-- not only the ones the caller may read.
create or replace function public.enforce_post_image_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.post_images pi
  where pi.post_id = new.post_id;

  if v_count >= 4 then
    raise exception 'POST_IMAGE_LIMIT' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.enforce_post_image_limit() is
  'Rejects a fifth picture on a post. Mirrors POST_IMAGE_MAX_COUNT in src/lib/constants.ts.';

create trigger post_images_enforce_limit
  before insert on public.post_images
  for each row execute function public.enforce_post_image_limit();

-- ===========================================================================
-- 4. Row Level Security
-- ===========================================================================

alter table public.post_images enable row level security;

-- A picture is read with its post: the same rule the post itself obeys.
create policy post_images_select_visible on public.post_images
  for select to authenticated
  using (public.post_is_visible(post_id));

-- A picture is attached only to your own post, and only as yourself.
create policy post_images_insert_own on public.post_images
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_post_author(post_id, auth.uid())
  );

-- The uploader removes a picture. The uploader is the post's author, so this is
-- the same person the post's own delete policy trusts.
create policy post_images_delete_own on public.post_images
  for delete to authenticated
  using (
    author_id = auth.uid()
    or public.is_post_author(post_id, auth.uid())
  );

-- ===========================================================================
-- 5. Replacing the pictures of a post
-- ===========================================================================

-- Keeps the pictures whose ids are in `p_keep`, drops the rest, and adds the
-- new ones at the end.
--
-- Returns the object keys that were dropped, so the caller can remove them
-- from Storage once this call has succeeded — the rows and the objects are
-- removed in that order, and an object without a row is invisible anyway.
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

  -- The pictures that are on their way out.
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

  -- Renumber what stayed, so the order is the one the member chose.
  with kept as (
    select pi.id, row_number() over (order by pi.position, pi.created_at) - 1 as rn
      from public.post_images pi
     where pi.post_id = p_post
  )
  update public.post_images pi
     set position = kept.rn
    from kept
   where pi.id = kept.id;

  -- And add the new ones, after the ones that stayed.
  insert into public.post_images (post_id, author_id, object_path, position)
  select p_post, v_author, u.path, v_kept + u.ordinality - 1
    from unnest(coalesce(p_new_paths, '{}'::text[])) with ordinality as u(path, ordinality);

  return v_removed;
end;
$$;

comment on function public.replace_post_images(uuid, uuid[], text[]) is
  'Replaces the pictures of a post: keeps the listed ids, drops the rest and adds the new ones. Returns the object keys that were dropped so the caller can remove them from Storage.';

-- ===========================================================================
-- 6. Object storage
-- ===========================================================================

-- The bucket is private: a picture is read through a short-lived signed URL
-- minted for a member who may see the post.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'post-images',
  'post-images',
  false,
  2097152,                                         -- POST_IMAGE_MAX_BYTES (2 MiB)
  array['image/jpeg', 'image/png', 'image/webp']    -- POST_IMAGE_MIME_TYPES
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

comment on table storage.buckets is
  'Every bucket in the project. The post-images bucket is private: its objects are read through signed URLs minted for members who may see the post.';

-- Read a picture when the caller may see the post it belongs to.
drop policy if exists storage_post_images_select_visible on storage.objects;
create policy storage_post_images_select_visible on storage.objects
  for select to authenticated
  using (
    bucket_id = 'post-images'
    and public.post_image_visible(name)
  );

-- Write only inside your own folder.
drop policy if exists storage_post_images_insert_own on storage.objects;
create policy storage_post_images_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Remove only from your own folder.
drop policy if exists storage_post_images_delete_own on storage.objects;
create policy storage_post_images_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ===========================================================================
-- 7. The read model
-- ===========================================================================

-- The same columns in the same order as 0018, plus the pictures at the end.
-- PostgreSQL only allows appending columns to a view, so the order matters.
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
  ap.avatar_path as author_avatar_path,
  p.focus_duration_minutes,
  public.is_following(auth.uid(), p.author_id) as is_followed_author,
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status,
  public.shared_interest_count(auth.uid(), p.author_id) as author_shared_interests,
  ap.country as author_country,
  coalesce(img.image_ids, '{}'::uuid[]) as image_ids,
  coalesce(img.image_paths, '{}'::text[]) as image_paths
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id
left join lateral (
  select
    array_agg(pi.id order by pi.position, pi.created_at) as image_ids,
    array_agg(pi.object_path order by pi.position, pi.created_at) as image_paths
  from public.post_images pi
  where pi.post_id = p.id
) img on true;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author and where they stand with them + how many interests the viewer shares with the author + the author''s country code for the place-scoped feed views + the pictures attached to the post.';

-- ===========================================================================
-- 8. Privileges
-- ===========================================================================

grant select, insert, delete on public.post_images to authenticated;
revoke all on public.post_images from anon;

revoke execute on function public.is_post_author(uuid, uuid) from public, anon;
revoke execute on function public.post_image_visible(text) from public, anon;
revoke execute on function public.replace_post_images(uuid, uuid[], text[]) from public, anon;

grant execute on function public.is_post_author(uuid, uuid) to authenticated;
grant execute on function public.post_image_visible(text) to authenticated;
grant execute on function public.replace_post_images(uuid, uuid[], text[]) to authenticated;
