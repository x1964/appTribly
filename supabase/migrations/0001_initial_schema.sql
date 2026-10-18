-- ===========================================================================
-- Tribly — initial schema
-- ===========================================================================
-- Creates the full MVP relational model for Tribly (professional technology
-- communities and peer collaboration):
--
--   profiles            one row per auth user, public professional identity
--   skills              curated skill catalogue (seeded)
--   profile_skills      profile <-> skill join
--   tribes              focused technology communities
--   tribe_memberships    membership + moderation roles, with pending requests
--   cowork_sessions     collaborative working sessions
--   session_participants participation in a session
--   session_meeting_links online meeting URLs, only readable by host + joined
--   user_blocks         one-directional blocks, treated as mutual in the app
--   user_reports        private trust & safety reports
--
-- Security model (see docs/SECURITY.md):
--   * RLS is enabled on every table; there are no "allow everything" policies.
--   * Every privileged operation that touches more than one row is a
--     `security definer` function that re-derives the caller from auth.uid()
--     and re-checks the caller's role. Clients never send their own identity.
--   * Read models used by the UI are `security_invoker` views so the policies
--     of the underlying tables still apply, while row counts that are public
--     product information (member counts, seats left) come from narrowly
--     scoped definer helpers.
--
-- NOTE: migrations in this repository have been authored for Supabase
-- PostgreSQL but have not been applied to any database yet. See docs/SETUP.md.
-- ===========================================================================

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- Shared utilities
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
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

comment on function public.set_updated_at() is
  'Trigger helper: stamps updated_at on every UPDATE.';

-- Normalises arbitrary text into a valid Tribly username (lowercase, dashes).
create or replace function public.slugify_username(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when length(trim(both '-' from left(regexp_replace(lower(coalesce(raw, '')), '[^a-z0-9]+', '-', 'g'), 24))) >= 3
      then trim(both '-' from left(regexp_replace(lower(coalesce(raw, '')), '[^a-z0-9]+', '-', 'g'), 24))
    else 'member-' || substr(md5(coalesce(raw, 'member')), 1, 6)
  end;
$$;

comment on function public.slugify_username(text) is
  'Converts text into a valid username; falls back to member-<hash> when empty.';

-- ===========================================================================
-- Tables
-- ===========================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  bio text,
  primary_role text not null default 'other',
  experience_level text,
  interests text[] not null default '{}',
  collaboration_goals text[] not null default '{}',
  city text,
  portfolio_url text,
  github_url text,
  profile_visibility text not null default 'public',
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_username_format
    check (username ~ '^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$'),
  constraint profiles_username_unique unique (username),
  constraint profiles_display_name_length
    check (char_length(display_name) between 2 and 60),
  constraint profiles_bio_length
    check (bio is null or char_length(bio) between 1 and 600),
  constraint profiles_primary_role_valid
    check (primary_role in (
      'frontend_developer', 'backend_developer', 'full_stack_developer',
      'ui_ux_designer', 'freelancer', 'indie_hacker', 'product_builder', 'other'
    )),
  constraint profiles_experience_level_valid
    check (experience_level is null or experience_level in ('junior', 'mid', 'senior', 'lead')),
  constraint profiles_visibility_valid
    check (profile_visibility in ('public', 'unlisted', 'private')),
  constraint profiles_city_length
    check (city is null or char_length(city) between 2 and 80),
  constraint profiles_portfolio_url_valid
    check (portfolio_url is null or portfolio_url ~ '^https://[^\s]+$'),
  constraint profiles_github_url_valid
    check (github_url is null or github_url ~ '^https://(www\.)?github\.com/[A-Za-z0-9._-]+/?$'),
  constraint profiles_interests_valid
    check (interests <@ array[
      'web_development', 'mobile_development', 'backend_apis', 'frontend_ui',
      'design_systems', 'ui_ux_design', 'devops', 'cloud_infrastructure',
      'databases', 'data_engineering', 'machine_learning', 'ai_applications',
      'open_source', 'developer_tools', 'product_management', 'startups',
      'freelancing', 'technical_writing', 'security', 'testing_quality'
    ]::text[]),
  constraint profiles_interests_size
    check (cardinality(interests) <= 12),
  constraint profiles_collaboration_goals_valid
    check (collaboration_goals <@ array[
      'pair_programming', 'code_review', 'study_group', 'portfolio_feedback',
      'build_together', 'mentoring', 'networking', 'open_source_contribution'
    ]::text[]),
  constraint profiles_collaboration_goals_size
    check (cardinality(collaboration_goals) <= 6)
);

comment on table public.profiles is
  'Public professional identity of an authenticated user. Never stores email.';
comment on column public.profiles.profile_visibility is
  'public = listed in discovery; unlisted = reachable by link only; private = owner only.';

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  category text not null,
  created_at timestamptz not null default now(),

  constraint skills_slug_format check (slug ~ '^[a-z0-9][a-z0-9+#.\-]{0,38}$'),
  constraint skills_name_length check (char_length(name) between 1 and 40),
  constraint skills_category_valid check (category in (
    'language', 'frontend', 'backend', 'database', 'mobile', 'ai_ml',
    'devops', 'design', 'testing', 'tooling', 'product'
  ))
);

comment on table public.skills is
  'Curated skill catalogue. Users pick from this list so discovery filters stay meaningful.';

create table public.profile_skills (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (profile_id, skill_id)
);

create table public.tribes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null,
  category text not null,
  tags text[] not null default '{}',
  visibility text not null default 'public',
  owner_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tribes_slug_format check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$'),
  constraint tribes_name_length check (char_length(name) between 3 and 60),
  constraint tribes_description_length check (char_length(description) between 20 and 2000),
  constraint tribes_category_valid check (category in (
    'frontend', 'backend', 'full_stack', 'ai_ml', 'design', 'devops',
    'mobile', 'data', 'open_source', 'freelancing', 'indie_hacking', 'career'
  )),
  constraint tribes_visibility_valid check (visibility in ('public', 'private')),
  constraint tribes_tags_size check (cardinality(tags) <= 8)
);

comment on table public.tribes is
  'Small, focused technology communities. Public tribes accept members instantly; private tribes require approval.';
comment on column public.tribes.tags is
  'Skill slugs from public.skills, validated by trigger. Used for tag filtering.';

create table public.tribe_memberships (
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member',
  status text not null default 'active',
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (tribe_id, user_id),

  constraint tribe_memberships_role_valid check (role in ('owner', 'moderator', 'member')),
  constraint tribe_memberships_status_valid check (status in ('active', 'pending')),
  constraint tribe_memberships_pending_is_member
    check (status = 'active' or role = 'member')
);

comment on table public.tribe_memberships is
  'Membership, moderation role and pending join requests for a tribe.';

create table public.cowork_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  description text not null,
  starts_at timestamptz not null,
  duration_minutes integer not null,
  format text not null,
  location_text text,
  capacity smallint not null,
  topic_tags text[] not null default '{}',
  status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint cowork_sessions_title_length check (char_length(title) between 3 and 90),
  constraint cowork_sessions_description_length
    check (char_length(description) between 20 and 2000),
  constraint cowork_sessions_duration_valid
    check (duration_minutes between 15 and 480 and duration_minutes % 15 = 0),
  constraint cowork_sessions_format_valid check (format in ('online', 'in_person')),
  constraint cowork_sessions_status_valid check (status in ('scheduled', 'cancelled')),
  constraint cowork_sessions_capacity_valid check (capacity between 2 and 100),
  constraint cowork_sessions_location_required
    check (
      (format = 'in_person' and location_text is not null
        and char_length(location_text) between 3 and 240)
      or (format = 'online' and location_text is null)
    ),
  constraint cowork_sessions_topic_tags_size check (cardinality(topic_tags) <= 6)
);

comment on table public.cowork_sessions is
  'Collaborative working sessions, online or in person, hosted by a member.';
comment on column public.cowork_sessions.location_text is
  'Public venue or general area for in-person sessions. World-readable; a trigger blocks home-address-like values.';

create table public.session_participants (
  session_id uuid not null references public.cowork_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

comment on table public.session_participants is
  'Session participation. Inserts go through join_cowork_session() so capacity can never be exceeded.';

create table public.session_meeting_links (
  session_id uuid primary key references public.cowork_sessions (id) on delete cascade,
  join_url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint session_meeting_links_url_valid check (join_url ~ '^https://[^\s]{4,500}$')
);

comment on table public.session_meeting_links is
  'Online meeting URL. Readable only by the host and joined participants.';

create table public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

comment on table public.user_blocks is
  'A member blocking another member. Stored one-directional, enforced as mutual.';

create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  subject_type text not null,
  subject_id uuid not null,
  reason text not null,
  details text,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,

  constraint user_reports_subject_type_valid
    check (subject_type in ('profile', 'tribe', 'session')),
  constraint user_reports_reason_valid check (reason in (
    'spam', 'harassment', 'impersonation', 'inappropriate_content', 'scam', 'other'
  )),
  constraint user_reports_status_valid check (status in ('open', 'reviewed', 'dismissed')),
  constraint user_reports_details_length
    check (details is null or char_length(details) between 1 and 1000)
);

comment on table public.user_reports is
  'Private trust & safety reports. Readable only by the reporter (policies) and the operator (service role / SQL).';
comment on column public.user_reports.subject_id is
  'Polymorphic reference to the reported profile, tribe or session. Intentionally not a foreign key.';

-- ===========================================================================
-- Indexes (driven by the actual query patterns of the UI)
-- ===========================================================================

create index profiles_primary_role_idx on public.profiles (primary_role);
create index profiles_experience_level_idx on public.profiles (experience_level)
  where experience_level is not null;
create index profiles_city_lower_idx on public.profiles (lower(city)) where city is not null;
create index profiles_created_at_idx on public.profiles (created_at desc);
create index profiles_interests_gin_idx on public.profiles using gin (interests);
create index profiles_collaboration_goals_gin_idx on public.profiles using gin (collaboration_goals);
create index profiles_username_trgm_idx
  on public.profiles using gin (username extensions.gin_trgm_ops);
create index profiles_display_name_trgm_idx
  on public.profiles using gin (display_name extensions.gin_trgm_ops);

create index profile_skills_skill_id_idx on public.profile_skills (skill_id, profile_id);

create index tribes_category_idx on public.tribes (category);
create index tribes_visibility_created_at_idx on public.tribes (visibility, created_at desc);
create index tribes_tags_gin_idx on public.tribes using gin (tags);
create index tribes_name_trgm_idx on public.tribes using gin (name extensions.gin_trgm_ops);
create index tribes_owner_id_idx on public.tribes (owner_id);

create index tribe_memberships_user_status_idx on public.tribe_memberships (user_id, status);
create index tribe_memberships_tribe_status_idx on public.tribe_memberships (tribe_id, status);
create unique index tribe_memberships_single_owner_idx
  on public.tribe_memberships (tribe_id)
  where role = 'owner' and status = 'active';

create index cowork_sessions_scheduled_starts_at_idx
  on public.cowork_sessions (starts_at) where status = 'scheduled';
create index cowork_sessions_host_id_idx on public.cowork_sessions (host_id);
create index cowork_sessions_format_starts_at_idx on public.cowork_sessions (format, starts_at);
create index cowork_sessions_topic_tags_gin_idx on public.cowork_sessions using gin (topic_tags);

create index session_participants_user_id_idx on public.session_participants (user_id);

create index user_blocks_blocked_id_idx on public.user_blocks (blocked_id);

create index user_reports_reporter_id_idx on public.user_reports (reporter_id);
create index user_reports_status_created_at_idx on public.user_reports (status, created_at desc);

-- ===========================================================================
-- Triggers enforcing product invariants
-- ===========================================================================

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger tribes_set_updated_at
  before update on public.tribes
  for each row execute function public.set_updated_at();

create trigger tribe_memberships_set_updated_at
  before update on public.tribe_memberships
  for each row execute function public.set_updated_at();

create trigger cowork_sessions_set_updated_at
  before update on public.cowork_sessions
  for each row execute function public.set_updated_at();

create trigger session_meeting_links_set_updated_at
  before update on public.session_meeting_links
  for each row execute function public.set_updated_at();

-- Tribe tags must exist in the skill catalogue.
create or replace function public.validate_tribe_tags()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.tags) as tag
    where not exists (select 1 from public.skills s where s.slug = tag)
  ) then
    raise exception 'TRIBE_TAG_UNKNOWN' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger tribes_validate_tags
  before insert or update of tags on public.tribes
  for each row execute function public.validate_tribe_tags();

-- Session topic tags must exist in the skill catalogue.
create or replace function public.validate_session_topic_tags()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.topic_tags) as tag
    where not exists (select 1 from public.skills s where s.slug = tag)
  ) then
    raise exception 'SESSION_TAG_UNKNOWN' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger cowork_sessions_validate_tags
  before insert or update of topic_tags on public.cowork_sessions
  for each row execute function public.validate_session_topic_tags();

-- Sessions are always scheduled in the future; cancelling a past session stays legal.
create or replace function public.enforce_cowork_session_schedule()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = 'scheduled' then
    if new.starts_at <= now() then
      raise exception 'COWORK_SESSION_START_IN_PAST' using errcode = '23514';
    end if;
    if new.starts_at > now() + interval '365 days' then
      raise exception 'COWORK_SESSION_TOO_FAR_AHEAD' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger cowork_sessions_enforce_schedule
  before insert or update on public.cowork_sessions
  for each row execute function public.enforce_cowork_session_schedule();

-- Meeting links only make sense for online sessions.
-- In-person safety: reject values that look like a private street address.
create or replace function public.validate_session_meeting_link()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  session_format text;
begin
  select s.format into session_format
  from public.cowork_sessions s where s.id = new.session_id;

  if session_format is null then
    raise exception 'SESSION_NOT_FOUND' using errcode = '23503';
  end if;

  if session_format <> 'online' then
    raise exception 'MEETING_LINK_REQUIRES_ONLINE_SESSION' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger session_meeting_links_validate
  before insert or update on public.session_meeting_links
  for each row execute function public.validate_session_meeting_link();

create or replace function public.validate_session_location()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.format <> 'in_person' or new.location_text is null then
    return new;
  end if;

  -- A digit followed by a street-type keyword is the shape of a home address.
  if new.location_text ~* '\m(house|apartment|apt|flat|villa)\M'
     or new.location_text ~* '\m\d{1,4}\s+[[:alpha:]]+\s+(st|street|rd|road|ave|avenue|blvd|building|tower|floor)\M' then
    raise exception 'LOCATION_LOOKS_LIKE_PRIVATE_ADDRESS' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger cowork_sessions_validate_location
  before insert or update of location_text, format on public.cowork_sessions
  for each row execute function public.validate_session_location();

-- Every tribe gets an owner membership in the same transaction.
create or replace function public.handle_new_tribe()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tribe_memberships (tribe_id, user_id, role, status)
  values (new.id, new.owner_id, 'owner', 'active');
  return new;
end;
$$;

create trigger tribes_bootstrap_owner_membership
  after insert on public.tribes
  for each row execute function public.handle_new_tribe();

-- Every auth user gets a profile so the app never has to deal with a missing row.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_username text;
  candidate text;
  attempt integer := 0;
begin
  base_username := public.slugify_username(
    coalesce(new.raw_user_meta_data ->> 'user_name', split_part(coalesce(new.email, ''), '@', 1))
  );
  candidate := base_username;

  while exists (select 1 from public.profiles p where p.username = candidate)
        and attempt < 25 loop
    attempt := attempt + 1;
    candidate := base_username || '-' || substr(md5(random()::text), 1, 6);
  end loop;

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    candidate,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      initcap(replace(base_username, '-', ' '))
    )
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===========================================================================
-- Security helpers (definer: bypass RLS to answer a narrow yes/no question)
-- ===========================================================================

create or replace function public.blocks_exist_between(user_a uuid, user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select user_a is not null
     and user_b is not null
     and exists (
       select 1 from public.user_blocks b
       where (b.blocker_id = user_a and b.blocked_id = user_b)
          or (b.blocker_id = user_b and b.blocked_id = user_a)
     );
$$;

comment on function public.blocks_exist_between(uuid, uuid) is
  'True when either user has blocked the other. Used by policies and discovery.';

-- Needed by RLS policies; must be readable without triggering policy recursion.
create or replace function public.profile_is_readable(profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = profile
      and (
        p.id = auth.uid()
        or (p.profile_visibility <> 'private'
            and auth.uid() is not null
            and not public.blocks_exist_between(auth.uid(), p.id))
      )
  );
$$;

create or replace function public.tribe_is_public(tribe uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tribes t where t.id = tribe and t.visibility = 'public'
  );
$$;

-- Membership helpers. Defined as definer functions on purpose: they are called
-- from RLS policies on other tables and must not re-enter those policies.
create or replace function public.is_active_tribe_member(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select member is not null
     and exists (
       select 1 from public.tribe_memberships m
       where m.tribe_id = tribe and m.user_id = member and m.status = 'active'
     );
$$;

create or replace function public.tribe_role_of(tribe uuid, member uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.tribe_memberships m
  where m.tribe_id = tribe
    and m.user_id = member
    and m.status = 'active'
    and member is not null;
$$;

create or replace function public.can_moderate_tribe(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.tribe_role_of(tribe, member) in ('owner', 'moderator'), false);
$$;

create or replace function public.is_session_host(session uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select member is not null
     and exists (
       select 1 from public.cowork_sessions s
       where s.id = session and s.host_id = member
     );
$$;

create or replace function public.is_session_participant(session uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select member is not null
     and exists (
       select 1 from public.session_participants p
       where p.session_id = session and p.user_id = member
     );
$$;

-- Public product counts. Exposed because seats-left / member counts are shown
-- to everyone who can already see the session or tribe.
create or replace function public.session_participant_count(session uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.session_participants p where p.session_id = session;
$$;

create or replace function public.tribe_active_member_count(tribe uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.tribe_memberships m
  where m.tribe_id = tribe and m.status = 'active';
$$;

create or replace function public.tribe_pending_request_count(tribe uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.tribe_memberships m
  where m.tribe_id = tribe and m.status = 'pending';
$$;

-- Relevance signals for discovery: "how much do I have in common with them".
create or replace function public.shared_skill_count(viewer uuid, other uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.profile_skills mine
  join public.profile_skills theirs on theirs.skill_id = mine.skill_id
  where mine.profile_id = viewer and theirs.profile_id = other;
$$;

create or replace function public.shared_goal_count(viewer uuid, other uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(cardinality(array(
    select unnest(v.collaboration_goals)
    intersect
    select unnest(o.collaboration_goals)
  )), 0)
  from public.profiles v, public.profiles o
  where v.id = viewer and o.id = other;
$$;

-- ===========================================================================
-- Mutations that must be atomic (all of them re-derive the caller identity)
-- ===========================================================================

-- Join a session. Locks the session row, then enforces capacity, schedule and
-- block rules, so a race between two joiners can never oversell a seat.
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

  select public.session_participant_count(p_session_id) into v_count;

  return query
    select v_count,
           greatest(v_session.capacity - v_count, 0),
           true;
end;
$$;

create or replace function public.leave_cowork_session(p_session_id uuid)
returns table (joined_count integer, available_places integer, is_joined boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_capacity smallint;
  v_count integer;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select s.capacity into v_capacity
  from public.cowork_sessions s where s.id = p_session_id;

  if v_capacity is null then
    raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.session_participants p
  where p.session_id = p_session_id and p.user_id = v_caller;

  select public.session_participant_count(p_session_id) into v_count;

  return query
    select v_count,
           greatest(v_capacity - v_count, 0),
           false;
end;
$$;

-- Approve a pending join request (owner or moderator).
create or replace function public.approve_tribe_membership(p_tribe_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if not public.can_moderate_tribe(p_tribe_id, v_caller) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  update public.tribe_memberships m
  set status = 'active', updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = p_user_id and m.status = 'pending';

  if not found then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

-- Reject a pending join request (owner or moderator).
create or replace function public.reject_tribe_membership(p_tribe_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if not public.can_moderate_tribe(p_tribe_id, v_caller) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  delete from public.tribe_memberships m
  where m.tribe_id = p_tribe_id and m.user_id = p_user_id and m.status = 'pending';

  if not found then
    raise exception 'REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

-- Remove a member (or a moderator, owner only). The owner can never be removed:
-- ownership must be transferred first, so a tribe is never left ownerless.
create or replace function public.remove_tribe_member(p_tribe_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text := public.tribe_role_of(p_tribe_id, auth.uid());
  v_target_role text := public.tribe_role_of(p_tribe_id, p_user_id);
begin
  if v_caller_role not in ('owner', 'moderator') then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if v_target_role is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'CANNOT_REMOVE_OWNER' using errcode = 'P0001';
  end if;

  if v_target_role = 'moderator' and v_caller_role <> 'owner' then
    raise exception 'MODERATORS_CANNOT_REMOVE_MODERATORS' using errcode = '42501';
  end if;

  delete from public.tribe_memberships m
  where m.tribe_id = p_tribe_id
    and m.user_id = p_user_id
    and m.status = 'active';
end;
$$;

-- Grant or revoke moderator rights (owner only).
create or replace function public.set_tribe_member_role(p_tribe_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_role text := public.tribe_role_of(p_tribe_id, auth.uid());
  v_target_role text := public.tribe_role_of(p_tribe_id, p_user_id);
begin
  if v_caller_role <> 'owner' then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_role not in ('member', 'moderator') then
    raise exception 'INVALID_ROLE' using errcode = '23514';
  end if;

  if v_target_role is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'CANNOT_CHANGE_OWNER_ROLE' using errcode = 'P0001';
  end if;

  update public.tribe_memberships m
  set role = p_role, updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = p_user_id and m.status = 'active';
end;
$$;

-- Transfer ownership to an active member. The previous owner stays as a
-- moderator, and the partial unique index guarantees exactly one owner.
create or replace function public.transfer_tribe_ownership(p_tribe_id uuid, p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_target_role text := public.tribe_role_of(p_tribe_id, p_new_owner_id);
begin
  if public.tribe_role_of(p_tribe_id, v_caller) <> 'owner' then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_new_owner_id = v_caller then
    raise exception 'ALREADY_OWNER' using errcode = 'P0001';
  end if;

  if v_target_role <> 'member' and v_target_role <> 'moderator' then
    raise exception 'NEW_OWNER_MUST_BE_ACTIVE_MEMBER' using errcode = 'P0001';
  end if;

  update public.tribe_memberships m
  set role = 'moderator', updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = v_caller;

  update public.tribe_memberships m
  set role = 'owner', updated_at = now()
  where m.tribe_id = p_tribe_id and m.user_id = p_new_owner_id;

  update public.tribes t
  set owner_id = p_new_owner_id, updated_at = now()
  where t.id = p_tribe_id;
end;
$$;

-- Replace the caller's skill selection in one transaction. The delete and the
-- insert happen together, so a profile can never be left half-updated, and
-- unknown skill ids raise instead of being silently dropped.
create or replace function public.set_profile_skills(p_skill_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_ids uuid[] := coalesce(p_skill_ids, '{}');
  v_selected integer;
  v_existing integer;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_caller) then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  select count(distinct t.skill_id) into v_selected
  from unnest(v_ids) as t (skill_id);

  if v_selected > 15 then
    raise exception 'TOO_MANY_SKILLS' using errcode = 'P0001';
  end if;

  select count(*) into v_existing
  from public.skills s
  where s.id = any (v_ids);

  if v_existing <> v_selected then
    raise exception 'SKILL_NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.profile_skills ps where ps.profile_id = v_caller;

  insert into public.profile_skills (profile_id, skill_id)
  select v_caller, s.id
  from public.skills s
  where s.id = any (v_ids);

  return v_selected;
end;
$$;

-- ===========================================================================
-- Row Level Security
-- ===========================================================================

alter table public.profiles enable row level security;
alter table public.skills enable row level security;
alter table public.profile_skills enable row level security;
alter table public.tribes enable row level security;
alter table public.tribe_memberships enable row level security;
alter table public.cowork_sessions enable row level security;
alter table public.session_participants enable row level security;
alter table public.session_meeting_links enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_reports enable row level security;

-- profiles ------------------------------------------------------------------
-- Anyone signed in can read a profile that is not private, except when a block
-- exists in either direction. Private profiles are readable by their owner only.
create policy profiles_select_visible on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or (
      profile_visibility <> 'private'
      and not public.blocks_exist_between(auth.uid(), id)
    )
  );

create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- No DELETE policy: accounts are removed through the Supabase dashboard so that
-- content ownership can be handled deliberately (documented in docs/SECURITY.md).

-- skills --------------------------------------------------------------------
create policy skills_select_authenticated on public.skills
  for select to authenticated
  using (true);

-- profile_skills ------------------------------------------------------------
create policy profile_skills_select_readable on public.profile_skills
  for select to authenticated
  using (public.profile_is_readable(profile_id));

create policy profile_skills_insert_own on public.profile_skills
  for insert to authenticated
  with check (profile_id = auth.uid());

create policy profile_skills_delete_own on public.profile_skills
  for delete to authenticated
  using (profile_id = auth.uid());

-- tribes --------------------------------------------------------------------
-- Public tribes are visible to every signed-in member; private tribes only to
-- their active members and their owner.
create policy tribes_select_visible on public.tribes
  for select to authenticated
  using (
    visibility = 'public'
    or owner_id = auth.uid()
    or public.is_active_tribe_member(id, auth.uid())
  );

create policy tribes_insert_own on public.tribes
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy tribes_update_owner on public.tribes
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy tribes_delete_owner on public.tribes
  for delete to authenticated
  using (owner_id = auth.uid());

-- tribe_memberships ---------------------------------------------------------
-- A member always sees their own row; moderators see every row; the active
-- member list of a public tribe is visible to signed-in members.
create policy tribe_memberships_select_visible on public.tribe_memberships
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.can_moderate_tribe(tribe_id, auth.uid())
    or (status = 'active' and public.tribe_is_public(tribe_id))
  );

-- Self-service: join a public tribe, or request to join a private one.
-- Elevation (owner/moderator/active-on-private-tribe) is impossible here.
create policy tribe_memberships_insert_self on public.tribe_memberships
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and role = 'member'
    and (
      (status = 'active' and public.tribe_is_public(tribe_id))
      or (status = 'pending' and not public.tribe_is_public(tribe_id))
    )
  );

-- Leave a tribe, or withdraw a pending request. Owners must transfer first.
create policy tribe_memberships_delete_self on public.tribe_memberships
  for delete to authenticated
  using (user_id = auth.uid() and role <> 'owner');

-- No UPDATE policy: role/status changes go through the audited definer
-- functions (approve/reject/set_role/transfer) so a member cannot promote
-- themselves to moderator.

-- cowork_sessions -----------------------------------------------------------
-- Sessions are public to signed-in members. Hosts keep access to their own
-- cancelled / past sessions.
create policy cowork_sessions_select_authenticated on public.cowork_sessions
  for select to authenticated
  using (true);

create policy cowork_sessions_insert_host on public.cowork_sessions
  for insert to authenticated
  with check (host_id = auth.uid());

create policy cowork_sessions_update_host on public.cowork_sessions
  for update to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid());

create policy cowork_sessions_delete_host on public.cowork_sessions
  for delete to authenticated
  using (host_id = auth.uid());

-- session_participants ------------------------------------------------------
-- Participants and the host see who is coming. Writes are only possible
-- through join_cowork_session()/leave_cowork_session().
create policy session_participants_select_involved on public.session_participants
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_session_host(session_id, auth.uid())
    or public.is_session_participant(session_id, auth.uid())
  );

-- session_meeting_links -----------------------------------------------------
create policy session_meeting_links_select_authorized on public.session_meeting_links
  for select to authenticated
  using (
    public.is_session_host(session_id, auth.uid())
    or public.is_session_participant(session_id, auth.uid())
  );

create policy session_meeting_links_insert_host on public.session_meeting_links
  for insert to authenticated
  with check (public.is_session_host(session_id, auth.uid()));

create policy session_meeting_links_update_host on public.session_meeting_links
  for update to authenticated
  using (public.is_session_host(session_id, auth.uid()))
  with check (public.is_session_host(session_id, auth.uid()));

create policy session_meeting_links_delete_host on public.session_meeting_links
  for delete to authenticated
  using (public.is_session_host(session_id, auth.uid()));

-- user_blocks ---------------------------------------------------------------
create policy user_blocks_select_involved on public.user_blocks
  for select to authenticated
  using (blocker_id = auth.uid() or blocked_id = auth.uid());

create policy user_blocks_insert_self on public.user_blocks
  for insert to authenticated
  with check (blocker_id = auth.uid());

create policy user_blocks_delete_self on public.user_blocks
  for delete to authenticated
  using (blocker_id = auth.uid());

-- user_reports --------------------------------------------------------------
-- A reporter can create a report and read their own; nobody else can read any.
create policy user_reports_insert_self on public.user_reports
  for insert to authenticated
  with check (reporter_id = auth.uid());

create policy user_reports_select_self on public.user_reports
  for select to authenticated
  using (reporter_id = auth.uid());

-- ===========================================================================
-- Privileges (defence in depth: RLS already denies these, privileges make the
-- intent explicit and stop accidental grants from opening a write path)
-- ===========================================================================

revoke insert, update, delete on public.session_participants from anon, authenticated;
revoke update, delete on public.user_reports from anon, authenticated;
revoke delete on public.profile_skills from anon;

grant select on public.session_participants to authenticated;

-- Read helpers are used inside policies and views, so the calling role needs
-- EXECUTE on them.
grant execute on function public.blocks_exist_between(uuid, uuid) to anon, authenticated;
grant execute on function public.profile_is_readable(uuid) to anon, authenticated;
grant execute on function public.tribe_is_public(uuid) to anon, authenticated;
grant execute on function public.is_active_tribe_member(uuid, uuid) to anon, authenticated;
grant execute on function public.tribe_role_of(uuid, uuid) to anon, authenticated;
grant execute on function public.can_moderate_tribe(uuid, uuid) to anon, authenticated;
grant execute on function public.is_session_host(uuid, uuid) to anon, authenticated;
grant execute on function public.is_session_participant(uuid, uuid) to anon, authenticated;
grant execute on function public.session_participant_count(uuid) to anon, authenticated;
grant execute on function public.tribe_active_member_count(uuid) to anon, authenticated;
grant execute on function public.tribe_pending_request_count(uuid) to anon, authenticated;
grant execute on function public.shared_skill_count(uuid, uuid) to authenticated;
grant execute on function public.shared_goal_count(uuid, uuid) to authenticated;

revoke execute on function public.join_cowork_session(uuid) from public, anon;
revoke execute on function public.leave_cowork_session(uuid) from public, anon;
revoke execute on function public.approve_tribe_membership(uuid, uuid) from public, anon;
revoke execute on function public.reject_tribe_membership(uuid, uuid) from public, anon;
revoke execute on function public.remove_tribe_member(uuid, uuid) from public, anon;
revoke execute on function public.set_tribe_member_role(uuid, uuid, text) from public, anon;
revoke execute on function public.transfer_tribe_ownership(uuid, uuid) from public, anon;
revoke execute on function public.set_profile_skills(uuid[]) from public, anon;

grant execute on function public.join_cowork_session(uuid) to authenticated;
grant execute on function public.leave_cowork_session(uuid) to authenticated;
grant execute on function public.approve_tribe_membership(uuid, uuid) to authenticated;
grant execute on function public.reject_tribe_membership(uuid, uuid) to authenticated;
grant execute on function public.remove_tribe_member(uuid, uuid) to authenticated;
grant execute on function public.set_tribe_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.transfer_tribe_ownership(uuid, uuid) to authenticated;
grant execute on function public.set_profile_skills(uuid[]) to authenticated;

-- ===========================================================================
-- Read models (security_invoker: underlying table policies still apply)
-- ===========================================================================

-- Discovery: only profiles that opted into being listed, with the signals the
-- UI needs for transparent relevance ordering.
create or replace view public.v_profile_discovery
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.primary_role,
  p.experience_level,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.portfolio_url,
  p.github_url,
  p.created_at,
  p.updated_at,
  coalesce(sk.slugs, '{}') as skill_slugs,
  coalesce(sk.names, '{}') as skill_names,
  public.shared_skill_count(auth.uid(), p.id) as shared_skills,
  public.shared_goal_count(auth.uid(), p.id) as shared_goals
from public.profiles p
left join lateral (
  select
    array_agg(s.slug order by s.name) as slugs,
    array_agg(s.name order by s.name) as names
  from public.profile_skills ps
  join public.skills s on s.id = ps.skill_id
  where ps.profile_id = p.id
) sk on true
where p.profile_visibility = 'public'
  and p.id <> coalesce(auth.uid(), p.id);

comment on view public.v_profile_discovery is
  'Discovery listing: public profiles only, with shared-skill / shared-goal counts for the viewer.';

-- Single profile view, respecting RLS on profiles (owner sees their own even
-- when it is unlisted or private).
create or replace view public.v_profile_detail
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.primary_role,
  p.experience_level,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.portfolio_url,
  p.github_url,
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  coalesce(sk.ids, '{}') as skill_ids,
  coalesce(sk.slugs, '{}') as skill_slugs,
  coalesce(sk.names, '{}') as skill_names
from public.profiles p
left join lateral (
  select
    array_agg(s.id order by s.name) as ids,
    array_agg(s.slug order by s.name) as slugs,
    array_agg(s.name order by s.name) as names
  from public.profile_skills ps
  join public.skills s on s.id = ps.skill_id
  where ps.profile_id = p.id
) sk on true;

comment on view public.v_profile_detail is
  'Profile page and editor read model. skill_ids is what the skill picker pre-selects; visibility is decided by RLS on public.profiles.';

-- Tribe listings with member count and the viewer's own membership state.
create or replace view public.v_tribe_listing
with (security_invoker = true)
as
select
  t.id,
  t.slug,
  t.name,
  t.description,
  t.category,
  t.tags,
  t.visibility,
  t.owner_id,
  t.created_at,
  t.updated_at,
  public.tribe_active_member_count(t.id) as member_count,
  public.tribe_pending_request_count(t.id) as pending_request_count,
  m.role as viewer_role,
  m.status as viewer_status,
  (t.owner_id = auth.uid()) as is_owner,
  op.username as owner_username,
  op.display_name as owner_display_name
from public.tribes t
left join public.tribe_memberships m
  on m.tribe_id = t.id and m.user_id = auth.uid()
left join public.profiles op on op.id = t.owner_id;

comment on view public.v_tribe_listing is
  'Tribe listing for the directory and the tribe page, including the viewer''s membership state.';

-- Session listings with seats left and the viewer's participation state.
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
  hp.display_name as host_display_name
from public.cowork_sessions s
left join public.profiles hp on hp.id = s.host_id;

comment on view public.v_cowork_session_listing is
  'Session listing with participant counts, seats left and the viewer''s own state.';

-- Member list of a tribe (RLS decides which rows a viewer may see).
create or replace view public.v_tribe_member_list
with (security_invoker = true)
as
select
  m.tribe_id,
  m.user_id,
  m.role,
  m.status,
  m.joined_at,
  p.username,
  p.display_name,
  p.primary_role,
  p.experience_level,
  p.city
from public.tribe_memberships m
join public.profiles p on p.id = m.user_id;

comment on view public.v_tribe_member_list is
  'Tribe member list for the tribe page; pending requests are only visible to moderators.';

-- Participation list for a session (host + joined participants only).
create or replace view public.v_session_participant_list
with (security_invoker = true)
as
select
  sp.session_id,
  sp.user_id,
  sp.joined_at,
  p.username,
  p.display_name,
  p.primary_role,
  p.experience_level
from public.session_participants sp
join public.profiles p on p.id = sp.user_id;

comment on view public.v_session_participant_list is
  'Session participants for the session page; visible to the host and joined participants only.';

grant select on public.v_profile_discovery to authenticated;
grant select on public.v_profile_detail to authenticated;
grant select on public.v_tribe_listing to authenticated;
grant select on public.v_cowork_session_listing to authenticated;
grant select on public.v_tribe_member_list to authenticated;
grant select on public.v_session_participant_list to authenticated;
