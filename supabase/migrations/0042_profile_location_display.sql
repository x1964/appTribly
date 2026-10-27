-- ===========================================================================
-- 0042 — Profile location on every member row
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `profiles.country` and `profiles.city` are the canonical location of a
-- member. The profile page already read both from `v_profile_detail`, but the
-- other member-facing read models carried only `city`. Discovery, connections
-- and tribe rosters therefore rendered "Alexandria" without the country that
-- makes it unambiguous, and two members in different Alexandrias looked the
-- same.
--
-- This migration appends `country` to the three read models that draw a member
-- summary. The application formats the pair with `profileLocation()` in
-- `src/lib/location.ts` as **Egypt · Alexandria**. Nothing is inferred: absent
-- values stay NULL and the interface hides the location rather than inventing
-- one.
--
-- What this migration deliberately does NOT do
-- --------------------------------------------
--   * No new table and no duplicated location columns. A profile is still the
--     only place a member's location lives.
--   * No RLS policy or grant changes. `create or replace view` preserves the
--     grants, and every view remains `security_invoker`, so the same profile
--     visibility and block rules decide which rows are readable.
--   * No write path for country or city. The existing account Server Action
--     updates the caller's own `profiles` row and RLS still scopes it.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0041
--
-- The three view replacements only append a column, which is what
-- `create or replace view` permits. The admin function's return shape cannot be
-- changed in place, so it is dropped and recreated with the same authorization
-- checks and a newly granted EXECUTE privilege.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Discovery: one member card in search results
-- ---------------------------------------------------------------------------

create or replace view public.v_profile_discovery
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.created_at,
  p.updated_at,
  public.shared_goal_count(auth.uid(), p.id) as shared_goals,
  p.avatar_path,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.shared_interest_count(auth.uid(), p.id) as shared_interests,
  public.shared_interest_list(auth.uid(), p.id) as shared_interest_values,
  p.country
from public.profiles p
where p.profile_visibility = 'public'
  and p.id <> coalesce(auth.uid(), p.id);

comment on view public.v_profile_discovery is
  'Discovery listing: public profiles only, with the shared-interest count and the names of the interests actually shared (the primary relevance signal), the shared-goal count, the viewer''s friendship state, and the member''s profile country and city (0042).';


-- ---------------------------------------------------------------------------
-- 2. Connections: the friend/request list
-- ---------------------------------------------------------------------------

create or replace view public.v_friend_list
with (security_invoker = true)
as
select
  f.id as friendship_id,
  f.status,
  f.created_at,
  f.responded_at,
  (f.requester_id = auth.uid()) as is_outgoing,
  other.id as member_id,
  other.username,
  other.display_name,
  other.city,
  other.bio,
  other.avatar_path,
  public.friendship_status(auth.uid(), other.id) as friendship_status,
  public.friend_count(other.id) as friend_count,
  other.country
from public.friendships f
join public.profiles other
  on other.id = case
    when f.requester_id = auth.uid() then f.addressee_id
    else f.requester_id
  end;

comment on view public.v_friend_list is
  'The caller''s own friendships, one row per friendship with the other member''s summary, including the profile country and city (0042): status pending is a request (is_outgoing says which way), status accepted is a friend. Never returns a friendship the caller is not part of.';


-- ---------------------------------------------------------------------------
-- 3. A tribe's member roster
-- ---------------------------------------------------------------------------

create or replace view public.v_tribe_member_list
with (security_invoker = true)
as
select
  m.tribe_id,
  m.user_id,
  m.role,
  m.status,
  m.joined_at,
  p.username,
  p.display_name,
  p.city,
  p.avatar_path,
  p.country
from public.tribe_memberships m
join public.profiles p on p.id = m.user_id;

comment on view public.v_tribe_member_list is
  'Tribe member list for the tribe page (profile country and city included since 0042); pending requests are only visible to moderators.';


-- ---------------------------------------------------------------------------
-- 4. The admin member directory
-- ---------------------------------------------------------------------------
-- A function's OUT columns are part of its identity, so `create or replace`
-- cannot add one. The function is dropped and recreated with the exact same
-- checks: the caller must be an authenticated platform administrator, and the
-- search term is capped. Its EXECUTE grant is restored below.

drop function if exists public.admin_directory(text);

create function public.admin_directory(p_query text)
returns table (
  profile_id uuid,
  username text,
  display_name text,
  is_verified boolean,
  is_admin boolean,
  city text,
  country text,
  joined_at timestamptz,
  post_count bigint,
  warning_count bigint,
  open_report_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := lower(btrim(coalesce(p_query, '')));
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if char_length(v_query) > 80 then
    raise exception 'PROFILE_SEARCH_INVALID' using errcode = '22023';
  end if;

  return query
  select
    p.id,
    p.username,
    p.display_name,
    p.verified_at is not null,
    exists (select 1 from public.platform_admins a where a.user_id = p.id),
    p.city,
    p.country,
    p.created_at,
    (select count(*) from public.posts po where po.author_id = p.id),
    (select count(*) from public.member_warnings w where w.recipient_id = p.id),
    (select count(*) from public.user_reports ur
       where ur.subject_type = 'profile' and ur.subject_id = p.id and ur.status = 'open')
  from public.profiles p
  where p.id <> auth.uid()
    and (
      v_query = ''
      or strpos(lower(p.username), v_query) > 0
      or strpos(lower(p.display_name), v_query) > 0
    )
  order by
    (v_query <> '' and lower(p.username) = v_query) desc,
    (p.verified_at is not null) desc,
    p.created_at desc
  limit case when v_query = '' then 8 else 30 end;
end;
$$;

revoke all on function public.admin_directory(text) from public, anon;
grant execute on function public.admin_directory(text) to authenticated;
