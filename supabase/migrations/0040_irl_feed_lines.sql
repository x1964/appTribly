-- ===========================================================================
-- 0040 - IRL lines in the feed
-- ===========================================================================
-- Exposes live public lines to every signed-in member. Shared interests are
-- returned as an explanation and are the condition for the UI's join CTA;
-- the browser never decides who is eligible to discover or connect with.

create or replace function public.irl_feed_lines()
returns table (
  member_id uuid,
  username text,
  display_name text,
  avatar_path text,
  city text,
  activity_category text,
  days text[],
  times text[],
  areas text[],
  shared_interests text[],
  friendship_status text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.user_id as member_id,
    p.username,
    p.display_name,
    p.avatar_path,
    e.city,
    e.activity_category,
    e.days,
    e.times,
    e.areas,
    coalesce(array(
      select interest
      from unnest(coalesce(viewer.interests, '{}'::text[])) interest
      where interest = any(p.interests)
      order by interest
    ), '{}'::text[]) as shared_interests,
    public.friendship_status(auth.uid(), e.user_id) as friendship_status,
    e.updated_at
  from public.irl_queue_entries e
  join public.profiles p on p.id = e.user_id
  left join public.profiles viewer on viewer.id = auth.uid()
  where e.user_id is distinct from auth.uid()
    and e.status = 'waiting'
    and e.expires_at > now()
    and p.profile_visibility in ('public', 'unlisted')
    and not public.blocks_exist_between(auth.uid(), e.user_id)
  order by cardinality(coalesce(array(
    select interest
    from unnest(coalesce(viewer.interests, '{}'::text[])) interest
    where interest = any(p.interests)
  ), '{}'::text[])) desc, e.updated_at asc
  limit 12;
$$;

comment on function public.irl_feed_lines() is
  'Live IRL lines visible to every signed-in member. Identity is visible only for readable, unblocked profiles; shared interests are returned for connection gating.';

revoke execute on function public.irl_feed_lines() from public, anon;
grant execute on function public.irl_feed_lines() to authenticated;
