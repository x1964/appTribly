-- ===========================================================================
-- 0051 - "People waiting" counts only the people you can actually discover
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The home page is about to draw a per-activity "N people waiting" card for the
-- viewer's city. The number has to mean the same thing as the people the viewer
-- can then open and see: the same rows `irl_city_lines()` (0049) and
-- `irl_feed_lines()` (0040) return.
--
-- It did not. `irl_activity_waiting_counts()` and `irl_day_waiting_counts()`
-- (0024) counted every live queue row in the city, including:
--
--   * members whose profile is `private` — a count that includes people the
--     product deliberately never shows or names;
--   * members the viewer blocked, or who blocked the viewer — a count that
--     leaks the existence of somebody the product promises to hide;
--   * rows whose profile row is missing, which no other discovery read returns.
--
-- On the hub that was a small over-count under a picture. As a headline number
-- opening a list of named people it would be a privacy claim the database does
-- not support: "12 people waiting" followed by six visible people is both wrong
-- and a hint that six hidden ones exist.
--
-- What this migration does
-- ------------------------
--   1. Adds `irl_discoverable_waiting_counts(city)`: one aggregate per activity,
--      over exactly the rows a signed-in caller may discover. This is the read
--      the home page uses.
--   2. Re-creates the two 0024 count functions with the same filters, so the
--      hub, the activity screen and the day chips cannot disagree with it.
--
-- No table, column, policy or grant on member data changes. The functions still
-- return an aggregate and no rows; they are `security definer` with
-- `search_path = ''` because `irl_queue_entries` is readable only by its owner
-- under RLS (0024) and a count across members would otherwise always be zero.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0050
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The discoverable count (new read, used by the home page)
-- ---------------------------------------------------------------------------
-- The eligibility list is copied deliberately from `irl_city_lines()` (0049),
-- not from `profiles` RLS: visibility is `public` or `unlisted`, never `private`;
-- the pair must not be blocked in either direction; the row must still be
-- `waiting` and unexpired; and the caller is never counted (their own line is a
-- separate "You're in line" state, not a person to discover).
--
-- `auth.uid() is not null` is defence in depth. EXECUTE is granted only to
-- `authenticated`, but a count that would silently run for nobody should answer
-- nothing rather than "everyone".

create or replace function public.irl_discoverable_waiting_counts(p_city text)
returns table (activity_category text, waiting_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.activity_category,
    count(*)::integer as waiting_count
  from public.irl_queue_entries e
  join public.profiles p on p.id = e.user_id
  where auth.uid() is not null
    and e.status = 'waiting'
    and e.expires_at > now()
    and e.user_id is distinct from auth.uid()
    and lower(btrim(e.city)) = lower(btrim(p_city))
    and p.profile_visibility in ('public', 'unlisted')
    and not public.blocks_exist_between(auth.uid(), e.user_id)
  group by e.activity_category;
$$;

comment on function public.irl_discoverable_waiting_counts(text) is
  'How many other members the caller can discover in each activity queue in one city. Applies the same visibility, block, expiry and caller filters as irl_city_lines(); aggregate only, and never counts a private profile or the caller.';

revoke execute on function public.irl_discoverable_waiting_counts(text) from public, anon;
grant execute on function public.irl_discoverable_waiting_counts(text) to authenticated;


-- ---------------------------------------------------------------------------
-- 2. The two older counts now answer the same question
-- ---------------------------------------------------------------------------
-- Kept under their original names and signatures: the hub and the activity
-- screen already call them, and an aggregate that disagrees with the list it
-- opens is worse than no aggregate at all.

create or replace function public.irl_activity_waiting_counts(p_city text)
returns table (activity_category text, waiting_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.activity_category,
    count(*)::integer as waiting_count
  from public.irl_queue_entries e
  join public.profiles p on p.id = e.user_id
  where auth.uid() is not null
    and e.status = 'waiting'
    and e.expires_at > now()
    and e.user_id is distinct from auth.uid()
    and lower(btrim(e.city)) = lower(btrim(p_city))
    and p.profile_visibility in ('public', 'unlisted')
    and not public.blocks_exist_between(auth.uid(), e.user_id)
  group by e.activity_category;
$$;

comment on function public.irl_activity_waiting_counts(text) is
  'How many other members the caller can discover in each activity queue in one city. Aggregate only, never the caller, never a private or blocked profile (0051).';

create or replace function public.irl_day_waiting_counts(p_city text, p_activity text)
returns table (day text, waiting_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    d.day,
    count(*)::integer as waiting_count
  from public.irl_queue_entries e
  join public.profiles p on p.id = e.user_id
  cross join lateral unnest(e.days) as d(day)
  where auth.uid() is not null
    and e.status = 'waiting'
    and e.expires_at > now()
    and e.user_id is distinct from auth.uid()
    and lower(btrim(e.city)) = lower(btrim(p_city))
    and e.activity_category = p_activity
    and p.profile_visibility in ('public', 'unlisted')
    and not public.blocks_exist_between(auth.uid(), e.user_id)
  group by d.day;
$$;

comment on function public.irl_day_waiting_counts(text, text) is
  'How many members the caller can discover for one activity in one city are free on each day. Aggregate only; same visibility, block and expiry filters as the activity count (0051).';

revoke execute on function public.irl_activity_waiting_counts(text) from public, anon;
grant execute on function public.irl_activity_waiting_counts(text) to authenticated;

revoke execute on function public.irl_day_waiting_counts(text, text) from public, anon;
grant execute on function public.irl_day_waiting_counts(text, text) to authenticated;
