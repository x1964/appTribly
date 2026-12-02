-- ===========================================================================
-- 0061 — Database cleanup
--
--   1. Drops `zz_rls_probe`, a leftover manual RLS test table that is not part
--      of the schema (no migration creates it, nothing references it). Its two
--      policies also trip the auth-initplan lint.
--   2. Adds the missing covering index for `community_events.created_by`
--      (advisor lint 0001_unindexed_foreign_keys).
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, after 0060
-- ===========================================================================

drop table if exists public.zz_rls_probe;

create index if not exists community_events_created_by_idx
  on public.community_events (created_by);
