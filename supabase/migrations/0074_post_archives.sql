-- ===========================================================================
-- 0074 - Archiving posts
-- ===========================================================================
--
-- A member who does not want to see a post again can archive it: the post
-- leaves their feeds but is never deleted, and they can bring it back from the
-- feed's "Archived" view. Archive is personal — like a bookmark it is a row
-- only its owner can write, and like a block it changes what *this member's*
-- read models return, never what anybody else sees.
--
-- The shape deliberately mirrors `post_bookmarks` (0004, narrowed by 0052 and
-- 0071):
--
--   * `post_archives` has no SELECT policy. An archive is only ever read
--     through `post_is_archived_by()` inside the feed views, so the table is
--     never exposed in bulk and "who archived what" cannot leak.
--   * Writes are the caller's own and re-check `post_is_visible`, the same
--     rule the posts policy enforces, so an archive cannot be attached to a
--     post the member cannot see.
--   * `v_post_feed` gains `is_archived` as its last column. `create or
--     replace view` may only append, and it does.
--   * `v_global_feed` is recreated with `not is_archived` added to its WHERE.
--     That one clause removes the post from every global surface — the feed
--     tabs, author listings and post counts — because they all read this
--     view. Community boards keep reading `v_post_feed` and still show the
--     post, now carrying `is_archived` so the card can say so and offer a
--     restore; archiving is "not in my feeds", not "gone from the community".
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0073
-- ===========================================================================

create table public.post_archives (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (post_id, user_id)
);

comment on table public.post_archives is
  'Private per-member archive marks. No SELECT policy: archives are read only through post_is_archived_by() inside the feed views.';

alter table public.post_archives enable row level security;

-- Same contract as post_bookmarks: insert only your own row, only for a post
-- you can actually see; delete only your own row.
create policy post_archives_insert_self on public.post_archives
  for insert to authenticated
  with check (user_id = auth.uid() and public.post_is_visible(post_id));

create policy post_archives_delete_self on public.post_archives
  for delete to authenticated
  using (user_id = auth.uid());

-- Written and removed, never read in bulk. The column-level SELECT exists so
-- the caller's own DELETE filter can be evaluated — the same reason 0052 gave
-- it to post_likes and post_bookmarks.
grant insert (post_id, user_id) on public.post_archives to authenticated;
grant delete on public.post_archives to authenticated;
grant select (post_id, user_id) on public.post_archives to authenticated;

revoke all on public.post_archives from anon;

-- ---------------------------------------------------------------------------
-- The per-viewer flag the feed views report.
-- ---------------------------------------------------------------------------

create or replace function public.post_is_archived_by(p_post_id uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and exists (
       select 1 from public.post_archives a
       where a.post_id = p_post_id and a.user_id = p_member
     );
$$;

comment on function public.post_is_archived_by(uuid, uuid) is
  'True when this member archived the post. Read only inside the feed views; the table itself has no SELECT policy.';

revoke execute on function public.post_is_archived_by(uuid, uuid) from public, anon;
grant execute on function public.post_is_archived_by(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- v_post_feed gains `is_archived` as its last column (definition unchanged
-- from 0054 otherwise).
-- ---------------------------------------------------------------------------

create or replace view public.v_post_feed
with (security_invoker = true)
as
select
  p.id, p.author_id, p.tribe_id, p.content, p.created_at, p.updated_at,
  (p.updated_at > p.created_at) as is_edited,
  ap.username as author_username, ap.display_name as author_display_name,
  ap.city as author_city, t.slug as tribe_slug, t.name as tribe_name,
  public.post_like_count(p.id) as like_count,
  public.post_comment_count(p.id) as comment_count,
  public.post_is_liked_by(p.id, auth.uid()) as is_liked,
  public.post_is_bookmarked_by(p.id, auth.uid()) as is_bookmarked,
  (p.author_id = auth.uid()) as is_author,
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe,
  ap.avatar_path as author_avatar_path, p.focus_duration_minutes,
  public.is_following(auth.uid(), p.author_id) as is_followed_author,
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status,
  public.shared_interest_count(auth.uid(), p.author_id) as author_shared_interests,
  ap.country as author_country,
  coalesce(img.image_ids, '{}'::uuid[]) as image_ids,
  coalesce(img.image_paths, '{}'::text[]) as image_paths,
  p.audience, p.comments_disabled, p.distribution_scope,
  p.global_published_at, p.global_published_by,
  ((p.tribe_id is null and p.distribution_scope = 'global') or
   (p.tribe_id is not null and p.distribution_scope = 'global' and p.global_published_at is not null and coalesce(t.visibility, '') = 'public')) as show_in_global_feed,
  (p.tribe_id is not null and coalesce(t.visibility, '') = 'public' and public.can_manage_tribe(p.tribe_id, auth.uid())) as can_manage_publication,
  p.post_kind, p.check_in_id,
  public.post_is_archived_by(p.id, auth.uid()) as is_archived
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id
left join lateral (
  select array_agg(pi.id order by pi.position, pi.created_at) as image_ids,
         array_agg(pi.object_path order by pi.position, pi.created_at) as image_paths
  from public.post_images pi where pi.post_id = p.id
) img on true;

comment on view public.v_post_feed is 'Feed read model; is_archived (0074) reports the viewer''s own archive mark so community boards can badge and restore.';

-- ---------------------------------------------------------------------------
-- v_global_feed drops archived posts for the viewer. `select *` re-expands
-- against the new v_post_feed, appending is_archived at the end — the only
-- column change `create or replace view` allows.
-- ---------------------------------------------------------------------------

create or replace view public.v_global_feed
with (security_invoker = true)
as
select *
from public.v_post_feed
where show_in_global_feed
  and not is_archived;

comment on view public.v_global_feed is
  'The global feed: standalone posts plus community posts an owner/admin published from a community that is still public, minus posts the viewer archived (0074). Community-only content is absent by construction.';
