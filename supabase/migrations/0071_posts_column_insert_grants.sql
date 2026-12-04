-- 0071: column-level INSERT grants on the post family.
--
-- `authenticated` held table-level INSERT on `posts`, `post_comments`,
-- `post_likes`, `post_bookmarks`, `user_blocks` and `post_images`, which
-- includes every column — not just the ones members are meant to write.
-- Two concrete abuses were verified against the live database:
--
--   1. Timestamp forgery: a member could INSERT a post with
--      `created_at = '2020-01-01'`, backdating it in feed ordering.
--   2. Managed-column injection: `post_kind`, `check_in_id`,
--      `distribution_scope`, `global_published_at` and
--      `global_published_by` were all insertable. The shape constraint and
--      the one-post-per-check-in unique index currently block the worst
--      forgery, but the privilege itself is wrong — only `create_check_in`
--      (security definer, owner context) may write those columns.
--
-- The fix mirrors 0045's UPDATE treatment: revoke the table-level INSERT
-- and re-grant INSERT on exactly the columns the application writes.
-- Defaults (`id`, `created_at`, `updated_at`, `post_kind`, `check_in_id`,
-- distribution columns) keep working because defaults do not require column
-- privileges, and every security-definer writer runs as the table owner.
--
-- `posts_update_own` already limits UPDATE to
-- (content, tribe_id, audience, comments_disabled, focus_duration_minutes,
-- updated_at) via 0045; `updated_at` is dropped here too — the
-- `set_updated_at` trigger owns it, and a member could otherwise fake or
-- erase the "edited" marker.

revoke insert on public.posts from authenticated;
grant insert (author_id, content, tribe_id, focus_duration_minutes, audience, comments_disabled)
  on public.posts to authenticated;

revoke update (updated_at) on public.posts from authenticated;

revoke insert on public.post_comments from authenticated;
grant insert (post_id, author_id, content) on public.post_comments to authenticated;

revoke insert on public.post_likes from authenticated;
grant insert (post_id, user_id) on public.post_likes to authenticated;

revoke insert on public.post_bookmarks from authenticated;
grant insert (post_id, user_id) on public.post_bookmarks to authenticated;

revoke insert on public.user_blocks from authenticated;
grant insert (blocker_id, blocked_id) on public.user_blocks to authenticated;

revoke insert on public.post_images from authenticated;
grant insert (post_id, author_id, object_path, position) on public.post_images to authenticated;
