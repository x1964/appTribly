-- ===========================================================================
-- 0002 — Trust & safety read models
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `profiles_select_visible` (0001) hides a member's profile row from anyone who
-- has blocked them, in either direction. That is the correct default: after a
-- block, neither member can open the other's profile, appear in their discovery
-- results or join their sessions.
--
-- The same rule, however, also hides the *blocked* member from the person who
-- blocked them — which means a member could never see who they blocked, and
-- therefore could never undo a block made by mistake. The two functions below
-- close that gap without weakening `profiles_select_visible`:
--
--   * `blocked_member_summaries()` returns only the caller's own block list.
--   * `profile_display_name(uuid)` resolves a single name for a member the
--     caller has already blocked, and returns nothing otherwise.
--
-- Both are SECURITY DEFINER and derive the caller from `auth.uid()`, so they can
-- never be used to read somebody else's block list or to probe profiles that the
-- policies hide. Apply with:
--
--   supabase db push            # or the SQL editor, in order
-- ===========================================================================

-- The caller's own block list, with enough of the blocked member's profile to
-- name them and to link back to their own settings.
create or replace function public.blocked_member_summaries()
returns table (
  user_id uuid,
  username text,
  display_name text,
  blocked_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.blocked_id, p.username, p.display_name, b.created_at
  from public.user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid()
  order by b.created_at desc;
$$;

comment on function public.blocked_member_summaries() is
  'The caller''s own block list with the blocked member''s name. Definer rights are required because profiles_select_visible hides blocked profiles.';

-- Resolve one blocked member's username, but only for a member the caller has
-- in fact blocked. Used to label a block row without exposing arbitrary profiles.
create or replace function public.blocked_member_username(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.username
  from public.user_blocks b
  join public.profiles p on p.id = b.blocked_id
  where b.blocker_id = auth.uid() and b.blocked_id = p_user_id;
$$;

comment on function public.blocked_member_username(uuid) is
  'Username of a member the caller has blocked, or null. Never exposes a profile the caller has not blocked.';

revoke execute on function public.blocked_member_summaries() from public, anon;
revoke execute on function public.blocked_member_username(uuid) from public, anon;
grant execute on function public.blocked_member_summaries() to authenticated;
grant execute on function public.blocked_member_username(uuid) to authenticated;
