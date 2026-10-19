-- ===========================================================================
-- 0011 — Friendship
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- 0009 added one-way following, and it is deliberately not a relationship the
-- other member has to agree to: you follow somebody, they are told, and that is
-- the whole of it. This migration adds the other half of the social graph — the
-- mutual relationship that needs an answer — so a member can ask somebody to be
-- their friend, and that member can accept or decline.
--
-- Friendship and following are two different things and stay two different
-- things. Accepting a friend request does not follow anybody, following somebody
-- does not make them a friend, unfollowing does not end a friendship, and
-- removing a friend does not unfollow them. Nothing in this file touches
-- public.follows.
--
-- What a friendship is
-- --------------------
-- One row per pair, whichever way round it was asked:
--
--   * status 'pending'  — somebody asked and the other member has not answered.
--     `requester_id` is who asked. The row is the request.
--   * status 'accepted' — both members said yes.
--
-- A canonical unique index over `least(requester_id, addressee_id)` /
-- `greatest(...)` is what makes a duplicate request impossible *in either
-- direction*, so A asking B twice, and A asking B while B is asking A, both
-- collapse onto one row instead of creating two contradictory ones. A CHECK
-- constraint refuses a row whose two members are the same person.
--
-- Who may write it
-- ----------------
-- Nobody from the application: `public.friendships` has no INSERT, UPDATE or
-- DELETE policy at all. Every change goes through one of the four functions
-- below, which re-derive the caller from `auth.uid()`. That is not ceremony — a
-- direct insert could write `status = 'accepted'`, which would be one member
-- forging the other member's consent. The only role that writes an accepted row
-- is `respond_friend_request`, and it only ever does so for the addressee of an
-- existing pending row. `create_notification` (0010) is the same shape.
--
-- Reading it is narrower than it looks: the SELECT policy returns a member's own
-- rows and nothing else, so there is no "are these two friends?" question
-- anybody can ask about two other people. The view at the end of this file is
-- the whole read surface, and it is caller-scoped by that policy.
--
-- What this migration does NOT do
-- -------------------------------
-- No friendship between members of the same tribe, no "friend of a friend", no
-- groups, and no messaging: direct messages are a product decision the spec
-- records as deferred (docs/PRODUCT_SPEC.md §7), so nothing here offers a button
-- that would have to be taken away again. A decline is silent and leaves no row
-- behind, so a member cannot tell "declined" apart from "never asked" — which
-- also means a declined request can be sent again; the notification de-duplication
-- in 0010 (one unread notification per actor and kind) is what keeps that from
-- turning into a way to shout at somebody, and blocking is the real answer to a
-- member who keeps asking.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0010
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The edge
-- ---------------------------------------------------------------------------

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  -- Null while pending; set at the moment the addressee accepted.
  responded_at timestamptz,

  constraint friendships_status_valid check (status in ('pending', 'accepted')),
  constraint friendships_not_self check (requester_id <> addressee_id),
  -- An accepted row has an answer date and a pending row does not, so the two
  -- halves of the lifecycle cannot disagree with each other.
  constraint friendships_answer_valid check (
    (status = 'pending' and responded_at is null)
    or (status = 'accepted' and responded_at is not null)
  )
);

comment on table public.friendships is
  'One friendship per pair of members, in either direction: pending means somebody asked, accepted means both said yes. Written only by the four functions in 0011 — there is no write policy and no write path in the application.';
comment on column public.friendships.requester_id is
  'Who asked. Direction matters only while the row is pending: it is what tells the two members apart ("they asked me" / "I asked them").';
comment on column public.friendships.status is
  'Mirrored by FRIENDSHIP_STATUSES in src/lib/constants.ts. There is no "declined" and no "blocked" state: a decline deletes the row, and a block is public.user_blocks.';
comment on column public.friendships.responded_at is
  'When the addressee accepted. Nothing records a declined request, on purpose.';

-- The pair, in either direction. This single index is what prevents a duplicate
-- request, a duplicate friendship, and a request crossing with a request.
create unique index friendships_pair_idx
  on public.friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  );

-- "My friends", "my requests" and the status lookup all start from one member
-- and filter by status, in either column.
create index friendships_requester_status_idx on public.friendships (requester_id, status);
create index friendships_addressee_status_idx on public.friendships (addressee_id, status);


-- ---------------------------------------------------------------------------
-- 2. Row Level Security
-- ---------------------------------------------------------------------------

alter table public.friendships enable row level security;

-- A member reads the rows they are part of, and no others. The view below and
-- the four functions all work through this: it is why the "who is friends with
-- whom" question cannot be asked about two other people.
create policy friendships_select_involved on public.friendships
  for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- No INSERT, UPDATE or DELETE policy, on purpose (see the header). Every write
-- goes through a SECURITY DEFINER function that re-derives the caller.

-- ---------------------------------------------------------------------------
-- 3. Who can be seen
-- ---------------------------------------------------------------------------
--
-- 0001 made a private profile readable by its owner and by nobody else. A
-- friendship has to change that much and no more:
--
--   * an *accepted* friendship opens both sides to each other — that is what
--     accepting means, and it is the only way a private member can be a friend
--     of anybody;
--   * a *pending* request opens the asker to the person being asked, because an
--     addressee cannot answer a request from a member they cannot see. It does
--     not open the addressee to the asker: asking to be somebody's friend must
--     never be a way of reading a private profile, and is refused outright for a
--     profile that is not readable at the time of asking.
--
-- A block still wins over both, in either direction.

create or replace function public.profile_is_readable(profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = profile
      and (
        p.id = auth.uid()
        or (
          auth.uid() is not null
          and not public.blocks_exist_between(auth.uid(), p.id)
          and (
            p.profile_visibility <> 'private'
            or exists (
              select 1 from public.friendships f
              where f.status = 'accepted'
                and (
                  (f.requester_id = auth.uid() and f.addressee_id = p.id)
                  or (f.requester_id = p.id and f.addressee_id = auth.uid())
                )
            )
            or exists (
              select 1 from public.friendships f
              where f.status = 'pending'
                and f.requester_id = p.id
                and f.addressee_id = auth.uid()
            )
          )
        )
      )
  );
$$;

comment on function public.profile_is_readable(uuid) is
  'True when the caller may read this profile: their own, a non-private one without a block, an accepted friend''s, or the member who has asked to be their friend. A block always refuses.';


-- ---------------------------------------------------------------------------
-- 4. Read helpers
-- ---------------------------------------------------------------------------

-- The relationship between the caller and one member, in one word. This is the
-- single mechanism every surface uses, so a profile button, a feed author menu
-- and a discovery card cannot each decide for themselves what the relationship
-- is.
--
-- It answers about the caller only. Asking about two other members returns
-- 'none' rather than telling the asker whether those two are friends.
create or replace function public.friendship_status(p_viewer uuid, p_member uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_viewer is null
      or p_member is null
      or p_viewer <> auth.uid()
      or p_viewer = p_member
      then 'none'
    else coalesce(
      (
        select case
          when f.status = 'accepted' then 'friends'
          when f.requester_id = p_viewer then 'pending_outgoing'
          else 'pending_incoming'
        end
        from public.friendships f
        where (f.requester_id = p_viewer and f.addressee_id = p_member)
           or (f.requester_id = p_member and f.addressee_id = p_viewer)
      ),
      'none'
    )
  end;
$$;

comment on function public.friendship_status(uuid, uuid) is
  'The caller''s relationship to one member: none, pending_outgoing, pending_incoming or friends. Mirrored by FRIENDSHIP_STATUSES in src/lib/constants.ts. Only ever answers about the caller.';

create or replace function public.friend_count(p_member uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(count(*), 0)::integer
  from public.friendships f
  where f.status = 'accepted'
    and (f.requester_id = p_member or f.addressee_id = p_member);
$$;

comment on function public.friend_count(uuid) is
  'How many accepted friendships this member has, counted from their own side of the row. A count only, like follower_count.';


-- ---------------------------------------------------------------------------
-- 5. The life cycle
-- ---------------------------------------------------------------------------
--
-- Four functions, one per thing a member can actually decide to do. Each one
-- re-derives the caller from auth.uid(), locks the row it is about to change
-- (`for update`), and raises a stable machine name on refusal — the names
-- src/lib/errors.ts turns into sentences. None of them takes an actor argument,
-- so no request can act as somebody else.

-- Ask, or answer by asking back. Returns the resulting status, which is what the
-- caller draws — never what the caller assumed.
create or replace function public.send_friend_request(p_member uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_existing public.friendships%rowtype;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if p_member is null then
    raise exception 'MEMBER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_member = v_viewer then
    raise exception 'FRIEND_REQUEST_SELF' using errcode = '22023';
  end if;

  -- The same gate a follow goes through: a private profile, a member on either
  -- side of a block, and a member who does not exist are all refused here.
  if not public.profile_is_readable(p_member) then
    raise exception 'BLOCKED_RELATIONSHIP' using errcode = '42501';
  end if;

  select * into v_existing
  from public.friendships f
  where (f.requester_id = v_viewer and f.addressee_id = p_member)
     or (f.requester_id = p_member and f.addressee_id = v_viewer)
  for update;

  if found then
    if v_existing.status = 'accepted' then
      return 'friends';
    end if;

    if v_existing.requester_id = v_viewer then
      return 'pending_outgoing';
    end if;

    -- They asked first and this member has just asked back, which is the same
    -- answer as accepting: both have now said yes. Nothing is forged — each
    -- member's own click is a yes of their own.
    update public.friendships
       set status = 'accepted', responded_at = now()
     where id = v_existing.id;

    return 'friends';
  end if;

  -- Two clicks arriving at once collapse here: the pair index lets one row
  -- through and the other insert becomes a no-op instead of an error, so a
  -- double submit or a crossing request can never fail the member's request.
  insert into public.friendships (requester_id, addressee_id)
  values (v_viewer, p_member)
  on conflict do nothing;

  return public.friendship_status(v_viewer, p_member);
end;
$$;

comment on function public.send_friend_request(uuid) is
  'Asks a member to be friends, or accepts a request they already sent. Returns the resulting status: pending_outgoing or friends.';

-- Answer a request. Only the addressee of the pending row reaches the update or
-- the delete, so nobody can accept on somebody else's behalf.
create or replace function public.respond_friend_request(p_member uuid, p_accept boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_request public.friendships%rowtype;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_request
  from public.friendships f
  where f.requester_id = p_member
    and f.addressee_id = v_viewer
    and f.status = 'pending'
  for update;

  if not found then
    raise exception 'FRIEND_REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_accept then
    update public.friendships
       set status = 'accepted', responded_at = now()
     where id = v_request.id;
    return 'friends';
  end if;

  delete from public.friendships where id = v_request.id;
  return 'none';
end;
$$;

comment on function public.respond_friend_request(uuid, boolean) is
  'Accepts (friends) or declines (none, and the row is gone) a request the caller received. Declining records nothing: there is no declined state to read back.';

-- Withdraw a request this member sent and the other member has not answered.
create or replace function public.cancel_friend_request(p_member uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_request public.friendships%rowtype;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_request
  from public.friendships f
  where f.requester_id = v_viewer
    and f.addressee_id = p_member
    and f.status = 'pending'
  for update;

  if not found then
    raise exception 'FRIEND_REQUEST_NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.friendships where id = v_request.id;
  return 'none';
end;
$$;

comment on function public.cancel_friend_request(uuid) is
  'Withdraws the caller''s own unanswered request, leaving no trace. Returns none.';

-- End a friendship. Either member may, and the other is not told: the row they
-- can no longer read is the fact (0010 takes the same position for a removed
-- tribe member).
create or replace function public.remove_friend(p_member uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_friendship public.friendships%rowtype;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select * into v_friendship
  from public.friendships f
  where f.status = 'accepted'
    and (
      (f.requester_id = v_viewer and f.addressee_id = p_member)
      or (f.requester_id = p_member and f.addressee_id = v_viewer)
    )
  for update;

  if not found then
    raise exception 'NOT_FRIENDS' using errcode = 'P0002';
  end if;

  delete from public.friendships where id = v_friendship.id;
  return 'none';
end;
$$;

comment on function public.remove_friend(uuid) is
  'Ends an accepted friendship from either side. Roughly the same shape as remove_tribe_member: one row, one decision, no second round trip.';


-- ---------------------------------------------------------------------------
-- 6. Being told
-- ---------------------------------------------------------------------------
--
-- Two notifications, written the way 0010 writes every other one: by a trigger
-- on the row that was really written, through the one helper that owns the two
-- invariants (never notify somebody about their own act, never repeat an unread
-- one). Asking again while the first request is still unread therefore does not
-- ring the bell twice, and the two members can never notify themselves.

alter table public.notifications drop constraint notifications_kind_valid;
alter table public.notifications add constraint notifications_kind_valid check (
  kind in (
    'follow',
    'post_like',
    'post_comment',
    'tribe_invitation',
    'membership_approved',
    'friend_request',
    'friend_accepted'
  )
);

create or replace function public.notify_on_friend_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_notification(new.addressee_id, new.requester_id, 'friend_request');
  return null;
end;
$$;

comment on function public.notify_on_friend_request() is
  'Tells the member who was asked, once per unread request. The actor is the row''s own requester_id, so the notification cannot be sent on behalf of anybody else.';

create trigger friendships_notify_request
  after insert on public.friendships
  for each row
  when (new.status = 'pending')
  execute function public.notify_on_friend_request();

create or replace function public.notify_on_friend_accepted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.create_notification(new.requester_id, new.addressee_id, 'friend_accepted');
  return null;
end;
$$;

comment on function public.notify_on_friend_accepted() is
  'Tells the member who asked that they were accepted. The actor is the addressee, which is who accepted — the only member who can move a row to accepted.';

create trigger friendships_notify_accepted
  after update on public.friendships
  for each row
  when (old.status = 'pending' and new.status = 'accepted')
  execute function public.notify_on_friend_accepted();


-- ---------------------------------------------------------------------------
-- 7. Read models
-- ---------------------------------------------------------------------------

-- The member's own friendships — accepted, incoming and outgoing in one place,
-- with the other member's summary. It is caller-scoped twice over: by
-- friendships_select_involved on the table, and by `friendship_status`, which
-- refuses to answer about anybody but the caller.
--
-- The join to profiles is an inner join on purpose. A member whose profile is no
-- longer readable to the caller (they went private after asking) drops out of
-- the caller's list; the *other* member still sees the request and can still
-- answer it, which is the only thing that has to keep working.
create or replace view public.v_friend_list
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
  other.primary_role,
  other.experience_level,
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

-- The profile, now carrying the viewer's friendship state as well as the follow
-- state 0009 added. Both are derived from auth.uid() inside the view, so the
-- viewer's id is never sent from the application.
create or replace view public.v_profile_detail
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
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  coalesce(sk.ids, '{}') as skill_ids,
  coalesce(sk.slugs, '{}') as skill_slugs,
  coalesce(sk.names, '{}') as skill_names,
  p.avatar_path,
  public.is_following(auth.uid(), p.id) as is_followed_by_viewer,
  public.follower_count(p.id) as follower_count,
  public.following_count(p.id) as following_count,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.friend_count(p.id) as friend_count
from public.profiles p
left join lateral (
  select
    array_agg(s.id order by s.name) as ids,
    array_agg(s.slug order by s.name) as slugs,
    array_agg(s.name order by s.name) as names
  from public.profile_skills ps
  join public.skills s on s.id = ps.skill_id
  where ps.profile_id = p.id
) sk on true;

comment on view public.v_profile_detail is
  'Profile page and editor read model. skill_ids is what the skill picker pre-selects; visibility is decided by RLS on public.profiles; the follow and friendship columns describe the viewer''s own relationship to the profile, taken from auth.uid().';

-- The feed, so a post''s author can be acted on from where they were read — with
-- the same status the profile page uses, not a second guess at it.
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
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id;

comment on view public.v_post_feed is
  'Feed read model: post + author + counts + the viewer''s own like/bookmark state + relevance signals + optional focus duration + whether the viewer follows the author and where they stand with them.';

-- Discovery, so a card in the member directory can offer the same action as the
-- profile it links to.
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
  public.friendship_status(auth.uid(), p.id) as friendship_status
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
  'Discovery listing: public profiles only, with shared-skill / shared-goal counts and the viewer''s friendship state for each.';

-- The bell's read model, rebuilt for the two friendship kinds. A friend request
-- stops being news the moment it is answered or withdrawn, and "you are now
-- friends" stops being true if either member ends it — both are therefore tested
-- against the relationship as it stands, exactly the way a tribe invitation is
-- tested against membership. The badge is counted through this same view, so the
-- number and the panel keep agreeing.
create or replace view public.v_notification_list
with (security_invoker = true)
as
select
  n.id,
  n.kind,
  n.created_at,
  n.read_at,
  n.actor_id,
  ap.username as actor_username,
  ap.display_name as actor_display_name,
  ap.avatar_path as actor_avatar_path,
  n.subject_type,
  n.subject_id,
  t.slug as subject_tribe_slug,
  t.name as subject_tribe_name
from public.notifications n
join public.profiles ap on ap.id = n.actor_id
left join public.tribes t on t.id = n.subject_id and n.subject_type = 'tribe'
where (
    (n.subject_id is null and n.kind not in ('friend_request', 'friend_accepted'))
    or (n.subject_type = 'post' and public.post_is_visible(n.subject_id))
    or (
      n.subject_type = 'tribe'
      and t.id is not null
      and (
        public.is_active_tribe_member(n.subject_id, auth.uid())
        or public.is_invited_to_tribe(n.subject_id, auth.uid())
      )
    )
  )
  and (
    n.kind <> 'friend_request'
    or public.friendship_status(auth.uid(), n.actor_id) = 'pending_incoming'
  )
  and (
    n.kind <> 'friend_accepted'
    or public.friendship_status(auth.uid(), n.actor_id) = 'friends'
  );

comment on view public.v_notification_list is
  'The bell''s read model: one row per notification whose actor the viewer can still read and whose subject the viewer can still open, newest first. The unread badge is counted through this view, so the number never claims an item the panel cannot draw.';


-- ---------------------------------------------------------------------------
-- 8. Privileges (explicit: never rely on project default privileges — see 0003)
-- ---------------------------------------------------------------------------

-- Read your own rows, change none of them: every write is a function call.
grant select on public.friendships to authenticated;
revoke insert, update, delete on public.friendships from anon, authenticated;
revoke all on public.friendships from anon;

grant select on public.v_friend_list to authenticated;
revoke all on public.v_friend_list from anon;

revoke execute on function public.send_friend_request(uuid) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.cancel_friend_request(uuid) from public, anon;
revoke execute on function public.remove_friend(uuid) from public, anon;
revoke execute on function public.friendship_status(uuid, uuid) from public, anon;
revoke execute on function public.friend_count(uuid) from public, anon;

grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;
grant execute on function public.friendship_status(uuid, uuid) to authenticated;
grant execute on function public.friend_count(uuid) to authenticated;

-- profile_is_readable is called from RLS policies on tables anon can reach, so
-- it keeps the grant 0001 gave it (and answers false without a session).
