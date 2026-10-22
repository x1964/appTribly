-- ===========================================================================
-- 0032 — The short profile address (`/<username>`)
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A member's profile moved from `/members/<username>` to `/<username>`: the
-- username *is* the address. That is only safe while a username can never be
-- mistaken for one of the app's own top-level routes, so the reserved-word list
-- that has lived in `handle_new_user()` since 0006 now has to cover every
-- top-level destination, not just the handful that existed then.
--
-- Two things are deliberately *not* done here:
--
--   1. Existing members are not renamed. A stored username that now collides
--      with a route keeps working at `/members/<username>`, which stays a real
--      page. `profileHref()` in src/lib/username.ts generates that prefix for a
--      reserved name, and the short form for everyone else.
--   2. The username format is not touched. Accounts created before 0006 may
--      carry dashes (`slugify_username()` produced them) and keep them.
--
-- The list below mirrors RESERVED_USERNAMES in src/lib/constants.ts. Change one,
-- ship the other. `forgot-password`, `reset-password`, `sign-up`, `sign-out` and
-- `not-found` cannot pass the format check, but they are kept in the list so the
-- two definitions stay identical by inspection.
--
-- All functions are `security definer` with `search_path = ''` and qualify every
-- identifier, per docs/SECURITY.md.

-- ---------------------------------------------------------------------------
-- 1. One place that decides whether a name is the app's own
-- ---------------------------------------------------------------------------
--
-- Keeping the list in a function means the availability check and the creation
-- trigger read the same set. Before this, only account creation knew about
-- reserved names, so `username_available('feed')` could answer true.

create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(coalesce(candidate, ''))) in (
    'about', 'account', 'admin', 'api', 'auth', 'connections', 'dashboard',
    'discover', 'error', 'events', 'feed', 'feedback', 'forgot-password',
    'friends', 'help', 'irl', 'login', 'logout', 'me', 'members', 'messages',
    'new', 'not-found', 'onboarding', 'privacy', 'reset-password', 'sessions',
    'settings', 'sign-out', 'sign-up', 'support', 'terms', 'tribly', 'tribes'
  );
$$;

comment on function public.is_reserved_username(text) is
  'True when a username would collide with one of the app''s own top-level routes. Mirrors RESERVED_USERNAMES in src/lib/constants.ts.';

revoke execute on function public.is_reserved_username(text) from public;


-- ---------------------------------------------------------------------------
-- 2. Availability answers "no" for a reserved name
-- ---------------------------------------------------------------------------
--
-- Still answers with a boolean only, so the sign-up form can ask before an
-- account exists without profiles becoming readable by anon.

create or replace function public.username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when candidate is null then false
    when lower(btrim(candidate)) !~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$' then false
    when public.is_reserved_username(candidate) then false
    else not exists (
      select 1
      from public.profiles p
      where p.username = lower(btrim(candidate))
    )
  end;
$$;

comment on function public.username_available(text) is
  'True when no profile holds this username and the name is not reserved by the app. Answers with a boolean only, so the sign-up form can ask before an account exists without profiles becoming readable by anon.';

revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;


-- ---------------------------------------------------------------------------
-- 3. Account creation refuses a reserved name, including derived ones
-- ---------------------------------------------------------------------------
--
-- Replaces the version in 0012. The explicit-username branch now asks the shared
-- helper, and the derived branch steps around a reserved base name the same way
-- it already stepped around a taken one: an OAuth account whose email prefix is
-- "events" gets a suffix instead of an unreachable profile.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
  submitted_name text;
  candidate text;
  display_name text;
  base_username text;
  attempt integer := 0;
begin
  requested_username := nullif(trim(new.raw_user_meta_data ->> 'user_name'), '');

  submitted_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), '')
  );

  if submitted_name is not null and char_length(submitted_name) < 2 then
    submitted_name := null;
  end if;
  submitted_name := left(submitted_name, 60);

  if requested_username is not null then
    candidate := lower(requested_username);

    if candidate !~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$' then
      raise exception using
        errcode = '23514',
        message = 'USERNAME_INVALID',
        detail = 'A username is 3 to 24 lowercase letters, numbers and underscores, starting and ending with a letter or number.';
    end if;

    -- The app's own routes own their addresses, so a member cannot claim one.
    if public.is_reserved_username(candidate) then
      raise exception using
        errcode = '23514',
        message = 'USERNAME_RESERVED',
        detail = 'That username is reserved by the application.';
    end if;

    if exists (select 1 from public.profiles p where p.username = candidate) then
      raise exception using
        errcode = '23505',
        message = 'USERNAME_TAKEN',
        detail = 'A profile already holds this username.';
    end if;

    display_name := coalesce(
      submitted_name,
      initcap(replace(replace(candidate, '_', ' '), '-', ' '))
    );

    insert into public.profiles (id, username, display_name)
    values (new.id, candidate, display_name);

    return new;
  end if;

  -- Accounts created outside the sign-up form: an OAuth identity, the dashboard,
  -- a script. They carry no `user_name`, so derive one from the email prefix and
  -- step around collisions and reserved route names.
  base_username := public.slugify_username(split_part(coalesce(new.email, ''), '@', 1));
  candidate := base_username;

  while (
      exists (select 1 from public.profiles p where p.username = candidate)
      or public.is_reserved_username(candidate)
    ) and attempt < 25 loop
    attempt := attempt + 1;
    candidate := base_username || '-' || substr(md5(random()::text), 1, 6);
  end loop;

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    candidate,
    coalesce(
      submitted_name,
      initcap(replace(base_username, '-', ' '))
    )
  );

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Creates the profile for a new auth user. Uses the username the member chose (raw_user_meta_data.user_name), refusing one that is taken or reserved. The display name prefers what the member typed (display_name), then the OAuth provider''s full_name/name, clamped to the column''s 2..60 range. Only accounts created outside the sign-up form get a derived username, which also avoids reserved route names.';
