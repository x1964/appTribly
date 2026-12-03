-- ===========================================================================
-- 0066 — v_global_feed picks up the Check-in columns
-- ===========================================================================
-- `v_global_feed` is `select * from v_post_feed where show_in_global_feed`.
-- Postgres expands `*` once, when the view is created: when 0054 appended
-- `post_kind` and `check_in_id` to `v_post_feed`, this view kept its old
-- column list and the global feed silently dropped both fields. The card
-- then saw `post_kind = 'standard'` and no Check-in id, so a Check-in post
-- rendered as a plain post with no "Check in to see" button.
--
-- Recreating the view re-expands the star against the current `v_post_feed`,
-- appending the two columns at the end — the only change `create or replace
-- view` allows, and exactly what is needed. Grants survive a replace.

create or replace view public.v_global_feed
with (security_invoker = true)
as
select *
from public.v_post_feed
where show_in_global_feed;

comment on view public.v_global_feed is
  'The global feed: standalone posts plus community posts an owner/admin published from a community that is still public. Community-only content is absent by construction. Carries every v_post_feed column, including post_kind and check_in_id (0066).';
