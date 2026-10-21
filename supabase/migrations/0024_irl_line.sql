-- ===========================================================================
-- 0024 - IRL: a place in line that matches on city, area and time
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The in-person meetup list answers "what is already scheduled?". It cannot
-- answer the question the IRL screens ask: "who is free where I am, this week,
-- to do the same thing?" A member could filter a list, but a list of zero
-- meetups is not a plan.
--
-- This adds one small table and three read functions:
--
--   * `irl_queue_entries` - one live place in line per member. It stores the
--     city, the activity, the days and times they are free, and the areas they
--     will travel to. Nothing else: no exact location, no phone number, no
--     address.
--   * `irl_activity_waiting_counts(city)` - how many *other* members are waiting
--     for each activity in that city. Anonymous counts only.
--   * `irl_day_waiting_counts(city, activity)` - the same count split by
--     weekday/weekend, for the "When works?" screen.
--   * `irl_line_matches()` - the members who match the caller's live line:
--     same city, same activity, at least one shared area, at least one shared
--     day, and overlapping time-of-day unless either side left time open.
--
-- The matching is deliberately conservative. Two members in the same city but
-- different areas are not a match, because "you could meet" has to be true on
-- the ground, not only on a map. An area is a neighbourhood, never an address.
--
-- Privacy
-- -------
--   * RLS on `irl_queue_entries` lets a member read and write only their own
--     row. Nobody can list the queue directly.
--   * Counts are aggregate and exclude the caller. They identify nobody.
--   * `irl_line_matches()` is the only read that crosses rows. It is a
--     `security definer` function because it has to read other members' queue
--     rows, and it is narrow on purpose:
--       - it requires the caller to be waiting themselves;
--       - it returns name, username, avatar path and the shared choices only;
--       - it omits members whose profile is private;
--       - it omits either side of a block;
--       - it caps the result at 24.
--     It never returns a member's city, area, day or time beyond the overlap
--     the caller already has.
--   * A row expires after twelve hours. Leaving deletes it. There is no
--     historical record of where a member was willing to meet.
--
-- What this migration deliberately does not do
-- ---------------------------------------------
--   * It does not seed a queue, a city or a meetup.
--   * It does not create a group, a chat or a notification. The line screen
--     shows the real matched members and links to their profiles; turning a
--     match into a plan stays a human act for now.
--   * It does not touch `cowork_sessions`, its policies or its functions. A
--     scheduled meetup remains a separate, deliberate object.
--
-- Apply after 0023:
--
--   supabase db push            # or the SQL editor, in order
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The queue
-- ---------------------------------------------------------------------------

create table public.irl_queue_entries (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  city text not null,
  activity_category text not null,
  days text[] not null,
  times text[] not null default '{}'::text[],
  areas text[] not null,
  status text not null default 'waiting',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null,

  constraint irl_queue_entries_city_length
    check (char_length(btrim(city)) between 2 and 80),
  constraint irl_queue_entries_activity_valid
    check (activity_category in (
      'coworking',
      'coffee',
      'study',
      'outdoors',
      'games',
      'creative',
      'community',
      'food',
      'wellness'
    )),
  constraint irl_queue_entries_days_valid
    check (
      cardinality(days) between 1 and 2
      and days <@ array['weekday', 'weekend']::text[]
    ),
  constraint irl_queue_entries_times_valid
    check (
      cardinality(times) <= 3
      and times <@ array['morning', 'afternoon', 'evening']::text[]
    ),
  constraint irl_queue_entries_areas_valid
    check (
      cardinality(areas) between 1 and 8
      and not ('' = any(areas))
    ),
  constraint irl_queue_entries_status_valid
    check (status in ('waiting', 'left')),
  constraint irl_queue_entries_expiry_valid
    check (expires_at > created_at)
);

comment on table public.irl_queue_entries is
  'One live place in an IRL line per member: the city, activity, free days/times and areas they will travel to. Expires after twelve hours; leaving deletes the row.';
comment on column public.irl_queue_entries.areas is
  'Area values from the product city list (never a street address). Matching requires at least one shared area.';
comment on column public.irl_queue_entries.expires_at is
  'When this place stops counting. Refreshed when the member joins or changes the plan; an expired row is ignored by every read.';

create index irl_queue_entries_waiting_idx
  on public.irl_queue_entries (lower(city), activity_category, expires_at)
  where status = 'waiting';

create index irl_queue_entries_days_idx
  on public.irl_queue_entries using gin (days)
  where status = 'waiting';

create index irl_queue_entries_times_idx
  on public.irl_queue_entries using gin (times)
  where status = 'waiting';

create index irl_queue_entries_areas_idx
  on public.irl_queue_entries using gin (areas)
  where status = 'waiting';

-- `updated_at` is the database's own clock, so "waiting since" is not something
-- the client can claim.
create or replace function public.touch_irl_queue_entry()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger irl_queue_entries_touch
  before insert or update on public.irl_queue_entries
  for each row execute function public.touch_irl_queue_entry();

alter table public.irl_queue_entries enable row level security;

create policy irl_queue_entries_select_own on public.irl_queue_entries
  for select to authenticated
  using (user_id = auth.uid());

create policy irl_queue_entries_insert_own on public.irl_queue_entries
  for insert to authenticated
  with check (user_id = auth.uid());

create policy irl_queue_entries_update_own on public.irl_queue_entries
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy irl_queue_entries_delete_own on public.irl_queue_entries
  for delete to authenticated
  using (user_id = auth.uid());


-- ---------------------------------------------------------------------------
-- 2. Anonymous counts
-- ---------------------------------------------------------------------------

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
  where e.status = 'waiting'
    and e.expires_at > now()
    and lower(btrim(e.city)) = lower(btrim(p_city))
    and e.user_id is distinct from auth.uid()
  group by e.activity_category;
$$;

comment on function public.irl_activity_waiting_counts(text) is
  'How many other members are waiting for each activity in one city. Aggregate only, and never counts the caller.';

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
  cross join lateral unnest(e.days) as d(day)
  where e.status = 'waiting'
    and e.expires_at > now()
    and lower(btrim(e.city)) = lower(btrim(p_city))
    and e.activity_category = p_activity
    and e.user_id is distinct from auth.uid()
  group by d.day;
$$;

comment on function public.irl_day_waiting_counts(text, text) is
  'How many other members waiting for one activity in one city are free on each day. Aggregate only, and never counts the caller.';


-- ---------------------------------------------------------------------------
-- 3. The match read
-- ---------------------------------------------------------------------------

create or replace function public.irl_line_matches()
returns table (
  member_id uuid,
  username text,
  display_name text,
  avatar_path text,
  shared_areas text[],
  shared_days text[],
  shared_times text[],
  waiting_since timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select e.*
    from public.irl_queue_entries e
    where e.user_id = auth.uid()
      and e.status = 'waiting'
      and e.expires_at > now()
  )
  select
    e.user_id as member_id,
    p.username,
    p.display_name,
    p.avatar_path,
    array(select a from unnest(e.areas) a where a = any(me.areas)) as shared_areas,
    array(select d from unnest(e.days) d where d = any(me.days)) as shared_days,
    case
      when cardinality(me.times) = 0 or cardinality(e.times) = 0 then '{}'::text[]
      else array(select t from unnest(e.times) t where t = any(me.times))
    end as shared_times,
    e.updated_at as waiting_since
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
    and p.profile_visibility in ('public', 'unlisted')
    and not public.blocks_exist_between(auth.uid(), e.user_id)
  order by e.updated_at asc
  limit 24;
$$;

comment on function public.irl_line_matches() is
  'Members who match the caller''s live IRL line: same city and activity, a shared area and day, and overlapping time unless either side is open. Returns identity and the overlap only; the caller must be waiting themselves.';


-- ---------------------------------------------------------------------------
-- 4. Privileges
-- ---------------------------------------------------------------------------

-- The table is reachable through the member's own RLS policies; `anon` never
-- reads or writes it. The three functions are the only cross-member reads and
-- are callable by signed-in members only.
grant select, insert, update, delete on public.irl_queue_entries to authenticated;
revoke all on public.irl_queue_entries from anon;

revoke execute on function public.irl_activity_waiting_counts(text) from public, anon;
grant execute on function public.irl_activity_waiting_counts(text) to authenticated;

revoke execute on function public.irl_day_waiting_counts(text, text) from public, anon;
grant execute on function public.irl_day_waiting_counts(text, text) to authenticated;

revoke execute on function public.irl_line_matches() from public, anon;
grant execute on function public.irl_line_matches() to authenticated;

revoke execute on function public.touch_irl_queue_entry() from public, anon;
