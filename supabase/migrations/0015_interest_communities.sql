-- ===========================================================================
-- 0015 — Interest-first discovery: the wider catalogue, shared interests,
--        and communities that carry an interest category
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Tribly is being repositioned from a technology-professional network into an
-- interest-based social discovery and community platform. Three database facts
-- have to change for that to be true rather than a copy change:
--
--   1. `profiles.interests` was a list of twenty technology values. It is now a
--      general catalogue (technology is one group among seventeen). Members have
--      already selected the old values, so the constraint is *widened* — it is
--      never narrowed, and nothing already stored is invalidated.
--   2. Discovery ranked by shared *skills* and shared *collaboration goals*.
--      Shared **interests** are now the primary signal, so a
--      `shared_interest_count` / `shared_interest_list` pair is added beside the
--      existing helpers, and `v_profile_discovery` carries them.
--   3. A community (tribe) has a category, and the categories were technology
--      ones. The list is widened the same way, so a photography, book, football
--      or travel community is expressible — while every community that already
--      exists keeps the category it has.
--
-- What it deliberately does not do
-- --------------------------------
--   * No column is dropped, no value is removed from a `check`, and no existing
--     row is rewritten. The migration only widens what may be stored and adds
--     two read helpers.
--   * No new table and no new relationship. Interests stay a `text[]` on the same
--     row, matched by the same kind of `security definer` helper the skills and
--     goals already use — one interest system, not a second one beside it.
--   * No policy, privilege or grant is loosened. The helpers are `security
--     definer` only so that two members' lists can be intersected without
--     exposing the lists themselves; the views that call them are
--     `security_invoker`, so RLS still decides which rows come back.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0014
--
-- The constraint swaps use `drop constraint if exists` and the guarded blocks in
-- earlier migrations make the surrounding file safe to re-run.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The interest catalogue, widened
-- ---------------------------------------------------------------------------
-- Every value the database accepted before is still here; the new values are the
-- general interests added by this change. `profiles_interests_size` (at most 12
-- per profile) is untouched.

alter table public.profiles
  drop constraint if exists profiles_interests_valid;

alter table public.profiles
  add constraint profiles_interests_valid
  check (interests <@ array[
    -- Technology & innovation (the original list, unchanged)
    'web_development', 'mobile_development', 'backend_apis', 'frontend_ui',
    'design_systems', 'devops', 'cloud_infrastructure', 'databases',
    'data_engineering', 'machine_learning', 'ai_applications', 'open_source',
    'developer_tools', 'security', 'testing_quality', 'game_development',
    -- Art & creativity
    'drawing_illustration', 'painting', 'graphic_design', 'ui_ux_design',
    'writing', 'crafts_diy',
    -- Books & reading
    'reading', 'fiction', 'poetry', 'book_clubs', 'comics_manga',
    -- Music
    'music_listening', 'playing_instruments', 'singing', 'concerts',
    'music_production',
    -- Movies & entertainment
    'movies', 'tv_series', 'anime', 'documentaries', 'theatre',
    -- Gaming
    'video_games', 'board_games', 'tabletop_rpg', 'esports',
    -- Sports
    'football', 'basketball', 'running', 'cycling', 'tennis', 'swimming',
    'martial_arts',
    -- Fitness & wellness
    'gym_training', 'yoga', 'hiking', 'meditation', 'healthy_eating',
    -- Travel & exploration
    'travel', 'backpacking', 'road_trips', 'languages', 'local_exploring',
    -- Food & cooking
    'cooking', 'baking', 'coffee', 'restaurants_food', 'vegetarian_vegan',
    -- Photography
    'photography', 'photo_editing', 'film_photography',
    -- Education & learning
    'learning_new_skills', 'study_groups', 'history', 'philosophy',
    'public_speaking', 'technical_writing', 'mentoring',
    -- Science
    'science', 'space', 'physics', 'biology', 'psychology',
    'environment_science',
    -- Nature & outdoors
    'nature', 'gardening', 'animals_pets', 'sustainability', 'camping',
    -- Entrepreneurship & business
    'startups', 'side_projects', 'product_management', 'freelancing',
    'marketing', 'investing',
    -- Volunteering & causes
    'volunteering', 'community_service', 'animal_welfare',
    'environmental_causes',
    -- Lifestyle & hobbies
    'fashion', 'home_decor', 'collecting', 'self_improvement', 'mindfulness',
    'cars'
  ]::text[]);

comment on column public.profiles.interests is
  'The member''s interests from the general catalogue in src/lib/constants.ts. Widened in 0015 from a technology-only list to interests across everyday life; the database mirrors INTEREST_OPTIONS, and discovery matches on these.';


-- ---------------------------------------------------------------------------
-- 2. The community categories, widened
-- ---------------------------------------------------------------------------
-- The original twelve technology categories are kept verbatim, because
-- communities already use them. The rest are the interest categories a new
-- community can be created in.

alter table public.tribes
  drop constraint if exists tribes_category_valid;

alter table public.tribes
  add constraint tribes_category_valid
  check (category in (
    -- Technology (the original list, unchanged)
    'frontend', 'backend', 'full_stack', 'ai_ml', 'design', 'devops',
    'mobile', 'data', 'open_source', 'freelancing', 'indie_hacking', 'career',
    -- Interests beyond technology
    'technology', 'art', 'books', 'music', 'movies', 'gaming', 'sports',
    'fitness', 'travel', 'food', 'photography', 'education', 'science',
    'nature', 'entrepreneurship', 'volunteering', 'lifestyle'
  ));

comment on table public.tribes is
  'Interest-based communities. Public communities accept members instantly; private ones require approval. The category says which interest the community gathers around.';


-- ---------------------------------------------------------------------------
-- 3. Shared interests, derived in one place
-- ---------------------------------------------------------------------------
-- The same shape as `shared_skill_count` / `shared_goal_count` (0001): a
-- `security definer` helper so two members' interest lists can be intersected
-- without either list being sent to the client. The client receives a count and
-- the names of the interests actually shared, never the other member's full row
-- of picks.

create or replace function public.shared_interest_count(viewer uuid, other uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(cardinality((
    select array(
      select unnest(v.interests) intersect select unnest(o.interests)
    )
    from public.profiles v, public.profiles o
    where v.id = viewer and o.id = other
  )), 0);
$$;

create or replace function public.shared_interest_list(viewer uuid, other uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select array(
      select unnest(v.interests) intersect select unnest(o.interests)
    )
    from public.profiles v, public.profiles o
    where v.id = viewer and o.id = other
  ), '{}'::text[]);
$$;

comment on function public.shared_interest_count(uuid, uuid) is
  'How many interests two members have in common. The primary relevance signal in discovery.';

grant execute on function public.shared_interest_count(uuid, uuid) to authenticated;
grant execute on function public.shared_interest_list(uuid, uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 4. Read models
-- ---------------------------------------------------------------------------
-- Both views are replaced by *appending* columns only: `create or replace view`
-- refuses a column inserted earlier in the list (42P16), and appending keeps the
-- privileges from the grants in 0001/0003. Each definition repeats the previous
-- one in full so the append is visible in the diff.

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
  public.shared_goal_count(auth.uid(), p.id) as shared_goals,
  p.avatar_path,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.shared_interest_count(auth.uid(), p.id) as shared_interests,
  public.shared_interest_list(auth.uid(), p.id) as shared_interest_values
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
  'Discovery listing: public profiles only, with the shared-interest count and the names of the interests actually shared (the primary relevance signal, 0015), the shared-skill / shared-goal counts, and the viewer''s friendship state.';

create or replace view public.v_post_feed
with (security_invoker = true)
as
select
  p.id,
  p.author_id,
  p.tribe_id,
  p.content,
  p.topic_tags,
  p.created_at,
  p.updated_at,
  (p.updated_at > p.created_at) as is_edited,
  ap.username as author_username,
  ap.display_name as author_display_name,
  ap.primary_role as author_primary_role,
  ap.experience_level as author_experience_level,
  ap.city as author_city,
  t.slug as tribe_slug,
  t.name as tribe_name,
  public.post_like_count(p.id) as like_count,
  public.post_comment_count(p.id) as comment_count,
  public.post_is_liked_by(p.id, auth.uid()) as is_liked,
  public.post_is_bookmarked_by(p.id, auth.uid()) as is_bookmarked,
  (p.author_id = auth.uid()) as is_author,
  public.viewer_skill_tag_matches(p.topic_tags) as tag_matches,
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe,
  ap.avatar_path as author_avatar_path,
  p.focus_duration_minutes,
  public.is_following(auth.uid(), p.author_id) as is_followed_author,
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status,
  public.shared_interest_count(auth.uid(), p.author_id) as author_shared_interests
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author and where they stand with them + how many interests the viewer shares with the author (0015).';
