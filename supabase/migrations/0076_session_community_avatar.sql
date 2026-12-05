-- 0076_session_community_avatar.sql
--
-- The meetup card shows the owning community's logo next to its name. The
-- listing view already carries `community_id`, `community_slug` and
-- `community_name`; this appends `community_avatar_path` so the card can draw
-- the same public avatar the sidebar and community header use.
--
-- View replacement rule kept: every existing column stays in place and the
-- new column is appended to the end.

create or replace view public.v_cowork_session_listing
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
  )) as is_interested,
  s.community_id,
  t.slug as community_slug,
  t.name as community_name,
  t.avatar_path as community_avatar_path
from public.cowork_sessions s
left join public.profiles hp on hp.id = s.host_id
left join public.tribes t on t.id = s.community_id;

comment on view public.v_cowork_session_listing is
  'Session listing with participant counts, seats left, the viewer''s own state, the meetup category and area, the host identity, the cover key, the viewer''s interest, the owning community and its avatar.';
