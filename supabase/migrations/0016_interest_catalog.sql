-- ===========================================================================
-- 0016 — The general interest catalogue, made authoritative
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- 0015 replaced a technology-only interest list with a wider general one. That
-- catalogue has since been replaced again, by the full general-interest list the
-- product now ships in `src/lib/constants.ts` (125 interests across 17 groups,
-- with technology as one group among many rather than the first one shown).
--
-- The database has to agree with the application, so this migration does two
-- things and nothing else:
--
--   1. `profiles_interests_valid` is widened to the **union** of the new
--      selectable catalogue and every value the database accepted before it
--      (the original twenty technology values from 0001 and the general values
--      added by 0015). Nothing already stored becomes invalid, nothing is
--      rewritten and no row is deleted: members who joined earlier keep exactly
--      the interests they picked, and the UI renders those legacy values through
--      `LEGACY_INTEREST_LABELS` instead of dropping them.
--   2. `tribes_category_valid` is widened to the categories the application now
--      offers, again as a superset of the previous sets, so existing communities
--      keep their category and the new interest groups have somewhere to go.
--
-- Discovery is deliberately untouched here beyond a defensive re-create: the
-- `shared_interest_count` / `shared_interest_list` helpers and the two views that
-- read them intersect lists of *any* text values, so the new catalogue works
-- through them without a change. They are re-created only so this file is safe
-- to apply whether or not 0015 has been applied yet — the definitions are
-- identical to 0015's, which are identical to 0011's plus the appended columns.
--
-- What it deliberately does not do
-- --------------------------------
--   * No column is dropped and no value is *removed* from a `check`. The
--     constraint only ever grows.
--   * No policy, privilege or grant is loosened. The helpers stay `security
--     definer` with `search_path = ''`; the views stay `security_invoker`, so
--     RLS still decides which rows come back.
--   * No second interest system: interests stay one `text[]` on `profiles`.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0015
--
-- The constraint swaps use `drop constraint if exists`, so the file is safe to
-- re-run.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The interest catalogue, widened to the new values plus every legacy value
-- ---------------------------------------------------------------------------
-- The first block is the selectable catalogue in src/lib/constants.ts; the
-- second is every value the constraint accepted before this migration, kept so
-- that existing rows stay valid. The completeness test in
-- tests/unit/discovery-rules.test.ts reads this file and fails if the selectable
-- catalogue and this constraint drift apart.

alter table public.profiles
  drop constraint if exists profiles_interests_valid;

alter table public.profiles
  add constraint profiles_interests_valid
  check (interests <@ array[
    -- Arts & Creativity
    'art', 'painting', 'sketching', 'drawing', 'graphic_design',
    'creativity', 'calligraphy', 'origami', 'photography',
    -- Crafts & Making
    'crafts', 'knitting', 'woodworking', 'pottery', 'diy_projects',
    '3d_printing',
    -- Books, Writing & Culture
    'reading', 'writing', 'culture', 'comic_books', 'anime_manga',
    'philosophy', 'history',
    -- Music & Performing Arts
    'music', 'singing', 'dancing', 'stand_up_comedy', 'magic_tricks',
    'juggling', 'cosplay',
    -- Sports & Physical Activities
    'swimming', 'running', 'gym', 'archery', 'golf', 'tennis', 'basketball',
    'soccer', 'volleyball', 'table_tennis', 'martial_arts', 'parkour',
    -- Outdoors & Adventure
    'hiking', 'rock_climbing', 'skiing', 'snowboarding', 'fishing', 'camping',
    'horseback_riding', 'scuba_diving', 'surfing', 'skydiving', 'paragliding',
    'sailing', 'horse_racing', 'urban_exploration',
    -- Food & Cooking
    'cooking', 'baking', 'veganism', 'coffee_roasting',
    -- Lifestyle & Wellness
    'yoga', 'meditation', 'mindfulness', 'personal_development', 'ambition',
    'tattoos', 'piercings', 'travel',
    -- Games & Entertainment
    'chess', 'gaming', 'board_games',
    -- Animals & Nature
    'pets', 'bird_watching', 'aquarium_keeping', 'beekeeping', 'gardening',
    'environmentalism',
    -- Science & Space
    'science', 'astronomy', 'astrology', 'space_exploration', 'psychology',
    'cognitive_science', 'mathematics', 'cryptography', 'stargazing',
    -- Learning & Intellectual Interests
    'learning', 'language_learning', 'sign_language', 'critical_thinking',
    'problem_solving', 'debating', 'conversation',
    -- Technology & Digital Interests
    'coding', 'software_engineering', 'web_development', 'mobile_development',
    'game_development', 'data_science', 'machine_learning', 'ai', 'blockchain',
    'cryptocurrency', 'virtual_reality', 'augmented_reality', 'robotics',
    'drones', 'iot', 'cloud_computing', 'cybersecurity', 'ui_ux_design',
    -- Business & Entrepreneurship
    'startups', 'entrepreneurship', 'digital_marketing', 'ecommerce',
    -- Media & Content Creation
    'youtube', 'content_creation', 'social_media', 'podcasting', 'blogging',
    'vlogging',
    -- Community & Social Impact
    'volunteering', 'community_building',
    -- Collecting & Hobbies
    'collecting_stamps', 'collecting_coins', 'antique_collecting',
    -- Legacy: the technology-only catalogue from 0001 (still stored on old rows)
    'backend_apis', 'frontend_ui', 'design_systems', 'devops',
    'cloud_infrastructure', 'databases', 'data_engineering', 'ai_applications',
    'open_source', 'developer_tools', 'product_management', 'freelancing',
    'technical_writing', 'security', 'testing_quality',
    -- Legacy: the general catalogue added by 0015
    'drawing_illustration', 'crafts_diy', 'fiction', 'poetry', 'book_clubs',
    'comics_manga', 'music_listening', 'playing_instruments', 'concerts',
    'music_production', 'movies', 'tv_series', 'anime', 'documentaries',
    'theatre', 'video_games', 'tabletop_rpg', 'esports', 'football', 'cycling',
    'gym_training', 'healthy_eating', 'backpacking', 'road_trips', 'languages',
    'local_exploring', 'coffee', 'restaurants_food', 'vegetarian_vegan',
    'photo_editing', 'film_photography', 'learning_new_skills', 'study_groups',
    'public_speaking', 'mentoring', 'space', 'physics', 'biology',
    'environment_science', 'nature', 'animals_pets', 'sustainability',
    'side_projects', 'marketing', 'investing', 'community_service',
    'animal_welfare', 'environmental_causes', 'fashion', 'home_decor',
    'collecting', 'self_improvement', 'cars'
  ]::text[]);

comment on column public.profiles.interests is
  'The member''s interests from the general catalogue in src/lib/constants.ts (widened in 0016). Legacy values from earlier catalogues remain valid because members already stored them; the database mirrors INTEREST_OPTIONS and discovery matches on these.';


-- ---------------------------------------------------------------------------
-- 2. The community categories, widened
-- ---------------------------------------------------------------------------
-- The technology categories from 0001 and the interest categories from 0015 are
-- kept verbatim, because communities already use them. The new groups add the
-- remainder: crafts, outdoors, media and collecting.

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
    'nature', 'entrepreneurship', 'volunteering', 'lifestyle',
    -- The groups this catalogue adds
    'crafts', 'outdoors', 'media', 'collecting'
  ));

comment on table public.tribes is
  'Interest-based communities. Public communities accept members instantly; private ones require approval. The category says which interest the community gathers around.';


-- ---------------------------------------------------------------------------
-- 3. Shared interests, re-created defensively
-- ---------------------------------------------------------------------------
-- Identical to 0015. Re-created here so this migration is self-contained: it is
-- safe whether or not 0015 has been applied. The same shape as
-- `shared_skill_count` (0001) — a `security definer` helper so two members'
-- interest lists can be intersected without either list being sent to the
-- client. The client receives a count and the names of the interests actually
-- shared, never the other member's full row of picks. The helpers intersect raw
-- text values, so the new catalogue needs no change here.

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
-- Re-created by *appending* columns only: `create or replace view` refuses a
-- column inserted earlier in the list (42P16), and appending keeps the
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
  'Discovery listing: public profiles only, with the shared-interest count and the names of the interests actually shared (the primary relevance signal), the shared-skill / shared-goal counts, and the viewer''s friendship state.';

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
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author and where they stand with them + how many interests the viewer shares with the author.';
