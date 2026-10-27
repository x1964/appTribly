-- ===========================================================================
-- 0049 - IRL lines meet the Meetups surfaces
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- There are two real entities behind "IRL" and they are not the same thing:
--
--   * `irl_queue_entries` - a place in line. "I am free for coffee in
--     Alexandria this week." One row per member, no seat, no venue, expires
--     after twelve hours (0024).
--   * `cowork_sessions`   - a scheduled meetup with a host, a start instant, a
--     public place, a capacity and real seats (0001, 0023, 0029).
--
-- The screens already read both, but only the second one reached the Meetups
-- sections, so a member who got in line saw nothing under "Meetups" until
-- somebody else scheduled an event. This migration adds the missing read: the
-- live lines of a city, as themselves, for the Meetups surfaces. It does **not**
-- copy a line into `cowork_sessions` (that would invent a venue and a time) and
-- it does not add a second membership table.
--
-- It also closes one authorization gap found while auditing the same feature:
-- `join_cowork_session()` and `set_session_interest()` never checked whether the
-- caller may see the event's community. A signed-in member who learned the id of
-- a password community's meetup could take a seat in it and read the participant
-- list. Both functions now ask `tribe_viewable_by()` before doing anything, and
-- answer `SESSION_NOT_FOUND` so the response does not confirm that the row
-- exists.
--
-- Finally, session creation gets a database-backed abuse limit. It runs in a
-- trigger, not in the application, so it cannot be bypassed by calling the API
-- directly and it is shared by every instance of the deployment.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0048
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Live lines in one city, for the Meetups surfaces
-- ---------------------------------------------------------------------------
-- The rules are the ones 0040 already applies to the feed, restated here with a
-- city/activity filter and a real total:
--
--   * only `waiting` rows that have not expired;
--   * never the caller's own line (it has its own screen);
--   * only a profile the product may show (`public`/`unlisted`), never `private`;
--   * never a member the caller blocked, or who blocked the caller;
--   * at most 24 named lines per read, with `count(*) over ()` as the real total
--     of everything that matched, so a header never has to guess.
--
-- `security definer` because the queue table is readable only by its owner
-- (RLS in 0024) while this is a deliberate, narrow cross-member read. It returns
-- the same identity fields the feed already shows and nothing else: no exact
-- location, no contact details, no seat count, no private profile.
--
-- `p_limit` is clamped inside the function, so a caller cannot ask for the whole
-- table by passing a huge number.

create or replace function public.irl_city_lines(
  p_city text default null,
  p_activity text default null,
  p_limit integer default 6
)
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
  updated_at timestamptz,
  total_count integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with visible as (
    select
      e.user_id,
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
    where auth.uid() is not null
      and e.user_id is distinct from auth.uid()
      and e.status = 'waiting'
      and e.expires_at > now()
      and p.profile_visibility in ('public', 'unlisted')
      and not public.blocks_exist_between(auth.uid(), e.user_id)
      and (p_city is null or lower(btrim(e.city)) = lower(btrim(p_city)))
      and (p_activity is null or e.activity_category = p_activity)
  )
  select
    v.user_id,
    v.username,
    v.display_name,
    v.avatar_path,
    v.city,
    v.activity_category,
    v.days,
    v.times,
    v.areas,
    v.shared_interests,
    v.friendship_status,
    v.updated_at,
    (count(*) over ())::integer as total_count
  from visible v
  order by cardinality(v.shared_interests) desc, v.updated_at asc, v.user_id asc
  limit least(greatest(coalesce(p_limit, 6), 1), 24);
$$;

comment on function public.irl_city_lines(text, text, integer) is
  'Live, visible IRL lines for the Meetups surfaces: city/activity filter, never the caller, never a private profile, never a blocked pair. Returns identity and availability only, plus the real total. A place in line is interest, not a seat.';

revoke execute on function public.irl_city_lines(text, text, integer) from public, anon;
grant execute on function public.irl_city_lines(text, text, integer) to authenticated;

-- The existing index covers "city + activity + expiry". This partial one serves
-- the city-wide read the Meetups surfaces make, and only indexes live rows.
create index if not exists irl_queue_entries_live_city_idx
  on public.irl_queue_entries (lower(city), updated_at)
  where status = 'waiting';


-- ---------------------------------------------------------------------------
-- 2. A seat in a community's meetup follows the community's visibility
-- ---------------------------------------------------------------------------
-- 0044 restricted `select` on `cowork_sessions`, but the two writes that add a
-- row kept running as `security definer` without asking the same question. The
-- result was an IDOR: knowing a uuid was enough to join a meetup inside a
-- password-protected community, and a joined member can then read the
-- participant list (`session_participants_select_involved`).
--
-- Both functions are re-created from their final 0029 definition with one check
-- added. `SESSION_NOT_FOUND` is deliberate: a different answer for "hidden" and
-- "missing" would confirm that the row exists.

create or replace function public.join_cowork_session(p_session_id uuid)
returns table (joined_count integer, available_places integer, is_joined boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_session public.cowork_sessions;
  v_count integer;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_session
  from public.cowork_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- 0049: a meetup inside a community the caller cannot see is not joinable.
  if v_session.community_id is not null
     and not public.tribe_viewable_by(v_session.community_id, v_caller) then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.status <> 'scheduled' then
    raise exception 'SESSION_CANCELLED' using errcode = 'P0001';
  end if;

  if v_session.starts_at <= now() then
    raise exception 'SESSION_ALREADY_STARTED' using errcode = 'P0001';
  end if;

  if v_session.host_id = v_caller then
    raise exception 'HOST_CANNOT_JOIN_OWN_SESSION' using errcode = 'P0001';
  end if;

  if public.blocks_exist_between(v_caller, v_session.host_id) then
    raise exception 'BLOCKED_RELATIONSHIP' using errcode = '42501';
  end if;

  select public.session_participant_count(p_session_id) into v_count;

  if v_count >= v_session.capacity
     and not exists (
       select 1 from public.session_participants p
       where p.session_id = p_session_id and p.user_id = v_caller
     ) then
    raise exception 'SESSION_FULL' using errcode = 'P0001';
  end if;

  insert into public.session_participants (session_id, user_id)
  values (p_session_id, v_caller)
  on conflict (session_id, user_id) do nothing;

  delete from public.session_interests i
  where i.session_id = p_session_id and i.user_id = v_caller;

  select public.session_participant_count(p_session_id) into v_count;

  return query
    select v_count,
           greatest(v_session.capacity - v_count, 0),
           true;
end;
$$;

comment on function public.join_cowork_session(uuid) is
  'Takes a seat atomically: locks the meetup, enforces capacity and schedule, refuses a meetup inside a community the caller cannot see (0049), and removes the caller''s interest.';

create or replace function public.set_session_interest(
  p_session_id uuid,
  p_interested boolean
)
returns table (interested_count integer, is_interested boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_session public.cowork_sessions;
  v_count integer;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_session
  from public.cowork_sessions s
  where s.id = p_session_id
  for update;

  if not found then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- 0049: same rule as joining. An interest is still a row about a meetup the
  -- caller is not allowed to see.
  if v_session.community_id is not null
     and not public.tribe_viewable_by(v_session.community_id, v_caller) then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.status <> 'scheduled' then
    raise exception 'SESSION_CANCELLED' using errcode = 'P0001';
  end if;

  if v_session.starts_at <= now() then
    raise exception 'SESSION_ALREADY_STARTED' using errcode = 'P0001';
  end if;

  if v_session.host_id = v_caller then
    raise exception 'HOST_CANNOT_JOIN_OWN_SESSION' using errcode = 'P0001';
  end if;

  if public.blocks_exist_between(v_caller, v_session.host_id) then
    raise exception 'BLOCKED_RELATIONSHIP' using errcode = '42501';
  end if;

  if p_interested then
    if exists (
      select 1 from public.session_participants p
      where p.session_id = p_session_id and p.user_id = v_caller
    ) then
      raise exception 'ALREADY_GOING' using errcode = 'P0001';
    end if;

    insert into public.session_interests (session_id, user_id)
    values (p_session_id, v_caller)
    on conflict (session_id, user_id) do nothing;
  else
    delete from public.session_interests i
    where i.session_id = p_session_id and i.user_id = v_caller;
  end if;

  select public.session_interest_count(p_session_id) into v_count;

  return query
    select v_count,
           exists (
             select 1 from public.session_interests i
             where i.session_id = p_session_id and i.user_id = v_caller
           );
end;
$$;

comment on function public.set_session_interest(uuid, boolean) is
  'Adds or removes the caller''s interest in a future scheduled meetup. Refuses cancelled, started, hosted, already-joined and community-hidden meetups (0049), and is idempotent.';

revoke execute on function public.join_cowork_session(uuid) from public, anon;
revoke execute on function public.set_session_interest(uuid, boolean) from public, anon;
grant execute on function public.join_cowork_session(uuid) to authenticated;
grant execute on function public.set_session_interest(uuid, boolean) to authenticated;


-- ---------------------------------------------------------------------------
-- 3. Hosting cannot be used as a bulk-write endpoint
-- ---------------------------------------------------------------------------
-- Scheduling is a write to a shared directory: a script could otherwise fill
-- `cowork_sessions` with thousands of meetups. An in-memory limiter in the
-- Server Action would be per-instance and would not stop a direct API call, so
-- the limit lives in the table's own insert trigger.
--
-- Two windows, both generous for a person and useless for a script:
--   * 3 new meetups in 10 minutes  (stops accidental double submits and bursts)
--   * 12 new meetups in 24 hours   (stops slow bulk creation)
--
-- `created_at` is set by the trigger's own `now()`, so a caller cannot backdate
-- rows to escape the count. The count is per host, so one member cannot exhaust
-- anybody else's allowance.

create or replace function public.enforce_meetup_host_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
  v_daily integer;
begin
  -- The insert must not be able to date itself into the past to escape the
  -- count. `created_at` is a normal column a direct API call could supply, so
  -- the trigger stamps it here and the two windows below cannot be undercut.
  new.created_at := now();

  select count(*) into v_recent
  from public.cowork_sessions s
  where s.host_id = new.host_id
    and s.created_at > now() - interval '10 minutes';

  if v_recent >= 3 then
    raise exception 'HOSTING_TOO_FAST' using errcode = 'P0001';
  end if;

  select count(*) into v_daily
  from public.cowork_sessions s
  where s.host_id = new.host_id
    and s.created_at > now() - interval '24 hours';

  if v_daily >= 12 then
    raise exception 'HOSTING_TOO_MANY' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.enforce_meetup_host_rate() is
  'Refuses a burst of meetup creation (3 per 10 minutes, 12 per 24 hours per host). Runs in the insert trigger so it applies to every caller, including direct API calls.';

drop trigger if exists cowork_sessions_host_rate on public.cowork_sessions;

create trigger cowork_sessions_host_rate
  before insert on public.cowork_sessions
  for each row execute function public.enforce_meetup_host_rate();

revoke execute on function public.enforce_meetup_host_rate() from public, anon;
