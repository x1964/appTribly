-- 0060: re-apply the community-events function bodies.
--
-- The remote project ran an earlier draft of 0056 whose admin functions
-- reference unqualified columns (ambiguous against OUT parameters).
-- create or replace keeps the same signatures, so this only rewrites
-- the bodies; tables, policies and grants are untouched.

create or replace function public.normalize_event_phone(p_phone text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_digits text;
begin
  v_digits := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');

  -- International dialling prefix written as 00 instead of +.
  if v_digits like '00%' then
    v_digits := substring(v_digits from 3);
  end if;

  -- Local form: 01XXXXXXXXX (11 digits). Drop the trunk 0 and add 20.
  if v_digits ~ '^01[0-9]{9}$' then
    v_digits := '20' || substring(v_digits from 2);
  end if;

  -- Canonical check: 20 + a mobile prefix (10/11/12/15) + 8 digits.
  if v_digits ~ '^20(10|11|12|15)[0-9]{8}$' then
    return v_digits;
  end if;

  return null;
end;
$$;

comment on function public.normalize_event_phone(text) is
  'Normalises an Egyptian WhatsApp number to digits-only international form (201XXXXXXXXXX); returns null when it is not a mobile number.';

revoke execute on function public.normalize_event_phone(text) from public, anon;
grant execute on function public.normalize_event_phone(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The interest allowlist
-- ---------------------------------------------------------------------------
--
-- RSVP interests must come from the same selectable catalogue the product
-- ships (`INTEREST_OPTIONS` in src/lib/constants.ts — 107 values across 16
-- groups). The array below mirrors the non-legacy half of
-- `profiles_interests_valid` from 0031; legacy values stored on old profiles
-- are deliberately not offered to a new guest registration.

create or replace function public.community_event_interest_valid(p_interests text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_interests, '{}'::text[]) <@ array[
    'art', 'painting', 'sketching', 'drawing', 'graphic_design',
    'creativity', 'calligraphy', 'origami', 'photography',
    'crafts', 'knitting', 'woodworking', 'pottery', 'diy_projects',
    '3d_printing',
    'reading', 'writing', 'culture', 'comic_books', 'anime_manga',
    'philosophy', 'history',
    'music', 'singing', 'dancing', 'stand_up_comedy', 'magic_tricks',
    'juggling', 'cosplay',
    'swimming', 'running', 'gym', 'archery', 'golf', 'tennis', 'basketball',
    'soccer', 'volleyball', 'table_tennis', 'martial_arts', 'parkour',
    'hiking', 'rock_climbing', 'skiing', 'snowboarding', 'fishing', 'camping',
    'horseback_riding', 'scuba_diving', 'surfing', 'skydiving', 'paragliding',
    'sailing', 'horse_racing', 'urban_exploration',
    'cooking', 'baking', 'veganism', 'coffee_roasting',
    'yoga', 'meditation', 'mindfulness', 'personal_development', 'ambition',
    'tattoos', 'piercings', 'travel',
    'chess', 'gaming', 'board_games',
    'pets', 'bird_watching', 'aquarium_keeping', 'beekeeping', 'gardening',
    'environmentalism',
    'science', 'astronomy', 'astrology', 'space_exploration', 'psychology',
    'cognitive_science', 'mathematics', 'cryptography', 'stargazing',
    'learning', 'language_learning', 'sign_language', 'critical_thinking',
    'problem_solving', 'debating', 'conversation',
    'startups', 'entrepreneurship', 'digital_marketing', 'ecommerce',
    'youtube', 'content_creation', 'social_media', 'podcasting', 'blogging',
    'vlogging',
    'volunteering', 'community_building',
    'collecting_stamps', 'collecting_coins', 'antique_collecting'
  ]::text[];
$$;

comment on function public.community_event_interest_valid(text[]) is
  'True when every RSVP interest is a value from the selectable INTEREST_OPTIONS catalogue.';

revoke execute on function public.community_event_interest_valid(text[]) from public, anon;
grant execute on function public.community_event_interest_valid(text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Public writes: RSVP and view counter
-- ---------------------------------------------------------------------------

create or replace function public.register_for_community_event(
  p_slug text,
  p_full_name text,
  p_phone text,
  p_interests text[]
)
returns table (
  registration_id uuid,
  seats_left integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.community_events%rowtype;
  v_name text := btrim(coalesce(p_full_name, ''));
  v_phone text;
  v_interests text[] := coalesce(p_interests, '{}'::text[]);
  v_confirmed integer;
  v_reg_id uuid;
begin
  -- Lock the event row so the capacity check and the insert are one decision.
  select * into v_event
    from public.community_events
   where slug = lower(btrim(coalesce(p_slug, '')))
   for update;

  if not found or v_event.status <> 'published' then
    raise exception 'EVENT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'NAME_INVALID' using errcode = 'P0001';
  end if;

  v_phone := public.normalize_event_phone(p_phone);
  if v_phone is null then
    raise exception 'PHONE_INVALID' using errcode = 'P0001';
  end if;

  -- De-duplicate while preserving order, then enforce the catalogue and the
  -- five-interest cap. The cap is also a column check; this raises the named
  -- error instead of a bare constraint violation.
  select coalesce(array_agg(value order by first_ord), '{}'::text[])
    into v_interests
    from (
      select value, min(ordinality) as first_ord
        from unnest(v_interests) with ordinality as t(value, ordinality)
       group by value
    ) deduped;

  if cardinality(v_interests) > 5
     or not public.community_event_interest_valid(v_interests) then
    raise exception 'INTERESTS_INVALID' using errcode = 'P0001';
  end if;

  select count(*) into v_confirmed
    from public.event_registrations
   where event_id = v_event.id
     and status = 'confirmed';

  if v_confirmed >= v_event.capacity then
    raise exception 'EVENT_FULL' using errcode = 'P0001';
  end if;

  begin
    insert into public.event_registrations (event_id, full_name, phone, interests)
    values (v_event.id, v_name, v_phone, v_interests)
    returning id into v_reg_id;
  exception
    when unique_violation then
      raise exception 'ALREADY_REGISTERED' using errcode = 'P0001';
  end;

  insert into public.community_event_daily_stats (event_id, day, registrations)
  values (v_event.id, (now() at time zone v_event.timezone)::date, 1)
  on conflict (event_id, day)
  do update set registrations =
    public.community_event_daily_stats.registrations + 1;

  registration_id := v_reg_id;
  seats_left := v_event.capacity - v_confirmed - 1;
  return next;
end;
$$;

comment on function public.register_for_community_event(text, text, text, text[]) is
  'Registers a guest for a published community event. Enforces the event lock, capacity, phone uniqueness and the interest catalogue inside the database; callable by anon because the RSVP itself is the credential.';

revoke execute on function public.register_for_community_event(text, text, text, text[]) from public;
grant execute on function public.register_for_community_event(text, text, text, text[]) to anon, authenticated;

create or replace function public.record_community_event_view(p_slug text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_timezone text;
begin
  select id, timezone into v_event_id, v_timezone
    from public.community_events
   where slug = lower(btrim(coalesce(p_slug, '')))
     and status = 'published';

  if not found then
    return;
  end if;

  insert into public.community_event_daily_stats (event_id, day, views)
  values (v_event_id, (now() at time zone v_timezone)::date, 1)
  on conflict (event_id, day)
  do update set views = public.community_event_daily_stats.views + 1;
end;
$$;

comment on function public.record_community_event_view(text) is
  'Counts one page view for a published event on its local day. Stores no visitor identifier.';

revoke execute on function public.record_community_event_view(text) from public;
grant execute on function public.record_community_event_view(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Public seat count
-- ---------------------------------------------------------------------------
--
-- The landing page shows "N seats left" without ever reading a registration
-- row: this function returns one integer for a published event.

create or replace function public.community_event_seats_left(p_slug text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.community_events%rowtype;
  v_confirmed integer;
begin
  select * into v_event
    from public.community_events
   where slug = lower(btrim(coalesce(p_slug, '')))
     and status = 'published';

  if not found then
    return null;
  end if;

  select count(*) into v_confirmed
    from public.event_registrations
   where event_id = v_event.id
     and status = 'confirmed';

  return greatest(0, v_event.capacity - v_confirmed);
end;
$$;

comment on function public.community_event_seats_left(text) is
  'Confirmed seats still available for a published event. Returns a count only — never attendee data.';

revoke execute on function public.community_event_seats_left(text) from public;
grant execute on function public.community_event_seats_left(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Admin reads and writes
-- ---------------------------------------------------------------------------
--
-- Every admin function re-checks `is_platform_admin()` for the caller, exactly
-- like the 0026 console functions. No function accepts an administrator id, and
-- none returns anything to a non-admin caller.

create or replace function public.admin_community_events()
returns table (
  id uuid,
  slug text,
  title text,
  title_ar text,
  starts_at timestamptz,
  timezone text,
  location_name text,
  location_name_ar text,
  capacity integer,
  status text,
  confirmed_count bigint,
  cancelled_count bigint,
  total_views bigint,
  total_registrations bigint,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;

  return query
  select
    e.id, e.slug, e.title, e.title_ar, e.starts_at, e.timezone,
    e.location_name, e.location_name_ar, e.capacity, e.status,
    coalesce(r.confirmed, 0), coalesce(r.cancelled, 0),
    coalesce(s.views, 0), coalesce(s.registrations, 0),
    e.created_at
  from public.community_events e
  left join lateral (
    select
      count(*) filter (where status = 'confirmed') as confirmed,
      count(*) filter (where status = 'cancelled') as cancelled
    from public.event_registrations
    where event_id = e.id
  ) r on true
  left join lateral (
    select sum(views) as views, sum(registrations) as registrations
    from public.community_event_daily_stats
    where event_id = e.id
  ) s on true
  order by e.starts_at asc;
end;
$$;

create or replace function public.admin_community_event_registrations(p_event_id uuid)
returns table (
  id uuid,
  full_name text,
  phone text,
  interests text[],
  status text,
  registered_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.community_events where id = p_event_id) then
    raise exception 'EVENT_UNAVAILABLE' using errcode = 'P0001';
  end if;

  return query
  select r.id, r.full_name, r.phone, r.interests, r.status, r.registered_at
  from public.event_registrations r
  where r.event_id = p_event_id
  order by r.registered_at asc;
end;
$$;

create or replace function public.admin_community_event_stats(p_event_id uuid)
returns table (
  day date,
  views integer,
  registrations integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;

  return query
  select s.day, s.views, s.registrations
  from public.community_event_daily_stats s
  where s.event_id = p_event_id
  order by s.day asc;
end;
$$;

create or replace function public.admin_update_community_event(
  p_event_id uuid,
  p_capacity integer,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;

  if p_capacity is null or p_capacity < 1 or p_capacity > 500 then
    raise exception 'CAPACITY_INVALID' using errcode = 'P0001';
  end if;

  if p_status is null
     or p_status not in ('draft', 'published', 'cancelled', 'completed') then
    raise exception 'EVENT_STATUS_INVALID' using errcode = 'P0001';
  end if;

  update public.community_events
     set capacity = p_capacity,
         status = p_status,
         updated_at = now()
   where id = p_event_id;

  if not found then
    raise exception 'EVENT_UNAVAILABLE' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.admin_set_event_registration_status(
  p_registration_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_current_status text;
begin
  if not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = 'P0001';
  end if;

  if p_status is null or p_status not in ('confirmed', 'cancelled') then
    raise exception 'REGISTRATION_STATUS_INVALID' using errcode = 'P0001';
  end if;

  select event_id, status into v_event_id, v_current_status
    from public.event_registrations
   where id = p_registration_id;

  if not found then
    raise exception 'REGISTRATION_NOT_FOUND' using errcode = 'P0001';
  end if;

  -- Re-confirming a cancelled row adds a seat back, so the event must still
  -- have room — checked *before* the write, under the event's row lock.
  if p_status = 'confirmed' and v_current_status <> 'confirmed' then
    perform 1
      from public.community_events e
     where e.id = v_event_id
       and (select count(*) from public.event_registrations r
             where r.event_id = e.id and r.status = 'confirmed') < e.capacity
     for update of e;
    if not found then
      raise exception 'EVENT_FULL' using errcode = 'P0001';
    end if;
  end if;

  update public.event_registrations
     set status = p_status,
         updated_at = now()
   where id = p_registration_id;
end;
$$;

revoke execute on function public.admin_community_events() from public, anon;
revoke execute on function public.admin_community_event_registrations(uuid) from public, anon;
revoke execute on function public.admin_community_event_stats(uuid) from public, anon;
revoke execute on function public.admin_update_community_event(uuid, integer, text) from public, anon;
revoke execute on function public.admin_set_event_registration_status(uuid, text) from public, anon;
grant execute on function public.admin_community_events() to authenticated;
grant execute on function public.admin_community_event_registrations(uuid) to authenticated;
grant execute on function public.admin_community_event_stats(uuid) to authenticated;
grant execute on function public.admin_update_community_event(uuid, integer, text) to authenticated;
grant execute on function public.admin_set_event_registration_status(uuid, text) to authenticated;
