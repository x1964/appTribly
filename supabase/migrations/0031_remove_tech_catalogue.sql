-- ===========================================================================
-- 0031 -- Remove the technology-only product surface
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Tribly started as a professional technology network: members carried a
-- developer role, years of experience, GitHub and portfolio links, and a list of
-- skills picked from `public.skills` (C#, React, Kubernetes...). Every tag
-- system in the product -- community tags, session topics, post topics, project
-- technology tags -- was validated against that one programming catalogue.
--
-- The product is now interest-first: members pick hobbies and causes, and the
-- vocabulary is `profiles.interests`. The technology catalogue is the old idea,
-- so this migration removes it completely rather than leaving a second
-- vocabulary half-wired:
--
--   1. the tag columns are dropped from `tribes`, `cowork_sessions`, `posts` and
--      `tribe_projects` (the fields had no meaning without the catalogue);
--   2. the professional profile columns are dropped (`primary_role`,
--      `experience_level`, `github_url`, `portfolio_url`);
--   3. the `skills` catalogue and the `profile_skills` join are dropped, along
--      with the functions and triggers that only existed to serve them;
--   4. the technology group is removed from the interest catalogue and its
--      stored values are stripped from members' interest lists, and the four
--      developer-only collaboration goals are stripped the same way;
--   5. every read model that exposed the removed columns is rebuilt without
--      them.
--
-- What it deliberately does not do
-- --------------------------------
--   * No policy, privilege or grant is loosened. The rebuilt views are
--     `security_invoker`, are re-granted to `authenticated` only, and are
--     revoked from `anon` exactly as before.
--   * Community categories are *not* rewritten. A community that already called
--     itself "Frontend" keeps its stored category; the application simply stops
--     offering the technology categories to new communities and renders a legacy
--     label for the old ones (see `LEGACY_TRIBE_CATEGORY_LABELS` in
--     `src/lib/constants.ts`). Rewriting a stored category would be inventing a
--     fact about somebody else's community.
--   * Nothing about interests, friendships, circles, sessions, the IRL line, the
--     connection game or the feed's visibility rules changes.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0030
--
-- The file drops before it creates, so it is not re-runnable: run it once.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Read models that selected the removed columns
-- ---------------------------------------------------------------------------
-- `create or replace view` cannot drop a column (`42P16`), so these have to be
-- dropped and rebuilt. They are re-created in section 6, with their comments and
-- grants, so nothing is left unreadable.

drop view if exists public.v_post_topic_counts;
drop view if exists public.v_post_comments;
drop view if exists public.v_post_feed;
drop view if exists public.v_friend_list;
drop view if exists public.v_direct_conversation_list;
drop view if exists public.v_profile_discovery;
drop view if exists public.v_profile_detail;
drop view if exists public.v_tribe_member_list;
drop view if exists public.v_session_participant_list;
drop view if exists public.v_tribe_project_list;
drop view if exists public.v_tribe_listing;
drop view if exists public.v_cowork_session_listing;


-- ---------------------------------------------------------------------------
-- 2. Tag validation: triggers, then the functions they call
-- ---------------------------------------------------------------------------

drop trigger if exists tribes_validate_tags on public.tribes;
drop trigger if exists cowork_sessions_validate_tags on public.cowork_sessions;
drop trigger if exists posts_validate_topic_tags on public.posts;
drop trigger if exists tribe_projects_validate_tech_tags on public.tribe_projects;

drop function if exists public.validate_tribe_tags();
drop function if exists public.validate_session_topic_tags();
drop function if exists public.validate_post_topic_tags();
drop function if exists public.validate_project_tech_tags();


-- ---------------------------------------------------------------------------
-- 3. Skill helpers
-- ---------------------------------------------------------------------------

drop function if exists public.viewer_skill_tag_matches(text[]);
drop function if exists public.shared_skill_count(uuid, uuid);
drop function if exists public.set_profile_skills(uuid[]);


-- ---------------------------------------------------------------------------
-- 4. The columns
-- ---------------------------------------------------------------------------
-- Dropping a column also drops every index, constraint and column-level grant
-- that named it, so there is nothing else to unpick.

alter table public.tribes
  drop column if exists tags;

alter table public.cowork_sessions
  drop column if exists topic_tags;

alter table public.posts
  drop column if exists topic_tags;

alter table public.tribe_projects
  drop column if exists tech_tags,
  drop column if exists repo_url;

alter table public.profiles
  drop column if exists primary_role,
  drop column if exists experience_level,
  drop column if exists github_url,
  drop column if exists portfolio_url;


-- ---------------------------------------------------------------------------
-- 5. The skill catalogue itself
-- ---------------------------------------------------------------------------
-- `profile_skills` goes first: it is the only table that references `skills`.

drop table if exists public.profile_skills;
drop table if exists public.skills;


-- ---------------------------------------------------------------------------
-- 6. The interest catalogue, without the technology group
-- ---------------------------------------------------------------------------
-- Stored technology values are removed from members' lists first, otherwise the
-- narrowed constraint below would reject the rows it is meant to protect. Every
-- non-technology value -- including the legacy values from 0015 -- stays valid,
-- so a member's hobbies are never touched.

update public.profiles
set interests = coalesce(
  (
    select array_agg(value order by value)
    from unnest(interests) as value
    where value <> all (array[
      -- The technology group this migration retires
      'coding', 'software_engineering', 'web_development', 'mobile_development',
      'game_development', 'data_science', 'machine_learning', 'ai', 'blockchain',
      'cryptocurrency', 'virtual_reality', 'augmented_reality', 'robotics',
      'drones', 'iot', 'cloud_computing', 'cybersecurity', 'ui_ux_design',
      -- The technology-only catalogue from 0001
      'backend_apis', 'frontend_ui', 'design_systems', 'devops',
      'cloud_infrastructure', 'databases', 'data_engineering', 'ai_applications',
      'open_source', 'developer_tools', 'product_management', 'freelancing',
      'technical_writing', 'security', 'testing_quality'
    ]::text[])
  ),
  '{}'::text[]
)
where interests && array[
  'coding', 'software_engineering', 'web_development', 'mobile_development',
  'game_development', 'data_science', 'machine_learning', 'ai', 'blockchain',
  'cryptocurrency', 'virtual_reality', 'augmented_reality', 'robotics',
  'drones', 'iot', 'cloud_computing', 'cybersecurity', 'ui_ux_design',
  'backend_apis', 'frontend_ui', 'design_systems', 'devops',
  'cloud_infrastructure', 'databases', 'data_engineering', 'ai_applications',
  'open_source', 'developer_tools', 'product_management', 'freelancing',
  'technical_writing', 'security', 'testing_quality'
]::text[];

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
    -- Business & Entrepreneurship
    'startups', 'entrepreneurship', 'digital_marketing', 'ecommerce',
    -- Media & Content Creation
    'youtube', 'content_creation', 'social_media', 'podcasting', 'blogging',
    'vlogging',
    -- Community & Social Impact
    'volunteering', 'community_building',
    -- Collecting & Hobbies
    'collecting_stamps', 'collecting_coins', 'antique_collecting',
    -- Legacy: the general catalogue added by 0015 (still stored on old rows)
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
  'The member''s interests from the general catalogue in src/lib/constants.ts. The technology group was removed in 0031; legacy values from earlier catalogues remain valid because members already stored them. The database mirrors INTEREST_OPTIONS and discovery matches on these.';

-- Community categories are *not* narrowed by this migration: a community created
-- before 0031 keeps its stored category and the interface renders the legacy
-- label for it. The constraint is re-declared here unchanged so the values the
-- database accepts sit next to the catalogue they mirror, and so nothing silently
-- starts rejecting an old community's category.

alter table public.tribes
  drop constraint if exists tribes_category_valid;

alter table public.tribes
  add constraint tribes_category_valid
  check (category in (
    -- The selectable categories in src/lib/constants.ts
    'art', 'books', 'music', 'movies', 'gaming', 'sports', 'fitness', 'travel',
    'food', 'photography', 'education', 'science', 'nature',
    'entrepreneurship', 'volunteering', 'lifestyle', 'crafts', 'outdoors',
    'media', 'collecting',
    -- Legacy technology categories: legacy communities still store them, and
    -- LEGACY_TRIBE_CATEGORY_LABELS is what the interface draws for one
    'frontend', 'backend', 'full_stack', 'ai_ml', 'design', 'devops', 'mobile',
    'data', 'open_source', 'freelancing', 'indie_hacking', 'career', 'technology'
  ));

comment on column public.tribes.category is
  'The interest a community gathers around. New communities pick from TRIBE_CATEGORIES in src/lib/constants.ts; the technology values are legacy and remain accepted so an older community keeps its stored category.';

-- The four developer-only collaboration goals go with the rest of the technical
-- surface. Study groups, mentoring, building together and networking stay: they
-- describe a general activity, not a technology habit.

update public.profiles
set collaboration_goals = coalesce(
  (
    select array_agg(value order by value)
    from unnest(collaboration_goals) as value
    where value <> all (array[
      'pair_programming', 'code_review', 'open_source_contribution',
      'portfolio_feedback'
    ]::text[])
  ),
  '{}'::text[]
)
where collaboration_goals && array[
  'pair_programming', 'code_review', 'open_source_contribution',
  'portfolio_feedback'
]::text[];

alter table public.profiles
  drop constraint if exists profiles_collaboration_goals_valid;

alter table public.profiles
  add constraint profiles_collaboration_goals_valid
  check (collaboration_goals <@ array[
    'learn_together', 'explore_hobby', 'book_club', 'play_games',
    'practice_sport', 'exchange_recommendations', 'attend_activities',
    'create_together', 'volunteer_together', 'share_experiences',
    'meet_people', 'networking', 'study_group', 'build_together', 'mentoring'
  ]::text[]);

comment on column public.profiles.collaboration_goals is
  'What the member is open to doing with others, from the general list in src/lib/constants.ts. The developer-only modes were removed in 0031. Nothing here is required to belong.';

comment on column public.profiles.occupation is
  'What the member does, e.g. "Teacher". Shown beside their name on the profile; mirrors ACCOUNT_OCCUPATION_MAX (80) in src/features/profiles/rules.ts.';


-- ---------------------------------------------------------------------------
-- 7. The read models, rebuilt without the removed columns
-- ---------------------------------------------------------------------------
-- Each is created fresh, then granted to `authenticated` and revoked from
-- `anon`, because a dropped view loses the privileges it had.

create view public.v_profile_discovery
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.created_at,
  p.updated_at,
  public.shared_goal_count(auth.uid(), p.id) as shared_goals,
  p.avatar_path,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.shared_interest_count(auth.uid(), p.id) as shared_interests,
  public.shared_interest_list(auth.uid(), p.id) as shared_interest_values
from public.profiles p
where p.profile_visibility = 'public'
  and p.id <> coalesce(auth.uid(), p.id);

comment on view public.v_profile_discovery is
  'Discovery listing: public profiles only, with the shared-interest count and the names of the interests actually shared (the primary relevance signal), the shared-goal count, and the viewer''s friendship state.';

create view public.v_profile_detail
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  p.avatar_path,
  public.is_following(auth.uid(), p.id) as is_followed_by_viewer,
  public.follower_count(p.id) as follower_count,
  public.following_count(p.id) as following_count,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.friend_count(p.id) as friend_count,
  p.occupation,
  p.country,
  p.birth_date
from public.profiles p;

comment on view public.v_profile_detail is
  'Profile page and editor read model. Visibility is decided by RLS on public.profiles; the follow and friendship columns describe the viewer''s own relationship to the profile, taken from auth.uid(). occupation, country and birth_date back the account editor and the identity line; birth_date is reduced to a zodiac sign before it is drawn, never rendered raw.';

create view public.v_post_feed
with (security_invoker = true)
as
select
  p.id,
  p.author_id,
  p.tribe_id,
  p.content,
  p.created_at,
  p.updated_at,
  (p.updated_at > p.created_at) as is_edited,
  ap.username as author_username,
  ap.display_name as author_display_name,
  ap.city as author_city,
  t.slug as tribe_slug,
  t.name as tribe_name,
  public.post_like_count(p.id) as like_count,
  public.post_comment_count(p.id) as comment_count,
  public.post_is_liked_by(p.id, auth.uid()) as is_liked,
  public.post_is_bookmarked_by(p.id, auth.uid()) as is_bookmarked,
  (p.author_id = auth.uid()) as is_author,
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe,
  ap.avatar_path as author_avatar_path,
  p.focus_duration_minutes,
  public.is_following(auth.uid(), p.author_id) as is_followed_author,
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status,
  public.shared_interest_count(auth.uid(), p.author_id) as author_shared_interests,
  ap.country as author_country,
  coalesce(img.image_ids, '{}'::uuid[]) as image_ids,
  coalesce(img.image_paths, '{}'::text[]) as image_paths
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id
left join lateral (
  select
    array_agg(pi.id order by pi.position, pi.created_at) as image_ids,
    array_agg(pi.object_path order by pi.position, pi.created_at) as image_paths
  from public.post_images pi
  where pi.post_id = p.id
) img on true;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author and where they stand with them + how many interests the viewer shares with the author + the author''s country code for the place-scoped feed views + the pictures attached to the post.';

create view public.v_post_comments
with (security_invoker = true)
as
select
  c.id,
  c.post_id,
  c.author_id,
  c.content,
  c.created_at,
  cp.username as author_username,
  cp.display_name as author_display_name,
  (c.author_id = auth.uid()) as is_author,
  cp.avatar_path as author_avatar_path
from public.post_comments c
join public.profiles cp on cp.id = c.author_id;

comment on view public.v_post_comments is
  'Comment list for a post. Inner join on profiles keeps step with profile visibility and blocks.';

create view public.v_friend_list
with (security_invoker = true)
as
select
  f.id as friendship_id,
  f.status,
  f.created_at,
  f.responded_at,
  (f.requester_id = auth.uid()) as is_outgoing,
  other.id as member_id,
  other.username,
  other.display_name,
  other.city,
  other.bio,
  other.avatar_path,
  public.friendship_status(auth.uid(), other.id) as friendship_status,
  public.friend_count(other.id) as friend_count
from public.friendships f
join public.profiles other
  on other.id = case
    when f.requester_id = auth.uid() then f.addressee_id
    else f.requester_id
  end;

comment on view public.v_friend_list is
  'The caller''s own friendships, one row per friendship with the other member''s summary: status pending is a request (is_outgoing says which way), status accepted is a friend. Never returns a friendship the caller is not part of.';

create view public.v_direct_conversation_list
with (security_invoker = true)
as
select
  c.id,
  c.created_at,
  case
    when c.member_a = auth.uid() then c.member_b
    else c.member_a
  end as other_id,
  other.username as other_username,
  other.display_name as other_display_name,
  other.avatar_path as other_avatar_path,
  lm.id as last_message_id,
  lm.body as last_message_body,
  lm.sender_id as last_message_sender_id,
  lm.created_at as last_message_at,
  coalesce(unread.unread_count, 0)::integer as unread_count,
  public.direct_conversation_can_send(c.id) as can_send
from public.direct_conversations c
left join public.profiles other
  on other.id = case
    when c.member_a = auth.uid() then c.member_b
    else c.member_a
  end
left join lateral (
  select m.id, m.body, m.sender_id, m.created_at
  from public.direct_messages m
  where m.conversation_id = c.id
  order by m.created_at desc, m.id desc
  limit 1
) lm on true
left join lateral (
  select count(*)::integer as unread_count
  from public.direct_messages m
  where m.conversation_id = c.id
    and m.sender_id <> auth.uid()
    and m.created_at > case
      when c.member_a = auth.uid() then c.a_last_read_at
      else c.b_last_read_at
    end
) unread on true
where c.member_a = auth.uid() or c.member_b = auth.uid();

comment on view public.v_direct_conversation_list is
  'The caller''s direct conversations, seen from their side: the other participant, the newest message (if any), the real unread count, and whether the caller may still send. Never returns a conversation the caller is not in.';

create view public.v_tribe_listing
with (security_invoker = true)
as
select
  t.id,
  t.slug,
  t.name,
  t.description,
  t.category,
  t.visibility,
  t.owner_id,
  t.created_at,
  t.updated_at,
  public.tribe_active_member_count(t.id) as member_count,
  public.tribe_pending_request_count(t.id) as pending_request_count,
  m.role as viewer_role,
  m.status as viewer_status,
  (t.owner_id = auth.uid()) as is_owner,
  op.username as owner_username,
  op.display_name as owner_display_name,
  public.tribe_message_count(t.id) as message_count,
  public.tribe_last_message_at(t.id) as last_message_at
from public.tribes t
left join public.tribe_memberships m
  on m.tribe_id = t.id and m.user_id = auth.uid()
left join public.profiles op on op.id = t.owner_id;

comment on view public.v_tribe_listing is
  'Tribe directory read model: membership state, member count, pending requests and real chat activity for the viewer.';

create view public.v_cowork_session_listing
with (security_invoker = true)
as
select
  s.id,
  s.host_id,
  s.title,
  s.description,
  s.starts_at,
  s.duration_minutes,
  s.format,
  s.location_text,
  s.capacity,
  s.status,
  s.created_at,
  s.updated_at,
  public.session_participant_count(s.id) as joined_count,
  greatest(s.capacity - public.session_participant_count(s.id), 0) as available_places,
  (s.host_id = auth.uid()) as is_host,
  (exists (
    select 1 from public.session_participants p
    where p.session_id = s.id and p.user_id = auth.uid()
  )) as is_joined,
  hp.username as host_username,
  hp.display_name as host_display_name,
  s.activity_category,
  s.city,
  hp.avatar_path as host_avatar_path,
  s.cover_key,
  public.session_interest_count(s.id) as interested_count,
  (exists (
    select 1 from public.session_interests i
    where i.session_id = s.id and i.user_id = auth.uid()
  )) as is_interested
from public.cowork_sessions s
left join public.profiles hp on hp.id = s.host_id;

comment on view public.v_cowork_session_listing is
  'Session listing with participant counts, seats left, the viewer''s own state, the meetup category and area, the host identity, the cover key and the viewer''s interest.';

create view public.v_tribe_member_list
with (security_invoker = true)
as
select
  m.tribe_id,
  m.user_id,
  m.role,
  m.status,
  m.joined_at,
  p.username,
  p.display_name,
  p.city,
  p.avatar_path
from public.tribe_memberships m
join public.profiles p on p.id = m.user_id;

comment on view public.v_tribe_member_list is
  'Tribe member list for the tribe page; pending requests are only visible to moderators.';

create view public.v_session_participant_list
with (security_invoker = true)
as
select
  sp.session_id,
  sp.user_id,
  sp.joined_at,
  p.username,
  p.display_name,
  p.avatar_path
from public.session_participants sp
join public.profiles p on p.id = sp.user_id;

comment on view public.v_session_participant_list is
  'Session participants for the session page; visible to the host and joined participants only.';

create view public.v_tribe_project_list
with (security_invoker = true)
as
select
  p.id,
  p.tribe_id,
  p.title,
  p.summary,
  p.status,
  p.owner_id,
  p.created_by,
  p.created_at,
  p.updated_at,
  op.username as owner_username,
  op.display_name as owner_display_name,
  op.avatar_path as owner_avatar_path,
  (p.owner_id = auth.uid()) as is_owner
from public.tribe_projects p
left join public.profiles op on op.id = p.owner_id;

comment on view public.v_tribe_project_list is
  'Projects of a tribe with the owner resolved; RLS on tribe_projects decides which rows exist for the viewer.';


-- ---------------------------------------------------------------------------
-- 8. Privileges
-- ---------------------------------------------------------------------------
-- Same shape as 0001/0003: members read the read models, `anon` reads none.

grant select on public.v_profile_discovery to authenticated;
grant select on public.v_profile_detail to authenticated;
grant select on public.v_post_feed to authenticated;
grant select on public.v_post_comments to authenticated;
grant select on public.v_friend_list to authenticated;
grant select on public.v_direct_conversation_list to authenticated;
grant select on public.v_tribe_listing to authenticated;
grant select on public.v_cowork_session_listing to authenticated;
grant select on public.v_tribe_member_list to authenticated;
grant select on public.v_session_participant_list to authenticated;
grant select on public.v_tribe_project_list to authenticated;

revoke all on public.v_profile_discovery from anon;
revoke all on public.v_profile_detail from anon;
revoke all on public.v_post_feed from anon;
revoke all on public.v_post_comments from anon;
revoke all on public.v_friend_list from anon;
revoke all on public.v_direct_conversation_list from anon;
revoke all on public.v_tribe_listing from anon;
revoke all on public.v_cowork_session_listing from anon;
revoke all on public.v_tribe_member_list from anon;
revoke all on public.v_session_participant_list from anon;
revoke all on public.v_tribe_project_list from anon;
