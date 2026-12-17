-- ===========================================================================
-- 0080 - Meetup requests: the cold-start "someone should organize this" signal
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A member who opens Meetups in a city with nothing scheduled used to get an
-- empty screen. `meetup_requests` turns that dead end into a demand signal: the
-- member says which city, activity and rough availability they want, and once
-- five distinct members ask for the same thing the database tells all of them
-- (once each) that the request has traction.
--
-- Rules this table keeps:
--
--   * One open request per member per city+activity. Asking again updates the
--     same row's days/times instead of stacking duplicates — enforced by a
--     partial unique index, so it holds under concurrent calls too.
--   * Writes go through `create_meetup_request()` only, so the threshold count
--     and the notifications happen in the same transaction as the request.
--   * A member reads and cancels only their own rows. Nobody else's demand is
--     exposed as a list; the threshold notification is the only outward signal,
--     and it is an aggregate ("five people asked"), never "who".
--   * `threshold_notified_at` makes the five-person crossing a one-time event
--     per request row, claimed atomically, so two simultaneous requests cannot
--     double-notify.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0078
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The request
-- ---------------------------------------------------------------------------

create table public.meetup_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  city text not null,
  activity_category text not null,
  days text[] not null default '{}',
  times text[] not null default '{}',
  status text not null default 'open',
  threshold_notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint meetup_requests_city_length
    check (char_length(btrim(city)) between 2 and 80),
  constraint meetup_requests_activity_valid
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
  constraint meetup_requests_days_valid
    check (
      cardinality(days) <= 2
      and days <@ array['weekday', 'weekend']::text[]
    ),
  constraint meetup_requests_times_valid
    check (
      cardinality(times) <= 3
      and times <@ array['morning', 'afternoon', 'evening']::text[]
    ),
  constraint meetup_requests_status_valid
    check (status in ('open', 'cancelled'))
);

comment on table public.meetup_requests is
  'A member''s ask for a meetup that does not exist yet: city, activity, rough availability. One open row per member per city+activity; writes go through create_meetup_request() only.';
comment on column public.meetup_requests.threshold_notified_at is
  'When this request was included in a "five people asked" notification. Claimed atomically inside create_meetup_request() so the crossing notifies each requester exactly once.';

-- One live ask per member per place+activity. `lower(btrim(city))` matches the
-- comparison create_meetup_request() uses, so "Cairo " and "cairo" are one ask.
create unique index meetup_requests_open_dedupe_idx
  on public.meetup_requests (user_id, lower(btrim(city)), activity_category)
  where status = 'open';

create index meetup_requests_matching_idx
  on public.meetup_requests (lower(btrim(city)), activity_category)
  where status = 'open';

create index meetup_requests_user_idx
  on public.meetup_requests (user_id, created_at desc);

alter table public.meetup_requests enable row level security;

create policy meetup_requests_select_own on public.meetup_requests
  for select to authenticated
  using (user_id = auth.uid());

create policy meetup_requests_delete_own on public.meetup_requests
  for delete to authenticated
  using (user_id = auth.uid());

-- No INSERT/UPDATE policy: create_meetup_request() is the only writer, because
-- the write must also count demand and fire the threshold notifications in the
-- same transaction. Cancelling is a plain delete of the caller's own row —
-- there is no state to keep once the ask is withdrawn.
revoke all on public.meetup_requests from anon;
grant select, delete on public.meetup_requests to authenticated;


-- ---------------------------------------------------------------------------
-- 2. Asking, counting and notifying in one transaction
-- ---------------------------------------------------------------------------

create or replace function public.create_meetup_request(
  p_city text,
  p_activity text,
  p_days text[] default '{}',
  p_times text[] default '{}'
)
returns table (
  request_id uuid,
  interested_count integer,
  threshold_reached boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_city text := btrim(p_city);
  v_request_id uuid;
  v_count integer;
  v_threshold integer := 5;
  v_notified uuid;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if v_city is null or char_length(v_city) < 2 or char_length(v_city) > 80 then
    raise exception 'INVALID_MEETUP_REQUEST' using errcode = '22023';
  end if;

  if p_activity is null or p_activity not in (
    'coworking', 'coffee', 'study', 'outdoors',
    'games', 'creative', 'community', 'food', 'wellness'
  ) then
    raise exception 'INVALID_MEETUP_REQUEST' using errcode = '22023';
  end if;

  if coalesce(cardinality(p_days), 0) > 2
     or not coalesce(p_days, '{}'::text[]) <@ array['weekday', 'weekend']::text[] then
    raise exception 'INVALID_MEETUP_REQUEST' using errcode = '22023';
  end if;

  if coalesce(cardinality(p_times), 0) > 3
     or not coalesce(p_times, '{}'::text[]) <@ array['morning', 'afternoon', 'evening']::text[] then
    raise exception 'INVALID_MEETUP_REQUEST' using errcode = '22023';
  end if;

  -- One open ask per member per city+activity: refresh it in place. The unique
  -- index makes this race-safe; on conflict we take the existing row's id.
  insert into public.meetup_requests (user_id, city, activity_category, days, times)
  values (v_caller, v_city, p_activity, coalesce(p_days, '{}'::text[]), coalesce(p_times, '{}'::text[]))
  on conflict (user_id, lower(btrim(city)), activity_category) where status = 'open'
  do update set
    days = excluded.days,
    times = excluded.times,
    updated_at = now()
  returning id into v_request_id;

  -- Distinct members asking for the same city+activity, open rows only.
  select count(distinct r.user_id) into v_count
  from public.meetup_requests r
  where r.status = 'open'
    and lower(btrim(r.city)) = lower(btrim(v_city))
    and r.activity_category = p_activity;

  -- The crossing is claimed atomically: the UPDATE ... WHERE ... IS NULL takes
  -- row locks, so a concurrent request that also sees five finds the rows
  -- already stamped and returns nobody. Each requester is told once.
  if v_count >= v_threshold then
    for v_notified in
      update public.meetup_requests r
      set threshold_notified_at = now()
      where r.status = 'open'
        and r.threshold_notified_at is null
        and lower(btrim(r.city)) = lower(btrim(v_city))
        and r.activity_category = p_activity
      returning r.user_id, r.id
    loop
      perform public.create_notification(
        v_notified.user_id,
        v_caller,
        'meetup_request_threshold',
        'meetup_request',
        v_notified.id
      );
    end loop;
  end if;

  return query
    select v_request_id, v_count, v_count >= v_threshold;
end;
$$;

comment on function public.create_meetup_request(text, text, text[], text[]) is
  'Records or refreshes the caller''s ask for a meetup in a city+activity, counts distinct requesters, and — the first time the count reaches five — notifies each requester exactly once. The count and the notifications commit with the request.';

revoke execute on function public.create_meetup_request(text, text, text[], text[]) from public, anon;
grant execute on function public.create_meetup_request(text, text, text[], text[]) to authenticated;
