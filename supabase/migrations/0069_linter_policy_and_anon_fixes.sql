-- ===========================================================================
-- 0069 — Linter fixes: hoist auth.uid() in hot policies, close anon RPC surface
-- ===========================================================================
-- Two changes from the Supabase database linter review:
--
--   1. Performance (lint 0003-ish): `auth.uid()` inside a policy is re-evaluated
--      per row. Wrapping it as `(select auth.uid())` lets Postgres compute it
--      once per query. The policies below are the ones the advisor flagged;
--      their access rules are unchanged — only the evaluation cost differs.
--      `posts_select_visible` is recreated verbatim from 0065 with the hoist;
--      `check_in_friend_favorites_select_own` likewise from 0064.
--
--   2. Security (lint 0028/0029): the policy-helper functions created in 0001
--      are `security definer` and were granted to `anon`, which makes them
--      callable through PostgREST by anyone — e.g. `blocks_exist_between(a,b)`
--      would reveal whether two members blocked each other, and
--      `tribe_pending_request_count` leaks moderation data of private tribes.
--      The app never calls them over RPC (they exist for RLS policies and
--      views), and no policy grants `anon` table access, so `anon` does not
--      need EXECUTE at all. `authenticated` keeps its grants: policy
--      expressions evaluate the caller's EXECUTE privilege.
--
-- Intentionally anon-reachable and untouched: username_available,
-- platform_member_count, register_for_community_event,
-- record_community_event_view, community_event_seats_left — the public
-- registration/discovery surface.

-- ---------------------------------------------------------------------------
-- 1. auth.uid() evaluated once per query
-- ---------------------------------------------------------------------------

drop policy if exists posts_select_visible on public.posts;

create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    author_id = (select auth.uid())
    or (
      public.profile_is_readable(author_id)
      and (
        (
          audience = 'everyone'
          and (
            tribe_id is null
            or public.tribe_viewable_by(tribe_id, (select auth.uid()))
          )
        )
        or (
          audience = 'friends'
          and public.friendship_status((select auth.uid()), author_id) = 'friends'
        )
      )
    )
  );

drop policy if exists check_in_friend_favorites_select_own on public.check_in_friend_favorites;

create policy check_in_friend_favorites_select_own on public.check_in_friend_favorites
  for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 2. Policy helpers are for signed-in members only
-- ---------------------------------------------------------------------------

revoke execute on function public.blocks_exist_between(uuid, uuid) from anon;
revoke execute on function public.profile_is_readable(uuid) from anon;
revoke execute on function public.tribe_is_public(uuid) from anon;
revoke execute on function public.is_active_tribe_member(uuid, uuid) from anon;
revoke execute on function public.tribe_role_of(uuid, uuid) from anon;
revoke execute on function public.can_moderate_tribe(uuid, uuid) from anon;
revoke execute on function public.is_session_host(uuid, uuid) from anon;
revoke execute on function public.is_session_participant(uuid, uuid) from anon;
revoke execute on function public.session_participant_count(uuid) from anon;
revoke execute on function public.tribe_active_member_count(uuid) from anon;
revoke execute on function public.tribe_pending_request_count(uuid) from anon;
