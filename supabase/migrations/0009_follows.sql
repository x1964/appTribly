-- ===========================================================================
-- 0009 — Following
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Until now there was no relationship between two members at all. A member
-- could read somebody's writing, and had no way of saying "I want to keep
-- reading it". The product spec recorded a "Following" feed view as a non-goal
-- for exactly one reason — there is no follow relationship in the data model,
-- so no tab pretends to have one. This migration adds the relationship, and the
-- view it was missing.
--
-- It adds one edge and nothing else. Friendship (a mutual edge that needs the
-- other member's answer) and notifications are separate changes with their own
-- migrations, because each one carries its own authorization story.
--
-- What a follow is not
-- ---------------------
-- A follow is not a permission and it is not a subscription. It grants the
-- follower nothing they could not already read: every post in the Following
-- view still comes from public.v_post_feed, which is filtered by
-- posts_select_visible — so a private profile, a tribe the viewer cannot see
-- and both directions of a block behave exactly as they did before.
--
-- public.follows consequently has no SELECT policy at all, exactly like
-- public.post_likes: it is written and removed, never read in bulk. The only
-- things anybody can learn from it are two counts and one yes/no question —
-- "how many members follow this one", "how many members does this one follow",
-- "does this viewer follow them" — and all three are answered by the definer
-- helpers below. There is deliberately no "who follows whom" list to leak.
--
-- ===========================================================================

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (follower_id, following_id),
  constraint follows_not_self check (follower_id <> following_id)
);

comment on table public.follows is
  'One-way follows: follower_id has chosen to keep reading following_id. The composite primary key makes a duplicate follow impossible, even under concurrent requests.';
comment on column public.follows.created_at is
  'When the follow was made. Nothing orders by it yet; it is recorded because a follow that cannot be dated cannot be explained later.';

-- The primary key already indexes the follower side (the feed's "posts from
-- members I follow" test and following_count both start from it). The count of
-- a member's own followers reads the other direction, so it needs its own index.
create index follows_following_idx on public.follows (following_id);

-- ===========================================================================
-- Row Level Security
-- ===========================================================================

alter table public.follows enable row level security;

-- A member may only create their own edge, and only towards a member they are
-- allowed to see at all. `profile_is_readable` already refuses a private
-- profile, a member on either side of a block and a signed-out caller, so a
-- follow can neither reach past a block nor be used to confirm that a private
-- account exists.
create policy follows_insert_own on public.follows
  for insert to authenticated
  with check (
    follower_id = auth.uid()
    and public.profile_is_readable(following_id)
  );

-- Unfollowing is removing your own edge. There is no path that lets a member
-- delete somebody else's follow, and no UPDATE policy: an edge is either there
-- or it is not, so nothing about it is ever edited in place.
create policy follows_delete_own on public.follows
  for delete to authenticated
  using (follower_id = auth.uid());

-- No SELECT policy, on purpose (see the header). The three functions below are
-- the entire read surface of this table.

-- ===========================================================================
-- Read helpers
-- ===========================================================================
--
-- Definer functions, so the table itself never has to be readable: each one
-- answers a single narrow question and returns no row.

create or replace function public.is_following(p_follower uuid, p_following uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_follower is not null
     and p_following is not null
     and exists (
       select 1 from public.follows f
       where f.follower_id = p_follower
         and f.following_id = p_following
     );
$$;

comment on function public.is_following(uuid, uuid) is
  'True when the first member follows the second. Used by v_profile_detail and v_post_feed, so no caller ever reads public.follows directly.';

create or replace function public.follower_count(p_member uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.follows f
  where f.following_id = p_member;
$$;

comment on function public.follower_count(uuid) is
  'How many members follow this one. A count only — no list of who is behind it exists anywhere in the product.';

create or replace function public.following_count(p_member uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.follows f
  where f.follower_id = p_member;
$$;

comment on function public.following_count(uuid) is
  'How many members this one follows. A count only, for the same reason as follower_count.';

-- ===========================================================================
-- Read models
-- ===========================================================================
--
-- Both views are recreated, so both keep their existing column order and append
-- the new signals at the end (PostgreSQL permits only an appended column when
-- replacing a view). Existing grants survive a CREATE OR REPLACE.

-- The profile, now with the viewer's own relationship to it. `is_following` on
-- your own profile is always false — the check constraint makes self-follows
-- impossible — so the interface never has to special-case it.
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
  p.avatar_path,
  public.is_following(auth.uid(), p.id) as is_followed_by_viewer,
  public.follower_count(p.id) as follower_count,
  public.following_count(p.id) as following_count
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
  'Profile page and editor read model. skill_ids is what the skill picker pre-selects; visibility is decided by RLS on public.profiles; the follow columns describe the viewer''s own relationship to the profile, taken from auth.uid().';

-- The feed, now able to answer "is this post's author somebody I follow?" — the
-- one signal the Following view needs. It is derived from auth.uid() inside the
-- view, so the view stays security_invoker and the viewer's id is never sent
-- from the application.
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
  public.is_following(auth.uid(), p.author_id) as is_followed_author
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author.';

-- ===========================================================================
-- Privileges (explicit: never rely on project default privileges — see 0003)
-- ===========================================================================

-- Follows are written and removed, never read in bulk.
grant insert, delete on public.follows to authenticated;
revoke all on public.follows from anon;

revoke execute on function public.is_following(uuid, uuid) from public, anon;
revoke execute on function public.follower_count(uuid) from public, anon;
revoke execute on function public.following_count(uuid) from public, anon;

grant execute on function public.is_following(uuid, uuid) to authenticated;
grant execute on function public.follower_count(uuid) to authenticated;
grant execute on function public.following_count(uuid) to authenticated;
