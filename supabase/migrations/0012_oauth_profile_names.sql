-- ===========================================================================
-- 0012 — Profile names for members who arrive through Google
-- ===========================================================================
--
-- `handle_new_user()` (0006) names a new profile from `raw_user_meta_data ->
-- 'display_name'`, which the sign-up form sends. An OAuth identity sends no such
-- key: Supabase fills the metadata from the provider's own profile, where the
-- same fact is called `full_name` (and, for some providers, `name`). So a member
-- who signed up with Google would get a display name derived from their e-mail
-- prefix — `Dili` for `dili@example.org` — which is not what they are called and
-- is exactly the kind of invented identity the product refuses elsewhere.
--
-- This migration teaches the trigger the provider's spelling. It replaces one
-- existing function and nothing else: no table, column, policy, view or privilege
-- changes, and the profile of every existing member is untouched (the trigger
-- only ever runs on a new `auth.users` row).
--
-- Two details are deliberate:
--
--   * The provider's name is **clamped to the schema's own range** (2 to 60
--     characters, `profiles_display_name_length`). Google display names can be a
--     single character or longer than 60, and a check violation inside the trigger
--     aborts the whole registration — the member would see a generic database
--     error and have no way to fix it. A name too short to be one is discarded in
--     favour of the derived fallback; a long one is truncated.
--   * The provider's **picture is not imported**. `profiles.avatar_path` is a
--     relative object key inside the member's own folder, never a URL, so writing
--     Google's `avatar_url` there would violate the column's check and point at
--     somebody else's object. The member uploads a picture from settings, and the
--     profile says so by simply not having one.
--
-- Order of preference: what the member typed (`display_name`, the sign-up form),
-- then the provider's full name, then the provider's short name, then the derived
-- fallback that was already there.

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

  -- `display_name` is what the sign-up form sends. `full_name` / `name` are what
  -- an OAuth provider sends for the same thing (Google sets both). Reading all
  -- three is what makes one trigger serve both ways of arriving.
  submitted_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), '')
  );

  -- The column refuses anything outside 2..60 characters. Normalising here means
  -- a provider name can never abort a registration; it only ever decides what the
  -- profile starts as, and the member can change it in settings.
  if submitted_name is not null and char_length(submitted_name) < 2 then
    submitted_name := null;
  end if;
  submitted_name := left(submitted_name, 60);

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
      'friends', 'help', 'login', 'logout', 'me', 'members', 'new', 'not-found',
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
  -- step around collisions. This is the only place a username is generated.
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
  'Creates the profile for a new auth user. Uses the username the member chose (raw_user_meta_data.user_name) and refuses the registration when it is taken. The display name prefers what the member typed (display_name), then the OAuth provider''s full_name/name, clamped to the column''s 2..60 range. Only accounts created outside the sign-up form get a derived username.';
