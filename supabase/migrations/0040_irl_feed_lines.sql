-- ===========================================================================
-- 0040 - IRL lines in the feed
-- ===========================================================================
-- Exposes only live lines that overlap the caller's live line and share at least
-- one profile interest. Identity, overlap and friendship state are derived here;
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
  with me as (
    select e.*, p.interests as my_interests
    from public.irl_queue_entries e
    join public.profiles p on p.id = e.user_id
    where e.user_id = auth.uid()
      and e.status = 'waiting'
      and e.expires_at > now()
  )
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
    array(
      select interest
      from unnest(me.my_interests) interest
      where interest = any(p.interests)
      order by interest
    ) as shared_interests,
    public.friendship_status(auth.uid(), e.user_id) as friendship_status,
    e.updated_at
  from public.irl_queue_entries e
  cross join me
  join public.profiles p on p.id = e.user_id
  where e.user_id <> me.user_id
    and e.status = 'waiting'
    and e.expires_at > now()
    and lower(btrim(e.city)) = lower(btrim(me.city))
    and e.activity_category = me.activity_category
    and e.days && me.days
    and e.areas && me.areas
    and (
      cardinality(me.times) = 0
      or cardinality(e.times) = 0
      or e.times && me.times
    )
    and cardinality(me.my_interests) > 0
    and p.interests && me.my_interests
    and p.profile_visibility in ('public', 'unlisted')
    and not public.blocks_exist_between(auth.uid(), e.user_id)
  order by e.updated_at asc
  limit 12;
$$;

comment on function public.irl_feed_lines() is
  'Live IRL lines matching the caller by city, activity, area, day, optional time and at least one shared profile interest. Identity is visible only for readable, unblocked profiles.';

revoke execute on function public.irl_feed_lines() from public, anon;
grant execute on function public.irl_feed_lines() to authenticated;
