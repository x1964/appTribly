-- ===========================================================================
-- 0050 - A real, public member count for the marketing page
-- ===========================================================================
--
-- Why a function and not a plain select
-- -------------------------------------
-- The landing page is public: an anonymous visitor must be able to read one
-- number, and nothing else. `public.profiles` is protected by RLS, so a select
-- from the anon role would return only the rows that role may see — not the
-- platform's real size — and adding a policy to make every profile readable
-- would be a serious disclosure. A `security definer` function returns exactly
-- one aggregate and no rows, so the count is real and no member is exposed.
--
-- What is counted
-- ---------------
-- A *member*, not an account: a profile row whose `onboarding_completed_at` is
-- set. That column is written by `saveProfileAction` only when the onboarding
-- checklist is complete (see src/features/profiles/actions.ts), so a half
-- finished sign-up is not counted as a person on the platform. The wording in
-- the UI says exactly this ("people have set up their profile"); it does not
-- claim a "registered accounts" total the product would have no honest way to
-- describe.
--
-- Visibility is deliberately not part of the filter. The result is an aggregate
-- over all completed profiles, including private ones: it reveals platform size,
-- never an identity, a profile field or a per-visibility breakdown. A count over
-- only `public` profiles would understate the platform while pretending to be
-- its size.
--
-- Permissions
-- -----------
-- `anon` and `authenticated` may execute it; nobody else. It takes no arguments,
-- so there is nothing to tamper with: a caller cannot ask for a different slice
-- of the table, and the number cannot be written by any client.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0049
-- ===========================================================================

create or replace function public.platform_member_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)
  from public.profiles p
  where p.onboarding_completed_at is not null;
$$;

comment on function public.platform_member_count() is
  'Public aggregate: the number of profiles whose onboarding is complete. Returns one bigint and no member rows; safe for the anonymous landing page.';

revoke execute on function public.platform_member_count() from public;
grant execute on function public.platform_member_count() to anon, authenticated;
