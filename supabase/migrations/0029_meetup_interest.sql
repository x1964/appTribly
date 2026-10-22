-- ===========================================================================
-- 0029 - Meetups: a cover picture, "Interested" and a richer read model
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `/events?format=in_person` already lists real scheduled meetups, and
-- `session_participants` already answers "who is going" through
-- `join_cowork_session()`. The Meetups cards on the feed need two things the
-- existing model did not carry:
--
--   * a picture. The four illustrations in `public/img/` are local assets, not
--     arbitrary URLs, so the host picks one stable key and the database rejects
--     anything outside that catalogue.
--   * a lighter signal than a seat. "Interested" is not attendance: it never
--     takes a place, never exposes the member to the host as a participant, and
--     can be withdrawn at any time. It is one row in `session_interests`.
--
-- The two states are mutually exclusive. `set_session_interest()` refuses to add
-- an interest to somebody who already holds a seat, and `join_cowork_session()`
-- (re-created below) deletes the caller's interest in the same transaction that
-- gives them the seat, so a member can never be both.
--
-- The interest table is readable only by its owner. Everybody else sees an
-- aggregate through `session_interest_count()`, which is `security definer` and
-- returns a number, never a member. The listing view appends the cover key, that
-- aggregate and the caller's own interest flag; `create or replace view` can
-- only append columns, so they sit at the end in that order.
--
-- Apply after 0028:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Cover art
-- ---------------------------------------------------------------------------

alter table public.cowork_sessions
  add column cover_key text;

alter table public.cowork_sessions
  add constraint cowork_sessions_cover_key_valid check (
    cover_key is null
    or cover_key in ('coffee', 'run', 'padel', 'board-games')
  );

comment on column public.cowork_sessions.cover_key is
  'Which illustration from public/img/ the host picked for this meetup. Null means the card falls back to the activity category.';

-- ---------------------------------------------------------------------------
-- 2. Interest
-- ---------------------------------------------------------------------------

create table public.session_interests (
  session_id uuid not null references public.cowork_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

comment on table public.session_interests is
  'A member''s interest in a meetup. Not attendance: it takes no seat and can be withdrawn. Writes go through set_session_interest() only.';

create index session_interests_member_idx
  on public.session_interests (user_id, created_at desc);

alter table public.session_interests enable row level security;

-- The table is personal. A member may read their own row so the UI can draw the
-- selected state; the count the cards show comes from the definer function below.
create policy session_interests_select_own on public.session_interests
  for select to authenticated
  using (user_id = auth.uid());

-- No insert/update/delete policy on purpose. `set_session_interest()` is the
-- only writer, so it can enforce the schedule, the host rule, blocks and the
-- going/interested transition atomically.
revoke all on public.session_interests from anon;
revoke insert, update, delete on public.session_interests from authenticated;
grant select on public.session_interests to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Interest reads and writes
-- ---------------------------------------------------------------------------

create or replace function public.session_interest_count(p_session_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.session_interests i
  where i.session_id = p_session_id;
$$;

comment on function public.session_interest_count(uuid) is
  'How many members are interested in one meetup. Aggregate only; interest rows are never exposed.';

revoke execute on function public.session_interest_count(uuid) from public, anon;
grant execute on function public.session_interest_count(uuid) to authenticated;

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
    -- A seat and an interest are two different claims on the same evening. The
    -- member already said yes by joining, so asking to be "interested" is a
    -- contradictory request rather than a second record.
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
  'Adds or removes the caller''s interest in a future scheduled meetup. Refuses cancelled, started, hosted and already-joined meetups, and is idempotent.';

revoke execute on function public.set_session_interest(uuid, boolean) from public, anon;
grant execute on function public.set_session_interest(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Joining clears interest, in the same transaction
-- ---------------------------------------------------------------------------

-- Re-created from 0001 with one added statement. The lock, the capacity check and
-- every exception name are unchanged; the only new step is deleting the caller's
-- interest after the seat is taken, so the two states cannot both exist.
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

  -- Going supersedes interest. Doing it here keeps the transition in the same
  -- transaction as the seat, so a failure cannot leave both rows behind.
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
  'Takes a seat atomically: locks the meetup, enforces capacity and schedule, and removes the caller''s interest.';

-- ---------------------------------------------------------------------------
-- 5. The listing view, with three appended columns
-- ---------------------------------------------------------------------------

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
  hp.avatar_path as host_avatar_path,
  s.cover_key,
  public.session_interest_count(s.id) as interested_count,
  (exists (
    select 1 from public.session_interests i
    where i.session_id = s.id and i.user_id = auth.uid()
  )) as is_interested
from public.cowork_sessions s
left join public.profiles hp on hp.id = s.host_id;

comment on view public.v_cowork_session_listing is
  'Session listing with participant counts, seats left, the viewer''s own state, the meetup category and area, the host identity, the cover key and the viewer''s interest.';

revoke all on public.v_cowork_session_listing from anon;
grant select on public.v_cowork_session_listing to authenticated;
