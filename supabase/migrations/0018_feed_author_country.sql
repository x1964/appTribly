-- ===========================================================================
-- 0018 - Feed read model carries the author's country
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The feed is now scoped by place: the **Global** view is every post on the
-- site, while **Egypt** narrows it to members whose profile country is Egypt
-- and **Alexandria** to members whose profile city is Alexandria. `v_post_feed`
-- already carried `author_city` but not `author_country`, so the Egypt view had
-- nothing to filter on.
--
-- 0014 added `profiles.country` (ISO 3166-1 alpha-2, uppercase) and taught the
-- profile views to read it; it did not touch the feed view. This migration
-- replaces `v_post_feed` with **the same columns in the same order**, plus
-- `author_country` appended at the end. Replacing a view in that shape keeps
-- every existing consumer working and invalidates no row, so the file is safe
-- to re-run.
--
-- What it deliberately does not do
-- --------------------------------
--   * No column is dropped, renamed or reordered, and no row is rewritten.
--   * No policy, privilege or grant is touched. `security_invoker = true` stays,
--     so the view is still evaluated with the caller's RLS.
--
-- Depends on 0014 (`profiles.country`), so apply in order, after 0016/0017:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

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
  ap.country as author_country
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author and where they stand with them + how many interests the viewer shares with the author + the author''s country code for the place-scoped feed views.';
