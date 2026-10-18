-- ===========================================================================
-- 0004 — Community feed
-- ===========================================================================
-- Adds the central gathering place of Tribly: short posts by members, with
-- technology topics, optional attribution to a tribe, likes, comments and
-- private bookmarks.
--
--   posts             one row per member post
--   post_likes        one row per (post, member) — a like can never be doubled
--   post_comments     short replies, in discussion order
--   post_bookmarks    private saved posts, readable by their owner only
--
-- Design notes
-- ------------
-- * The feed read model (`v_post_feed`) is a `security_invoker` view, so the
--   policies of `posts` (and of `profiles`, `tribes`) still decide which rows a
--   member may see. Counts and "did *I* like/bookmark this" come from narrowly
--   scoped definer helpers, because `post_likes` and `post_bookmarks` are
--   deliberately not readable in bulk.
-- * Bookmarks have no SELECT policy at all: a bookmark is private to its owner
--   by construction, so there is nothing to leak.
-- * A post may be attributed to a tribe only when the author is an active
--   member (or the owner) of it, and it is readable only by members who can see
--   that tribe. Losing that membership does not delete the post — the
--   attribution survives as `tribe_id` and the policy re-evaluates on read.
-- * Deleting a post cascades to its likes, comments and bookmarks; deleting a
--   tribe only clears the attribution (`on delete set null`), so member writing
--   is never destroyed by a tribe owner.
-- * Two triggers provide a basic abuse guard (posts per hour, comments per
--   hour). They are counted across *all* of the author's rows, so the counting
--   function is `security definer`.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, after 0001–0003
--
-- Additive only: nothing in 0001–0003 is dropped or rewritten, except the
-- `user_reports.subject_type` CHECK, which gains the 'post' value so a post can
-- be reported through the existing trust & safety flow.
-- ===========================================================================

-- ===========================================================================
-- Tables
-- ===========================================================================

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  tribe_id uuid references public.tribes (id) on delete set null,
  content text not null,
  topic_tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint posts_content_length check (char_length(content) between 1 and 2000),
  constraint posts_content_not_blank check (btrim(content) <> ''),
  constraint posts_topic_tags_size check (cardinality(topic_tags) <= 4)
);

comment on table public.posts is
  'A member post: what somebody is building, learning, asking or shipping.';
comment on column public.posts.content is
  'Plain text, 1–2000 characters. Rendered as text (never as HTML) so nothing in a post can execute.';
comment on column public.posts.topic_tags is
  'Skill slugs from public.skills, validated by trigger. Drives the topic filter and the For You signal.';
comment on column public.posts.tribe_id is
  'Optional attribution to a tribe the author belongs to. Cleared if the tribe is deleted.';

create table public.post_likes (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

comment on table public.post_likes is
  'Post likes. The composite primary key makes a duplicate like impossible, even under concurrent requests.';

create table public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),

  constraint post_comments_content_length check (char_length(content) between 1 and 1000),
  constraint post_comments_content_not_blank check (btrim(content) <> '')
);

comment on table public.post_comments is
  'Replies to a post. Deliberately flat: no nesting in the MVP, so a thread stays readable.';

create table public.post_bookmarks (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

comment on table public.post_bookmarks is
  'Private saved posts. There is no SELECT policy: only the owner''s own rows are ever meaningful and they are read one at a time.';

-- ===========================================================================
-- Indexes (driven by the actual feed queries)
-- ===========================================================================

-- Latest / For You paging.
create index posts_created_at_idx on public.posts (created_at desc);
-- The rate-limit trigger counts an author's recent posts.
create index posts_author_created_at_idx on public.posts (author_id, created_at desc);
-- The Communities tab and the tribe attribution join.
create index posts_tribe_created_at_idx on public.posts (tribe_id, created_at desc)
  where tribe_id is not null;
-- Tag filtering (`cs.{rust}`) and the topic counts view.
create index posts_topic_tags_gin_idx on public.posts using gin (topic_tags);

create index post_comments_post_created_at_idx on public.post_comments (post_id, created_at);
create index post_comments_author_created_at_idx on public.post_comments (author_id, created_at desc);

-- ===========================================================================
-- Triggers enforcing product invariants
-- ===========================================================================

create trigger posts_set_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

-- Topics must exist in the skill catalogue, exactly like tribe tags.
create or replace function public.validate_post_topic_tags()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.topic_tags) as tag
    where not exists (select 1 from public.skills s where s.slug = tag)
  ) then
    raise exception 'POST_TAG_UNKNOWN' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger posts_validate_topic_tags
  before insert or update of topic_tags on public.posts
  for each row execute function public.validate_post_topic_tags();

-- Basic abuse guard. Deliberately generous: it stops a script, not a person.
-- Mirrored by POST_RATE_LIMITS in src/lib/constants.ts.
create or replace function public.enforce_post_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
  from public.posts p
  where p.author_id = new.author_id
    and p.created_at > now() - interval '1 hour';

  if v_recent >= 10 then
    raise exception 'POST_RATE_LIMITED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.enforce_post_rate_limit() is
  'Rejects more than 10 posts per hour per author. Definer rights: the count must see every post, not only the ones RLS would show.';

create trigger posts_enforce_rate_limit
  before insert on public.posts
  for each row execute function public.enforce_post_rate_limit();

create or replace function public.enforce_comment_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
  from public.post_comments c
  where c.author_id = new.author_id
    and c.created_at > now() - interval '1 hour';

  if v_recent >= 30 then
    raise exception 'COMMENT_RATE_LIMITED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.enforce_comment_rate_limit() is
  'Rejects more than 30 comments per hour per author.';

create trigger post_comments_enforce_rate_limit
  before insert on public.post_comments
  for each row execute function public.enforce_comment_rate_limit();

-- ===========================================================================
-- Security helpers (definer: bypass RLS to answer a narrow yes/no question)
-- ===========================================================================

-- Can this member see the tribe at all? Mirrors the tribes_select_visible
-- policy of 0001 (public tribes, plus the ones you own or belong to).
create or replace function public.tribe_viewable_by(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribes t
    where t.id = tribe
      and (
        t.visibility = 'public'
        or t.owner_id = member
        or public.is_active_tribe_member(t.id, member)
      )
  );
$$;

comment on function public.tribe_viewable_by(uuid, uuid) is
  'True when the member may see the tribe. Used by the posts policies.';

-- A post may only be attributed to a tribe the author actually belongs to.
-- Public visibility is deliberately not enough: attribution should mean
-- "shared with this community", not "anyone may post into it".
create or replace function public.can_post_to_tribe(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select member is not null
     and exists (
       select 1 from public.tribes t
       where t.id = tribe
         and (
           t.owner_id = member
           or public.is_active_tribe_member(t.id, member)
         )
     );
$$;

comment on function public.can_post_to_tribe(uuid, uuid) is
  'True when the member may attribute a post to the tribe (owner or active member).';

-- Is this post visible to the caller? Reuses profile_is_readable, which already
-- covers private profiles, blocks in either direction and signed-out callers.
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
      and public.profile_is_readable(p.author_id)
      and (p.tribe_id is null or public.tribe_viewable_by(p.tribe_id, auth.uid()))
  );
$$;

comment on function public.post_is_visible(uuid) is
  'Mirrors the posts_select_visible policy. Used by the like/comment policies so engagement cannot be attached to a post the caller cannot see.';

-- Counts. Public product information for a post the caller can already see.
create or replace function public.post_like_count(p_post_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.post_likes l where l.post_id = p_post_id;
$$;

-- Counts only comments whose author is still readable, so the number always
-- matches what the comment list can actually show.
create or replace function public.post_comment_count(p_post_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.post_comments c
  where c.post_id = p_post_id
    and public.profile_is_readable(c.author_id);
$$;

create or replace function public.post_is_liked_by(p_post_id uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and exists (
       select 1 from public.post_likes l
       where l.post_id = p_post_id and l.user_id = p_member
     );
$$;

create or replace function public.post_is_bookmarked_by(p_post_id uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and exists (
       select 1 from public.post_bookmarks b
       where b.post_id = p_post_id and b.user_id = p_member
     );
$$;

-- Relevance signal for the For You tab: how many of the post's topics are also
-- skills on the caller's own profile. A plain, explainable count — no ranking
-- model, no hidden weights.
create or replace function public.viewer_skill_tag_matches(p_tags text[])
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(cardinality(array(
    select unnest(coalesce(p_tags, '{}'))
    intersect
    select s.slug
    from public.profile_skills ps
    join public.skills s on s.id = ps.skill_id
    where ps.profile_id = auth.uid()
  )), 0);
$$;

comment on function public.viewer_skill_tag_matches(text[]) is
  'How many of a post''s topics are skills on the caller''s profile. The whole of the For You ordering.';

-- ===========================================================================
-- Row Level Security
-- ===========================================================================

alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_bookmarks enable row level security;

-- posts ---------------------------------------------------------------------
-- Visible when the author is readable (which already excludes private profiles
-- and either direction of a block) and, when the post is attributed to a tribe,
-- only to members who can see that tribe.
create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    public.profile_is_readable(author_id)
    and (tribe_id is null or public.tribe_viewable_by(tribe_id, auth.uid()))
  );

create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and (tribe_id is null or public.can_post_to_tribe(tribe_id, auth.uid()))
  );

create policy posts_update_own on public.posts
  for update to authenticated
  using (author_id = auth.uid())
  with check (
    author_id = auth.uid()
    and (tribe_id is null or public.can_post_to_tribe(tribe_id, auth.uid()))
  );

create policy posts_delete_own on public.posts
  for delete to authenticated
  using (author_id = auth.uid());

-- No moderator override: nobody may edit or delete another member's post.

-- post_likes ----------------------------------------------------------------
-- There is no SELECT policy. A like is only ever read through
-- post_is_liked_by() (one row) or post_like_count() (an aggregate), so the
-- table itself is never exposed in bulk and no "who liked what" list can leak.
create policy post_likes_insert_self on public.post_likes
  for insert to authenticated
  with check (user_id = auth.uid() and public.post_is_visible(post_id));

create policy post_likes_delete_self on public.post_likes
  for delete to authenticated
  using (user_id = auth.uid());

-- post_comments -------------------------------------------------------------
create policy post_comments_select_visible on public.post_comments
  for select to authenticated
  using (public.post_is_visible(post_id));

create policy post_comments_insert_own on public.post_comments
  for insert to authenticated
  with check (author_id = auth.uid() and public.post_is_visible(post_id));

-- You may delete your own comment, and nothing else. The post author cannot
-- delete a reply somebody left on their post.
create policy post_comments_delete_own on public.post_comments
  for delete to authenticated
  using (author_id = auth.uid());

-- post_bookmarks ------------------------------------------------------------
-- Private by construction: no SELECT policy, and every write is the caller's own.
create policy post_bookmarks_insert_self on public.post_bookmarks
  for insert to authenticated
  with check (user_id = auth.uid() and public.post_is_visible(post_id));

create policy post_bookmarks_delete_self on public.post_bookmarks
  for delete to authenticated
  using (user_id = auth.uid());

-- ===========================================================================
-- Reporting: a post is a first-class reportable subject
-- ===========================================================================

alter table public.user_reports
  drop constraint user_reports_subject_type_valid;

alter table public.user_reports
  add constraint user_reports_subject_type_valid
  check (subject_type in ('profile', 'tribe', 'session', 'post'));

comment on column public.user_reports.subject_id is
  'Polymorphic reference to the reported profile, tribe, session or post. Intentionally not a foreign key.';

-- ===========================================================================
-- Privileges (explicit: never rely on project default privileges — see 0003)
-- ===========================================================================

grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, delete on public.post_comments to authenticated;

-- Likes and bookmarks: written and removed, never read in bulk.
grant insert, delete on public.post_likes to authenticated;
grant insert, delete on public.post_bookmarks to authenticated;

revoke all on public.posts from anon;
revoke all on public.post_likes from anon;
revoke all on public.post_comments from anon;
revoke all on public.post_bookmarks from anon;

-- Read helpers used inside policies and views.
revoke execute on function public.tribe_viewable_by(uuid, uuid) from public, anon;
revoke execute on function public.can_post_to_tribe(uuid, uuid) from public, anon;
revoke execute on function public.post_is_visible(uuid) from public, anon;
revoke execute on function public.post_like_count(uuid) from public, anon;
revoke execute on function public.post_comment_count(uuid) from public, anon;
revoke execute on function public.post_is_liked_by(uuid, uuid) from public, anon;
revoke execute on function public.post_is_bookmarked_by(uuid, uuid) from public, anon;
revoke execute on function public.viewer_skill_tag_matches(text[]) from public, anon;

grant execute on function public.tribe_viewable_by(uuid, uuid) to authenticated;
grant execute on function public.can_post_to_tribe(uuid, uuid) to authenticated;
grant execute on function public.post_is_visible(uuid) to authenticated;
grant execute on function public.post_like_count(uuid) to authenticated;
grant execute on function public.post_comment_count(uuid) to authenticated;
grant execute on function public.post_is_liked_by(uuid, uuid) to authenticated;
grant execute on function public.post_is_bookmarked_by(uuid, uuid) to authenticated;
grant execute on function public.viewer_skill_tag_matches(text[]) to authenticated;

-- ===========================================================================
-- Read models (security_invoker: the policies above still apply)
-- ===========================================================================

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
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe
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
  (c.author_id = auth.uid()) as is_author
from public.post_comments c
join public.profiles cp on cp.id = c.author_id;

comment on view public.v_post_comments is
  'Comment list for a post. Inner join on profiles keeps step with profile visibility and blocks.';

-- Real technology topics, counted over the posts the caller can actually see.
-- No fabricated "trending" numbers: this is a count of visible posts per topic.
create or replace view public.v_post_topic_counts
with (security_invoker = true)
as
select
  tag as slug,
  count(*)::integer as post_count
from public.posts p
cross join lateral unnest(p.topic_tags) as tag
group by tag;

comment on view public.v_post_topic_counts is
  'Post count per topic tag, over the posts visible to the caller. Backs the "topics in the feed" module.';

-- ===========================================================================
-- Privileges on the read models (after they exist — grants cannot name a
-- relation that has not been created yet)
-- ===========================================================================

grant select on public.v_post_feed to authenticated;
grant select on public.v_post_comments to authenticated;
grant select on public.v_post_topic_counts to authenticated;

revoke all on public.v_post_feed from anon;
revoke all on public.v_post_comments from anon;
revoke all on public.v_post_topic_counts from anon;
