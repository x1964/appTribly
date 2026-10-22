-- ===========================================================================
-- 0033 — A post's audience and whether it accepts comments
-- ===========================================================================
-- The feed composer now offers a real audience choice. Until this migration,
-- a post was visible to every signed-in member who could read the author and,
-- when attributed to a tribe, to members who could see that tribe. This stores
-- the audience and makes the policies enforce it:
--
--   * everyone — the old behaviour, optionally narrowed to one tribe;
--   * friends  — the author and accepted friends;
--   * only_me  — the author.
--
-- A post shared with a specific community keeps audience 'everyone' and is
-- narrowed by the existing `tribe_viewable_by` rule. The composer clears the
-- tribe when the member chooses friends or only me, and the second check
-- constraint makes that combination impossible from any client.
--
-- `comments_disabled` is the composer's "Comments allowed" switch. It is
-- enforced in the comment INSERT policy, not only in the interface, so a
-- tampered request cannot add a comment to a post that has comments off.
-- Comments written before the switch was turned off stay readable.
--
-- Apply this to a hosted project only after review: it adds two columns,
-- re-creates one policy and one helper, and replaces the feed view at the end
-- (adding two columns, which `create or replace view` allows without dropping
-- the existing grants).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. The columns
-- ---------------------------------------------------------------------------

alter table public.posts
  add column audience text not null default 'everyone',
  add column comments_disabled boolean not null default false;

alter table public.posts
  add constraint posts_audience_valid
    check (audience in ('everyone', 'friends', 'only_me')),
  add constraint posts_audience_tribe_valid
    check (audience = 'everyone' or tribe_id is null);

comment on column public.posts.audience is
  'Who may read the post: everyone (subject to profile and tribe rules), friends (accepted friendships) or only_me (the author). Mirrors POST_AUDIENCES in src/lib/constants.ts.';
comment on column public.posts.comments_disabled is
  'True when the author has turned comments off. Enforced by post_comments_allowed() on INSERT; existing comments stay readable.';

-- ---------------------------------------------------------------------------
-- 2. Visibility
-- ---------------------------------------------------------------------------
-- The author always reads their own post. Otherwise the author's profile must
-- be readable (which already covers private profiles and blocks in either
-- direction), and the audience must be satisfied:
--
--   * everyone: no further gate beyond the optional tribe;
--   * friends:  an accepted friendship;
--   * only_me:  the author branch above, and nothing else.
--
-- Kept in step with `post_is_visible()` below: the policy decides what the feed
-- can select, and the helper decides whether engagement may attach to a post.

drop policy if exists posts_select_visible on public.posts;

create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    author_id = auth.uid()
    or (
      public.profile_is_readable(author_id)
      and (
        (
          audience = 'everyone'
          and (
            tribe_id is null
            or public.tribe_viewable_by(tribe_id, auth.uid())
          )
        )
        or (
          audience = 'friends'
          and public.friendship_status(auth.uid(), author_id) = 'friends'
        )
      )
    )
  );

create or replace function public.post_is_visible(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = post
      and (
        p.author_id = auth.uid()
        or (
          public.profile_is_readable(p.author_id)
          and (
            (
              p.audience = 'everyone'
              and (
                p.tribe_id is null
                or public.tribe_viewable_by(p.tribe_id, auth.uid())
              )
            )
            or (
              p.audience = 'friends'
              and public.friendship_status(auth.uid(), p.author_id) = 'friends'
            )
          )
        )
      )
  );
$$;

comment on function public.post_is_visible(uuid) is
  'Mirrors the posts_select_visible policy, including the stored audience. Used by the like/comment/bookmark/picture policies so engagement cannot be attached to a post the caller cannot see.';

-- ---------------------------------------------------------------------------
-- 3. Comments
-- ---------------------------------------------------------------------------
-- The INSERT policy asks a narrow question: is the post visible to the caller
-- and has its author left comments on? A definer function is used so the answer
-- does not depend on the caller being able to select the post row directly.

create or replace function public.post_comments_allowed(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = post
      and not p.comments_disabled
      and public.post_is_visible(p.id)
  );
$$;

comment on function public.post_comments_allowed(uuid) is
  'True when the caller may add a comment: the post is visible and its author has not turned comments off. Used by post_comments_insert_own; existing comments are not affected.';

revoke execute on function public.post_comments_allowed(uuid) from public, anon;
grant execute on function public.post_comments_allowed(uuid) to authenticated;

drop policy if exists post_comments_insert_own on public.post_comments;

create policy post_comments_insert_own on public.post_comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.post_comments_allowed(post_id)
  );

-- ---------------------------------------------------------------------------
-- 4. The feed read model
-- ---------------------------------------------------------------------------
-- Same shape as 0031 with the two new columns appended. Appending is what lets
-- `create or replace view` keep every existing column, grant and dependent
-- reader intact.

create or replace view public.v_post_feed
with (security_invoker = true)
as
select
  p.id,
  p.author_id,
  p.tribe_id,
  p.content,
  p.created_at,
  p.updated_at,
  (p.updated_at > p.created_at) as is_edited,
  ap.username as author_username,
  ap.display_name as author_display_name,
  ap.city as author_city,
  t.slug as tribe_slug,
  t.name as tribe_name,
  public.post_like_count(p.id) as like_count,
  public.post_comment_count(p.id) as comment_count,
  public.post_is_liked_by(p.id, auth.uid()) as is_liked,
  public.post_is_bookmarked_by(p.id, auth.uid()) as is_bookmarked,
  (p.author_id = auth.uid()) as is_author,
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe,
  ap.avatar_path as author_avatar_path,
  p.focus_duration_minutes,
  public.is_following(auth.uid(), p.author_id) as is_followed_author,
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status,
  public.shared_interest_count(auth.uid(), p.author_id) as author_shared_interests,
  ap.country as author_country,
  coalesce(img.image_ids, '{}'::uuid[]) as image_ids,
  coalesce(img.image_paths, '{}'::text[]) as image_paths,
  p.audience,
  p.comments_disabled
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
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + the viewer''s relation to the author + shared interests + the author''s country + the pictures + the stored audience and comment setting (0033).';
