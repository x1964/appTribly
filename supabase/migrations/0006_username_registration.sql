-- ===========================================================================
-- 0006 — Usernames chosen by the member
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Until now nobody chose their username: `handle_new_user()` (0001) derived one
-- from the email prefix with `slugify_username()` and, when that name was taken,
-- quietly appended a random suffix. Two things were wrong with that. The member
-- never got the name they wanted, and the product never told them it had picked
-- a different one.
--
-- Registration now asks for a username, checks it while it is being typed, and
-- passes the choice to Supabase Auth as `user_name` metadata. This migration
-- teaches the database to honour that choice, and gives the (still unsigned!)
-- sign-up form a way to ask whether a name is free.
--
-- Three decisions are worth writing down.
--
-- 1. A chosen username is used exactly as chosen, or the registration fails.
--    When `user_name` is present and another profile already claims it, the
--    trigger raises. Because the trigger runs inside the same transaction as the
--    insert into `auth.users`, the whole registration is rolled back: there is no
--    half-created account and no orphaned auth user to clean up. The alternative
--    — silently renaming — is exactly the behaviour this migration removes. The
--    `-<random>` loop survives only for the legacy path below.
--
-- 2. The old behaviour is kept for accounts created outside the form (the
--    Supabase dashboard, a script, a future OAuth provider). Those carry no
--    `user_name`, and the invariant 0001 established — every auth user has a
--    profile row — is still worth keeping. Nothing in the product registers that
--    way, so no member is renamed behind their back by it.
--
-- 3. `profiles_username_format` is deliberately *not* tightened. It allows
--    dashes and up to 30 characters, because accounts registered under the old
--    rule really do contain dashes (every `foo.bar@example.com` became
--    `foo-bar`) and renaming live members would break their profile URLs and
--    every link to them. So the constraint stays the wider, backwards-compatible
--    superset it always was, while the current policy — 3 to 24 characters of
--    lowercase letters, numbers and underscores, mirroring `src/lib/username.ts`
--    — is enforced by the trigger below for every *new* username, and by the
--    application for every changed one. Uniqueness, the guarantee that actually
--    matters, was already the database's job and is unchanged:
--    `profiles_username_unique`, on a column that is always lowercase.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0005
--
-- This migration changes no table and rewrites no row: it replaces one trigger
-- function and adds one read-only helper.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. "Is this username free?", for visitors who are not signed in yet
-- ---------------------------------------------------------------------------
--
-- The sign-up form has to ask this question before an account exists, so the
-- caller is the anonymous role. `public.profiles` has no policy that targets
-- `anon` (0001) and no table privilege either (0003) — deliberately: an unsigned
-- visitor must not be able to browse members. Rather than widen either of those,
-- this function answers the one question with one boolean, so the response
-- cannot carry a display name, an email or the id of the account that holds a
-- name, and cannot be paged through like a listing.
--
-- It is advisory. Two people can both be told "available" for the same name at
-- the same moment; the unique constraint is what makes the second registration
-- fail, and the trigger below is what tells them why.
--
-- `security definer` so the function may read `public.profiles` whatever the
-- caller is; `search_path = ''` plus schema-qualified identifiers so it cannot be
-- tricked by a shadowing object; `stable` because it only reads.

create or replace function public.username_available(candidate text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    -- A value that is not a possible username is not available, and asking about
    -- it cannot reveal anything: the caller's own validation rejects it first.
    when candidate is null then false
    when lower(btrim(candidate)) !~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$' then false
    else not exists (
      select 1
      from public.profiles p
      where p.username = lower(btrim(candidate))
    )
  end;
$$;

comment on function public.username_available(text) is
  'True when no profile holds this username. Answers with a boolean only, so the sign-up form can ask before an account exists without profiles becoming readable by anon.';

revoke execute on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;


-- ---------------------------------------------------------------------------
-- 2. Profile creation honours the username the member chose
-- ---------------------------------------------------------------------------
--
-- Replaces the version in 0001. The differences are the explicit-username branch
-- and everything it refuses; the rest is unchanged.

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
  submitted_name := nullif(trim(new.raw_user_meta_data ->> 'display_name'), '');

  if requested_username is not null then
    -- The member chose this username. Use it exactly, or refuse to create the
    -- account: never rename, never append anything.
    candidate := lower(requested_username);

    -- The same policy as src/lib/username.ts — 3 to 24 characters of lowercase
    -- letters, numbers and underscores, starting and ending with a letter or a
    -- number. Repeating it here is what stops a client that skips our form (the
    -- publishable key is public) from writing a name the product cannot serve.
    if candidate !~ '^[a-z0-9][a-z0-9_]{1,22}[a-z0-9]$' then
      raise exception using
        errcode = '23514',
        message = 'USERNAME_INVALID',
        detail = 'A username is 3 to 24 lowercase letters, numbers and underscores, starting and ending with a letter or number.';
    end if;

    -- Mirrors RESERVED_USERNAMES in src/lib/constants.ts: change one, ship the
    -- other. These are the app's own route segments, reserved so
    -- /members/<username> can never be confused with a real page.
    if candidate in (
      'admin', 'api', 'auth', 'about', 'dashboard', 'discover', 'error', 'feed',
      'help', 'login', 'logout', 'me', 'members', 'new', 'not-found',
      'onboarding', 'privacy', 'settings', 'sign-out', 'sign-up', 'sessions',
      'support', 'tribly', 'tribes', 'terms'
    ) then
      raise exception using
        errcode = '23514',
        message = 'USERNAME_RESERVED',
        detail = 'That username is reserved by the application.';
    end if;

    if exists (select 1 from public.profiles p where p.username = candidate) then
      -- Raising aborts the insert into auth.users as well, so the member keeps
      -- their email address and simply tries another username.
      raise exception using
        errcode = '23505',
        message = 'USERNAME_TAKEN',
        detail = 'A profile already holds this username.';
    end if;

    display_name := case
      when submitted_name is null or char_length(submitted_name) < 2
        then initcap(replace(replace(candidate, '_', ' '), '-', ' '))
      else left(submitted_name, 60)
    end;

    insert into public.profiles (id, username, display_name)
    values (new.id, candidate, display_name);

    return new;
  end if;

  -- Legacy path, unchanged from 0001: an account created outside the sign-up
  -- form carries no `user_name`, so derive one from the email prefix and step
  -- around collisions. This is the only place a username is still generated.
  base_username := public.slugify_username(split_part(coalesce(new.email, ''), '@', 1));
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
      submitted_name,
      initcap(replace(base_username, '-', ' '))
    )
  );

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Creates the profile for a new auth user. Uses the username the member chose (raw_user_meta_data.user_name) and refuses the registration when it is taken; only accounts created outside the app get a derived username.';
