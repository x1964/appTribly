-- Focus posts
--
-- A focus post is still an ordinary post: its plain-text goal, author, topics,
-- attribution and visibility follow the existing posts rules. The nullable
-- duration simply tells the feed to derive a live countdown from created_at.
-- The database supplies created_at, so a caller cannot backdate a focus timer.

alter table public.posts
  add column focus_duration_minutes integer;

alter table public.posts
  add constraint posts_focus_duration_minutes_check
  check (focus_duration_minutes is null or focus_duration_minutes in (25, 50, 90));

comment on column public.posts.focus_duration_minutes is
  'Optional focus-session duration. A non-null value makes the post a live focus post; its end time is created_at plus this many minutes.';

-- Keep the old v_post_feed column order intact. PostgreSQL permits only an
-- appended column when replacing a view, so the focus signal belongs last.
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
  p.focus_duration_minutes
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration.';
