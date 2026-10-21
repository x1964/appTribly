-- ===========================================================================
-- 0023 - IRL meetups: an activity category and a browsable area
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `/sessions?format=in_person` is the product's IRL destination. It used to be
-- the coworking list with one filter applied: every in-person meetup looked the
-- same, there was no way to say "coffee, not coworking", and the only place
-- information lived in a free-text venue line, so nobody could ask for meetups
-- in their own city.
--
-- Two additive columns fix that without inventing a second events model:
--
--   * `activity_category` - what kind of thing the meetup is. Existing rows
--     become `coworking`, which is what they were, so no history is rewritten.
--   * `city` - the general area a member browses by. It is deliberately
--     *coarser* than `location_text`: the venue is the public place, the city is
--     the discovery knob. A city is required for a new in-person meetup (see
--     the trigger below) and forbidden on an online one.
--
-- Safety
-- ------
--   * `city` is not an address field. The existing `validate_session_location`
--     trigger still rejects home-address-shaped venue text; this migration does
--     not weaken it.
--   * Nothing here changes capacity, schedule, block or participation rules.
--     `join_cowork_session()` / `leave_cowork_session()` remain the only write
--     path for `session_participants`, and every existing policy on
--     `cowork_sessions` and `session_participants` is left untouched.
--   * The read model gains columns that were already readable by any signed-in
--     member (a category label, a city, the host's avatar path). No private
--     venue, participant, contact or meeting-link data is exposed.
--
-- What this migration deliberately does not do
-- --------------------------------------------
--   * It does not backfill a city for existing meetups: guessing an area from
--     free text would be inventing data. Those rows stay browsable under "Any
--     area"; the next time their host edits one, the form asks for a city.
--   * It does not link a meetup to a community. `cowork_sessions` has no
--     `tribe_id`; a real association needs its own policy work (who may create
--     a meetup for a community, who sees it) and is documented as deferred.
--   * It seeds no meetups.
--
-- Apply after 0022:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

alter table public.cowork_sessions
  add column activity_category text not null default 'coworking',
  add column city text;

alter table public.cowork_sessions
  add constraint cowork_sessions_activity_category_valid check (
    activity_category in (
      'coworking',
      'coffee',
      'study',
      'outdoors',
      'games',
      'creative',
      'community',
      'food',
      'wellness'
    )
  ),
  add constraint cowork_sessions_city_length check (
    city is null or char_length(btrim(city)) between 2 and 80
  );

comment on column public.cowork_sessions.activity_category is
  'What kind of meetup this is: coworking, coffee, study, outdoors, games, creative, community, food or wellness.';
comment on column public.cowork_sessions.city is
  'General area used to browse meetups. Coarser than location_text; required for new in-person meetups, null for online ones.';

create index cowork_sessions_category_starts_at_idx
  on public.cowork_sessions (activity_category, starts_at)
  where status = 'scheduled';

create index cowork_sessions_city_idx
  on public.cowork_sessions (lower(city))
  where city is not null;

-- A new in-person meetup has to say which area it is in, and an online one has
-- no physical area at all. The rule is a trigger rather than a CHECK because
-- meetups created before this migration have no city to backfill, and a CHECK
-- cannot be added to a table that already contains rows it would reject.
create or replace function public.enforce_irl_session_area()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.format = 'in_person'
     and (new.city is null or char_length(btrim(new.city)) < 2) then
    raise exception 'SESSION_CITY_REQUIRED' using errcode = '23514';
  end if;

  if new.format = 'online' and new.city is not null then
    raise exception 'SESSION_CITY_REQUIRES_IN_PERSON' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger cowork_sessions_enforce_area
  before insert or update of format, city on public.cowork_sessions
  for each row execute function public.enforce_irl_session_area();

-- The read model the list and the detail page both use. `create or replace
-- view` may only append columns, so the three new ones are added at the end in
-- the order `activity_category`, `city`, `host_avatar_path`.
create or replace view public.v_cowork_session_listing
with (security_invoker = true)
as
select
  s.id,
  s.host_id,
  s.title,
  s.description,
  s.starts_at,
  s.duration_minutes,
  s.format,
  s.location_text,
  s.capacity,
  s.topic_tags,
  s.status,
  s.created_at,
  s.updated_at,
  public.session_participant_count(s.id) as joined_count,
  greatest(s.capacity - public.session_participant_count(s.id), 0) as available_places,
  (s.host_id = auth.uid()) as is_host,
  (exists (
    select 1 from public.session_participants p
    where p.session_id = s.id and p.user_id = auth.uid()
  )) as is_joined,
  hp.username as host_username,
  hp.display_name as host_display_name,
  s.activity_category,
  s.city,
  hp.avatar_path as host_avatar_path
from public.cowork_sessions s
left join public.profiles hp on hp.id = s.host_id;

comment on view public.v_cowork_session_listing is
  'Session listing with participant counts, seats left, the viewer''s own state, the meetup category and area, and the host identity.';

-- `create or replace view` keeps its OID and the grants from 0003. They are
-- restated here so this migration is also correct when run on a database whose
-- privileges were repaired by hand (signed-in members only; `anon` never reads
-- the listing).
revoke all on public.v_cowork_session_listing from anon;
grant select on public.v_cowork_session_listing to authenticated;
