-- ===========================================================================
-- 0030 - IRL activity categories: the six plans the grid adds
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The "Find your people" grid draws ten plans. Four of them already existed as
-- session categories (outdoors, coffee, games, coworking); six did not:
--
--   * padel
--   * movie-night
--   * reading
--   * dance
--   * music
--   * trivia
--
-- A grid card has to join the same vocabulary as a scheduled meetup, otherwise
-- "Play trivia" would open a screen that promises something the events system
-- cannot store. This migration widens the two CHECK constraints that mirror the
-- product's `SESSION_CATEGORIES` list:
--
--   * `cowork_sessions_activity_category_valid` — a hosted meetup; and
--   * `irl_queue_entries_activity_valid` — a place in the IRL line.
--
-- It only widens them. No existing row is rewritten, no value is removed, and
-- the five categories that are no longer cards on the grid (study, creative,
-- community, food, wellness) stay valid because real meetups and lines use them.
--
-- Safety
-- ------
--   * No policy, grant, function or trigger is changed.
--   * No table is dropped, no row is inserted, and no data is backfilled.
--   * `src/lib/constants.ts` mirrors this list; change one and ship the other.
--
-- Apply after 0029:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

alter table public.cowork_sessions
  drop constraint if exists cowork_sessions_activity_category_valid;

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
      'wellness',
      'padel',
      'movie-night',
      'reading',
      'dance',
      'music',
      'trivia'
    )
  );

comment on column public.cowork_sessions.activity_category is
  'What kind of meetup this is: coworking, coffee, study, outdoors, games, creative, community, food, wellness, padel, movie-night, reading, dance, music or trivia.';

alter table public.irl_queue_entries
  drop constraint if exists irl_queue_entries_activity_valid;

alter table public.irl_queue_entries
  add constraint irl_queue_entries_activity_valid check (
    activity_category in (
      'coworking',
      'coffee',
      'study',
      'outdoors',
      'games',
      'creative',
      'community',
      'food',
      'wellness',
      'padel',
      'movie-night',
      'reading',
      'dance',
      'music',
      'trivia'
    )
  );
