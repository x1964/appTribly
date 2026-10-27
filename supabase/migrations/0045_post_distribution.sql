-- ===========================================================================
-- 0045 - Community posts and the global feed are separate scopes
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A post written inside a community belonged to that community, but until now
-- `v_post_feed` returned every post the viewer could read, so a community post
-- also appeared in Global, in the country/city views and in the Communities tab
-- of the global feed. Community visibility and global-feed visibility were the
-- same decision.
--
-- They are now two decisions:
--
--   * a standalone post (no `tribe_id`) is global, exactly as before;
--   * a community post is `community_only` on creation, whatever its author or
--     the community's privacy setting says;
--   * only the community's owner or an admin may publish it to the global feed,
--     and only when the community itself is public;
--   * removing that approval leaves the post in its community — with its
--     comments, likes and pictures — and only takes it out of the global feed.
--
-- How the rule is enforced
-- ------------------------
-- 1. `posts.distribution_scope` stores the decision. A BEFORE trigger derives it
--    on INSERT (community → community_only, standalone → global) and resets it
--    whenever a post moves between a community and the global feed, so a crafted
--    insert cannot publish itself.
-- 2. UPDATE on the three distribution columns is revoked from `authenticated`
--    and only the two SECURITY DEFINER functions below may change them. The
--    trigger is a second lock: a scope change is refused unless the function
--    marked the transaction.
-- 3. `v_post_feed` gains the decision and `v_global_feed` is the same read model
--    narrowed to `show_in_global_feed`. Every global-feed query — first page,
--    load more, author profile — reads `v_global_feed`, so the filter cannot be
--    forgotten in one code path. The community pages keep reading `v_post_feed`.
-- 4. A community that stops being public has its published posts reset by a
--    trigger, and `show_in_global_feed` also checks the community's current
--    visibility, so a stale approval can never expose content.
--
-- Existing data: community posts that were written before this migration start
-- as `community_only`. That is the safest interpretation of the product rule —
-- they stay visible exactly where they were written and do not appear in the
-- global feed until a manager approves them.
--
-- Additive only: no column is dropped, and `v_post_feed` keeps its column order
-- with the new columns appended.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0044
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. The stored decision
-- ---------------------------------------------------------------------------

alter table public.posts
  add column if not exists distribution_scope text not null default 'global',
  add column if not exists global_published_at timestamptz,
  add column if not exists global_published_by uuid
    references public.profiles (id) on delete set null;

alter table public.posts
  drop constraint if exists posts_distribution_scope_valid,
  drop constraint if exists posts_distribution_consistent;

alter table public.posts
  add constraint posts_distribution_scope_valid
    check (distribution_scope in ('global', 'community_only')),
  add constraint posts_distribution_consistent
    check (
      -- A standalone post is global and has no community approval to record.
      (
        tribe_id is null
        and distribution_scope = 'global'
        and global_published_at is null
        and global_published_by is null
      )
      -- A post whose community has been deleted keeps its community-only scope:
      -- it is not silently promoted to a global post.
      or (
        tribe_id is null
        and distribution_scope = 'community_only'
        and global_published_at is null
        and global_published_by is null
      )
      -- A community post is either held inside the community, or approved by a
      -- manager with the instant of that approval.
      or (
        tribe_id is not null
        and (
          (
            distribution_scope = 'community_only'
            and global_published_at is null
            and global_published_by is null
          )
          or (
            distribution_scope = 'global'
            and global_published_at is not null
          )
        )
      )
    );

comment on column public.posts.distribution_scope is
  'global: a standalone post, or a community post an owner/admin approved for the global feed. community_only: visible only inside its community (the default for every community post).';
comment on column public.posts.global_published_at is
  'When an owner/admin approved the post for the global feed. Null while the post is community_only.';
comment on column public.posts.global_published_by is
  'The owner/admin who last approved the post for the global feed. Cleared when approval is removed.';

-- Existing community posts are held inside their community from now on. This is
-- the business rule applied to data written before it existed.
update public.posts p
   set distribution_scope = 'community_only',
       global_published_at = null,
       global_published_by = null
 where p.tribe_id is not null
   and p.distribution_scope <> 'community_only';

-- Global feed reads are ordered by (created_at, id); this partial index serves
-- the published half of the feed without indexing community-only posts.
create index if not exists posts_global_distribution_idx
  on public.posts (created_at desc, id desc)
  where distribution_scope = 'global';

-- ---------------------------------------------------------------------------
-- 2. The two locks: a trigger and column privileges
-- ---------------------------------------------------------------------------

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
      -- Every community post starts inside its community, whatever the payload
      -- says and whatever the community's privacy is.
      new.distribution_scope := 'community_only';
    end if;
    new.global_published_at := null;
    new.global_published_by := null;
    return new;
  end if;

  -- Moving a post between communities, or into one, starts the decision again.
  -- Taking a post out of its community is not an alternative way to publish it,
  -- so it is refused while the community still exists. The one exception is the
  -- community's own deletion (`on delete set null`): the post keeps the
  -- community-only scope, and the view below keeps it out of the global feed.
  if new.tribe_id is distinct from old.tribe_id then
    if old.tribe_id is not null and new.tribe_id is null
       and exists (select 1 from public.tribes t where t.id = old.tribe_id) then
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

  -- The definer functions below set this transaction-local mark. A direct UPDATE
  -- from an authenticated client never has it, so even a client that somehow
  -- acquired UPDATE on the column cannot promote a post.
  if new.distribution_scope is distinct from old.distribution_scope
     and coalesce(current_setting('tribly.community_publication', true), '') <> 'on' then
    raise exception 'PUBLICATION_STATE_MANAGED' using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.posts_enforce_distribution() is
  'Derives posts.distribution_scope on insert, resets it when a post changes community, and refuses a scope change that did not come from publish_post_to_global()/remove_post_from_global().';

drop trigger if exists posts_enforce_distribution on public.posts;

create trigger posts_enforce_distribution
  before insert or update on public.posts
  for each row execute function public.posts_enforce_distribution();

-- Column privileges are the lock the trigger backs up. `authenticated` keeps
-- INSERT (the trigger derives the scope) and every ordinary editable column, but
-- loses UPDATE on the three publication columns. The SECURITY DEFINER functions
-- below run as the table owner and are not affected. Any future column added to
-- `posts` and edited by a member must be granted here as well.
revoke update on public.posts from authenticated;

grant update (content, tribe_id, audience, comments_disabled, focus_duration_minutes, updated_at)
  on public.posts to authenticated;

revoke update (distribution_scope, global_published_at, global_published_by)
  on public.posts from authenticated, anon;

-- ---------------------------------------------------------------------------
-- 3. Publishing and revoking, in one transaction each
-- ---------------------------------------------------------------------------

create or replace function public.publish_post_to_global(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_tribe_id uuid;
  v_visibility text;
  v_scope text;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select p.tribe_id, t.visibility, p.distribution_scope
    into v_tribe_id, v_visibility, v_scope
  from public.posts p
  join public.tribes t on t.id = p.tribe_id
  where p.id = p_post_id;

  if not found then
    if exists (select 1 from public.posts p where p.id = p_post_id) then
      raise exception 'POST_NOT_IN_COMMUNITY' using errcode = 'P0001';
    end if;
    raise exception 'POST_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Owner or admin only. A moderator does not publish, even though a moderator
  -- may moderate the same post.
  if not public.can_manage_tribe(v_tribe_id, v_caller) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  -- A private, invitation-only or password community can never put content in
  -- the global feed. Publishing is not a way around membership.
  if v_visibility <> 'public' then
    raise exception 'COMMUNITY_NOT_PUBLIC' using errcode = '42501';
  end if;

  if v_scope = 'global' then
    return;
  end if;

  perform set_config('tribly.community_publication', 'on', true);

  update public.posts p
     set distribution_scope = 'global',
         global_published_at = now(),
         global_published_by = v_caller
   where p.id = p_post_id;
end;
$$;

comment on function public.publish_post_to_global(uuid) is
  'Approves one community post for the global feed. Owner/admin of a public community only; the approval and its author are stored on the post.';

create or replace function public.remove_post_from_global(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_tribe_id uuid;
  v_scope text;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select p.tribe_id, p.distribution_scope
    into v_tribe_id, v_scope
  from public.posts p
  where p.id = p_post_id;

  if not found then
    raise exception 'POST_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_tribe_id is null then
    raise exception 'POST_NOT_IN_COMMUNITY' using errcode = 'P0001';
  end if;

  if not public.can_manage_tribe(v_tribe_id, v_caller) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if v_scope = 'community_only' then
    return;
  end if;

  perform set_config('tribly.community_publication', 'on', true);

  -- The post itself is untouched: only the distribution approval is removed.
  update public.posts p
     set distribution_scope = 'community_only',
         global_published_at = null,
         global_published_by = null
   where p.id = p_post_id;
end;
$$;

comment on function public.remove_post_from_global(uuid) is
  'Revokes a community post''s global-feed approval without deleting or changing the post. Owner/admin only.';

revoke execute on function public.publish_post_to_global(uuid) from public, anon;
revoke execute on function public.remove_post_from_global(uuid) from public, anon;
grant execute on function public.publish_post_to_global(uuid) to authenticated;
grant execute on function public.remove_post_from_global(uuid) to authenticated;

-- A community that stops being public immediately gives up every global
-- approval it had. The posts stay in the community; only distribution changes.
create or replace function public.communities_revoke_global_publication()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.visibility is distinct from old.visibility and new.visibility <> 'public' then
    perform set_config('tribly.community_publication', 'on', true);

    update public.posts p
       set distribution_scope = 'community_only',
           global_published_at = null,
           global_published_by = null
     where p.tribe_id = new.id
       and p.distribution_scope = 'global';
  end if;

  return new;
end;
$$;

comment on function public.communities_revoke_global_publication() is
  'Revokes every global-feed approval when a community becomes private, invite-only or password protected.';

drop trigger if exists communities_revoke_global_publication on public.tribes;

create trigger communities_revoke_global_publication
  after update of visibility on public.tribes
  for each row execute function public.communities_revoke_global_publication();

-- ---------------------------------------------------------------------------
-- 4. The read models
-- ---------------------------------------------------------------------------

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
  p.comments_disabled,
  p.distribution_scope,
  p.global_published_at,
  p.global_published_by,
  (
    (p.tribe_id is null and p.distribution_scope = 'global')
    or (
      p.tribe_id is not null
      and p.distribution_scope = 'global'
      and p.global_published_at is not null
      and coalesce(t.visibility, '') = 'public'
    )
  ) as show_in_global_feed,
  (
    p.tribe_id is not null
    and coalesce(t.visibility, '') = 'public'
    and public.can_manage_tribe(p.tribe_id, auth.uid())
  ) as can_manage_publication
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
  'Feed read model (0033 columns, plus 0045 distribution): post + author + counts + the viewer''s own like/bookmark state + relevance signals + pictures + stored audience + distribution_scope and the manager flag. Community pages read every row their membership allows.';

-- The global feed's own read model. Keeping the predicate in one view is what
-- stops one code path (first page, load more, profile) from forgetting it.
create or replace view public.v_global_feed
with (security_invoker = true)
as
select *
from public.v_post_feed
where show_in_global_feed;

comment on view public.v_global_feed is
  'The global feed: standalone posts plus community posts an owner/admin published from a community that is still public. Community-only content is absent by construction.';

grant select on public.v_global_feed to authenticated;
revoke all on public.v_global_feed from anon;
