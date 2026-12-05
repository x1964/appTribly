-- 0077 — Security hardening pass
--
-- Two closures from the audit:
--
--   1. `register_for_community_event` is callable by `anon` by design (the RSVP
--      form is the credential), but it had no database-level throttle: the app
--      action's `allowAttempt` is per instance and a direct PostgREST call
--      bypasses it entirely. A script could fill an event's capacity with
--      generated Egyptian-format numbers — real attendees then see EVENT_FULL
--      and the admin console fills with fake PII. Two guards now live inside
--      the function, where no client can skip them:
--
--        * a rolling-hour cap per event (never more than 60 registrations an
--          hour, and never more than the event's own capacity), and
--        * a 24-hour cooldown per phone number across all events, so one
--          number cannot farm seats in several events at once.
--
--   2. `post_is_liked_by`, `post_is_bookmarked_by` and `post_is_archived_by`
--      accepted any `p_member` argument, so any signed-in member could probe
--      whether *another* member liked, bookmarked or archived a post — a
--      small privacy oracle the 0048 hardening already closed for
--      `is_following` and `friendship_status`. Every view call site passes
--      `auth.uid()`, so requiring `p_member = auth.uid()` changes nothing for
--      the product and closes the probe.

-- ---------------------------------------------------------------------------
-- 1. RSVP throttle inside the registration function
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
  v_recent integer;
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

  -- Flood guard 1 — one phone, one registration window. The (event_id, phone)
  -- unique index only stops repeats inside the same event; this stops the
  -- same number claiming seats across several events inside a day.
  if exists (
    select 1
      from public.event_registrations r
     where r.phone = v_phone
       and r.registered_at > now() - interval '24 hours'
  ) then
    raise exception 'PHONE_RECENTLY_USED' using errcode = 'P0001';
  end if;

  -- Flood guard 2 — a rolling-hour ceiling per event. Sixty an hour is far
  -- above any real community RSVP pace but turns a scripted fill of a
  -- 500-seat event from minutes into hours, where the app-level limiter and
  -- an operator can still see it coming.
  select count(*) into v_recent
    from public.event_registrations r
   where r.event_id = v_event.id
     and r.registered_at > now() - interval '1 hour';

  if v_recent >= least(v_event.capacity, 60) then
    raise exception 'EVENT_BUSY' using errcode = 'P0001';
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
  'Registers a guest for a published community event. Enforces the event lock, capacity, phone uniqueness, the interest catalogue and the 0077 flood guards inside the database; callable by anon because the RSVP itself is the credential.';

revoke execute on function public.register_for_community_event(text, text, text, text[]) from public;
grant execute on function public.register_for_community_event(text, text, text, text[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The per-member flag helpers may only answer for the caller
-- ---------------------------------------------------------------------------

create or replace function public.post_is_liked_by(p_post_id uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and p_member = auth.uid()
     and exists (
       select 1 from public.post_likes l
       where l.post_id = p_post_id and l.user_id = p_member
     );
$$;

comment on function public.post_is_liked_by(uuid, uuid) is
  'True when the caller liked the post. The member argument must be the caller (0077); the feed views are the only callers.';

create or replace function public.post_is_bookmarked_by(p_post_id uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and p_member = auth.uid()
     and exists (
       select 1 from public.post_bookmarks b
       where b.post_id = p_post_id and b.user_id = p_member
     );
$$;

comment on function public.post_is_bookmarked_by(uuid, uuid) is
  'True when the caller bookmarked the post. The member argument must be the caller (0077); the feed views are the only callers.';

create or replace function public.post_is_archived_by(p_post_id uuid, p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_member is not null
     and p_member = auth.uid()
     and exists (
       select 1 from public.post_archives a
       where a.post_id = p_post_id and a.user_id = p_member
     );
$$;

comment on function public.post_is_archived_by(uuid, uuid) is
  'True when the caller archived the post. The member argument must be the caller (0077); the feed views are the only callers.';
