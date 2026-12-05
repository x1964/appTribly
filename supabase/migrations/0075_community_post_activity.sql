-- 0075 — Community post activity: inbox rows, the sidebar dot, and the reads table
--
-- Three pieces, one feature: when a member publishes a post inside a community,
-- the community's other active members hear about it.
--
--   1. `community_post` joins the notification vocabulary. The subject is the
--      *tribe*, not the post: `v_notification_list` already joins `tribes` for a
--      tribe subject — giving the wording its community name and the panel its
--      link for free — and already re-checks membership, so a member who left
--      the community loses the row. The dedup index keeps one unread row per
--      (member, author, community): a chatty author cannot fill the inbox, and
--      reading the notification re-arms it for the next post.
--
--   2. `tribe_reads` records when a member last opened a community workspace.
--      It is the member's own bookmark of "seen up to here": one row per
--      (member, community), written by `mark_tribe_seen`, read only by the
--      member. RLS is the whole boundary — there is deliberately no definer
--      read of somebody else's row.
--
--   3. `unread_tribe_ids()` answers "which of my communities have posts I have
--      not seen" in one call, so the sidebar and the Connections strip can dot
--      their avatars without a query per community. It is security definer
--      because it must compare against `tribe_reads` and `post_archives`,
--      tables with no SELECT policy; every row it returns is still scoped to
--      `auth.uid()` — active membership, not the caller's own posts, not
--      archived posts, and nothing newer than the member's own last visit (or
--      their join date before the first visit).
--
-- Check-in teasers (`post_kind = 'check_in'`) are excluded everywhere: they are
-- personal check-ins surfaced as posts, and a daily automatic post must never
-- ping a whole community.

-- ---------------------------------------------------------------------------
-- 1. The notification kind
-- ---------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_valid;
alter table public.notifications add constraint notifications_kind_valid check (
  kind in (
    'follow',
    'post_like',
    'post_comment',
    'tribe_invitation',
    'membership_approved',
    'friend_request',
    'friend_accepted',
    'circle_invitation',
    'direct_message',
    'admin_warning',
    'event_live',
    'event_rejected',
    'community_post'
  )
);

-- ---------------------------------------------------------------------------
-- 2. tribe_reads — the member's own "seen up to here" per community
-- ---------------------------------------------------------------------------

create table public.tribe_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  primary key (user_id, tribe_id)
);

comment on table public.tribe_reads is
  'When each member last opened each community workspace. Drives the unread dot on community avatars. No policies and no grants: the table is reachable only through mark_tribe_seen and unread_tribe_ids, which re-derive the caller from auth.uid().';

alter table public.tribe_reads enable row level security;

revoke all on public.tribe_reads from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. The read/write pair behind the dot
-- ---------------------------------------------------------------------------

/**
 * Records "the member just opened this community". Called when the community
 * workspace renders; the upsert makes repeat visits a single cheap write.
 */
create or replace function public.mark_tribe_seen(p_tribe uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.tribe_reads (user_id, tribe_id, last_seen_at)
  select auth.uid(), p_tribe, now()
  where exists (
    select 1
    from public.tribe_memberships m
    where m.tribe_id = p_tribe
      and m.user_id = auth.uid()
      and m.status = 'active'
  )
  on conflict (user_id, tribe_id)
  do update set last_seen_at = now();
$$;

comment on function public.mark_tribe_seen(uuid) is
  'Stamps the caller''s last-seen time for one community. Internal to the workspace layout; there is nothing to return.';

revoke all on function public.mark_tribe_seen(uuid) from public, anon;
grant execute on function public.mark_tribe_seen(uuid) to authenticated;

create or replace function public.unread_tribe_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.tribe_id
  from public.posts p
  join public.tribe_memberships m
    on m.tribe_id = p.tribe_id
   and m.user_id = auth.uid()
   and m.status = 'active'
  left join public.tribe_reads r
    on r.tribe_id = p.tribe_id
   and r.user_id = auth.uid()
  where p.tribe_id is not null
    and p.post_kind = 'standard'
    and p.author_id <> auth.uid()
    and p.created_at > coalesce(r.last_seen_at, m.joined_at)
    and not exists (
      select 1
      from public.post_archives a
      where a.post_id = p.id
        and a.user_id = auth.uid()
    )
  group by p.tribe_id;
$$;

comment on function public.unread_tribe_ids() is
  'Community ids with posts newer than the member''s last visit (or join date). Security definer so it can read tribe_reads and post_archives; the result is always scoped to auth.uid().';

revoke all on function public.unread_tribe_ids() from public, anon;
grant execute on function public.unread_tribe_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The broadcast: one inbox row per reachable member on every community post
-- ---------------------------------------------------------------------------

create or replace function public.notify_on_community_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tribe_id is null or new.post_kind <> 'standard' then
    return null;
  end if;

  -- Same reachability rule as the event broadcast (0072): active members who
  -- are not suspended, minus the author who already knows. The subject is the
  -- community, so the dedup index collapses repeats by the same author while
  -- the row is unread instead of filling the inbox.
  insert into public.notifications (recipient_id, actor_id, kind, subject_type, subject_id)
  select
    m.user_id,
    new.author_id,
    'community_post',
    'tribe',
    new.tribe_id
  from public.tribe_memberships m
  join public.profiles p on p.id = m.user_id
  where m.tribe_id = new.tribe_id
    and m.status = 'active'
    and m.user_id <> new.author_id
    and p.suspended_at is null
  on conflict do nothing;

  return null;
end;
$$;

comment on function public.notify_on_community_post() is
  'Tells every active, unsuspended member of a community that somebody posted in it. Internal only — the trigger is its sole caller.';

revoke all on function public.notify_on_community_post() from public, anon, authenticated;

create trigger posts_notify_community_post
after insert on public.posts
for each row execute function public.notify_on_community_post();

comment on trigger posts_notify_community_post on public.posts is
  'Broadcasts a community_post notification to the community''s active members when a standard post lands.';
