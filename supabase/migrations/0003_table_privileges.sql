-- ===========================================================================
-- 0003 — Explicit table privileges for the `authenticated` role
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `0001_initial_schema.sql` enables RLS on every table and writes the policies,
-- but never GRANTs table privileges to `authenticated`. It relied on Supabase's
-- project default privileges:
--
--   alter default privileges in schema public
--     grant all on tables to anon, authenticated, service_role;
--
-- Those defaults are not guaranteed. On a project that does not have them, RLS
-- is never even reached: Postgres checks privileges *before* policies, so a
-- signed-in member gets
--
--   ERROR: permission denied for table profiles   (SQLSTATE 42501)
--
-- for every table, and because the views are `security_invoker` the caller also
-- needs privileges on the underlying tables, so the views fail too.
--
-- The symptom is a signed-in member who can authenticate but cannot load their
-- own profile. This migration makes the required privileges explicit so the
-- schema is correct with or without project-level defaults.
--
-- The rule applied below is deliberately narrow: grant exactly the privileges
-- for which a policy exists in 0001, and nothing more. Where a mutation is meant
-- to be impossible, the privilege is revoked rather than merely left unpoliced.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, after 0001 and 0002
--
-- `grant` is idempotent, so re-running this file is harmless.
-- ===========================================================================

grant usage on schema public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
-- Mirrors the policy set of 0001 one table at a time.

-- profiles: select (policy-filtered), insert and update (own row only).
grant select, insert, update on public.profiles to authenticated;

-- skills: read-only catalogue.
grant select on public.skills to authenticated;

-- profile_skills: read when the profile is readable; own rows insert/delete.
grant select, insert, delete on public.profile_skills to authenticated;

-- tribes: owner-only writes, membership-aware reads.
grant select, insert, update, delete on public.tribes to authenticated;

-- tribe_memberships: self-service join/leave. Note the *absence* of update:
-- role and status changes only happen inside the security definer functions.
grant select, insert, delete on public.tribe_memberships to authenticated;

-- cowork_sessions: host-only writes.
grant select, insert, update, delete on public.cowork_sessions to authenticated;

-- session_participants: read-only. Participation is written exclusively by
-- join_cowork_session() / leave_cowork_session(), which are security definer.
grant select on public.session_participants to authenticated;

-- session_meeting_links: host-only writes; reads restricted to host + joined.
grant select, insert, update, delete on public.session_meeting_links to authenticated;

-- user_blocks: a member manages only their own blocks.
grant select, insert, delete on public.user_blocks to authenticated;

-- user_reports: append-only. A report is never edited or deleted by a member.
grant select, insert on public.user_reports to authenticated;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
-- Also granted in 0001. Repeated here so that applying this file alone is
-- enough to repair a database missing its default privileges. `security_invoker`
-- views additionally require the caller to hold privileges on the base tables,
-- which the grants above supply.
grant select on public.v_profile_discovery to authenticated;
grant select on public.v_profile_detail to authenticated;
grant select on public.v_tribe_listing to authenticated;
grant select on public.v_cowork_session_listing to authenticated;
grant select on public.v_tribe_member_list to authenticated;
grant select on public.v_session_participant_list to authenticated;

-- ---------------------------------------------------------------------------
-- Defence in depth
-- ---------------------------------------------------------------------------
-- 1. The anonymous role needs nothing at all: every policy in 0001 targets
--    `authenticated`, and the landing page does not read the database. Revoking
--    explicitly means a future permissive policy cannot quietly expose data to
--    signed-out visitors.
revoke all on public.profiles from anon;
revoke all on public.skills from anon;
revoke all on public.profile_skills from anon;
revoke all on public.tribes from anon;
revoke all on public.tribe_memberships from anon;
revoke all on public.cowork_sessions from anon;
revoke all on public.session_participants from anon;
revoke all on public.session_meeting_links from anon;
revoke all on public.user_blocks from anon;
revoke all on public.user_reports from anon;
revoke all on public.v_profile_discovery from anon;
revoke all on public.v_profile_detail from anon;
revoke all on public.v_tribe_listing from anon;
revoke all on public.v_cowork_session_listing from anon;
revoke all on public.v_tribe_member_list from anon;
revoke all on public.v_session_participant_list from anon;

-- 2. Re-state the write paths that must stay closed even for a signed-in member.
--    RLS already denies these; withholding the privilege makes the intent
--    explicit and stops an accidental future grant from opening them.
revoke insert, update, delete on public.session_participants from authenticated;
revoke update, delete on public.user_reports from authenticated;
revoke update on public.tribe_memberships from authenticated;
