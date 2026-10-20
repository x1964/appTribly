-- ===========================================================================
-- 0017 — Collaboration preferences generalised
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- `profiles.collaboration_goals` was a list of eight developer-only modes (pair
-- programming, code review, open source contribution, …). Tribly is now a
-- general interest-based product, so a member needs to be able to say they want
-- to learn something together, discuss books, play games, practise a sport or
-- share experiences — not only to write code.
--
-- The constraint is **widened**, never narrowed: every value it accepted before
-- is still accepted (the eight original values are all present below), so no
-- stored row is invalidated and no `update` is run. Members who picked a
-- developer option keep it; the UI renders it from the shared constant.
--
-- What it deliberately does not do
-- --------------------------------
--   * No column is dropped, no value removed, no row rewritten.
--   * No policy, privilege or grant is touched; the size cap
--     (`cardinality(collaboration_goals) <= 6`) is unchanged.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0016
--
-- Uses `drop constraint if exists`, so the file is safe to re-run.
-- ===========================================================================

alter table public.profiles
  drop constraint if exists profiles_collaboration_goals_valid;

alter table public.profiles
  add constraint profiles_collaboration_goals_valid
  check (collaboration_goals <@ array[
    -- Things to do together (general)
    'learn_together', 'explore_hobby', 'book_club', 'play_games',
    'practice_sport', 'exchange_recommendations', 'attend_activities',
    'create_together', 'volunteer_together', 'share_experiences',
    'meet_people', 'networking',
    -- Technical collaboration (the original eight, all kept)
    'pair_programming', 'code_review', 'build_together',
    'open_source_contribution', 'study_group', 'portfolio_feedback',
    'mentoring'
  ]::text[]);

comment on column public.profiles.collaboration_goals is
  'What the member is open to doing with others, from the general list in src/lib/constants.ts (widened in 0017 from developer-only modes). Nothing here is required to belong.';
