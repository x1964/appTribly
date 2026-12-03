-- ===========================================================================
-- 0064 — The Check-ins board: same-day unlock, friend favorites, board model
-- ===========================================================================
-- The board shows the member and their friends side by side. Three changes
-- make that possible without weakening what 0054 already enforced:
--
--   1. `check_in_is_visible` gains the reciprocity rule the product asks for:
--      a friend sees your 'friends'-visibility Check-in only on days they filed
--      their own. "Check in to see their check-in" is a database rule, not a
--      UI hint — the row simply is not visible otherwise.
--
--   2. The check-in activity post in `posts` follows the same rule: a
--      `post_kind = 'check_in'` row is visible only when its Check-in is, so
--      the feed cannot leak what the board hides. Standard posts are untouched.
--
--   3. `check_in_board()` is the board's single read model: self first, then
--      friends (favourites first, then alphabetical), each with today's
--      status and — only when `check_in_is_visible` says so — the content.
--      `check_in_friend_favorites` persists the star on a friend's column.

-- ---------------------------------------------------------------------------
-- 1. Reciprocity: same-day unlock for 'friends' visibility
-- ---------------------------------------------------------------------------

create or replace function public.check_in_is_visible(p_check_in uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.check_ins c
    where c.id = p_check_in
      and (
        c.user_id = auth.uid()
        or (
          c.visibility = 'friends'
          and public.profile_is_readable(c.user_id)
          and public.friendship_status(auth.uid(), c.user_id) = 'friends'
          and exists (
            -- The unlock: the viewer filed their own Check-in for the same
            -- calendar day. Without it the friend's day stays locked.
            select 1
            from public.check_ins mine
            where mine.user_id = auth.uid()
              and mine.check_in_date = c.check_in_date
          )
        )
      )
  );
$$;

comment on function public.check_in_is_visible(uuid) is
  'Owner, or an accepted friend who can read the profile AND filed their own Check-in for the same date. The board''s "check in to see" gate lives here.';

-- 0054 never revoked the default PUBLIC execute on this helper; tighten it now.
-- Policies and the board RPC still reach it because they run as authenticated.
revoke all on function public.check_in_is_visible(uuid) from public, anon;
grant execute on function public.check_in_is_visible(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. The feed post follows the Check-in's visibility
-- ---------------------------------------------------------------------------
--
-- A check-in writes exactly one posts row (0054). Its audience mirrors the
-- Check-in's visibility, so the extra clause only ever narrows check-in posts:
-- standard posts keep the 0033 rule verbatim.

drop policy if exists posts_select_visible on public.posts;

create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    author_id = auth.uid()
    or (
      public.profile_is_readable(author_id)
      and (
        post_kind <> 'check_in'
        or public.check_in_is_visible(check_in_id)
      )
      and (
        (
          audience = 'everyone'
          and (
            tribe_id is null
            or public.tribe_viewable_by(tribe_id, auth.uid())
          )
        )
        or (
          audience = 'friends'
          and public.friendship_status(auth.uid(), author_id) = 'friends'
        )
      )
    )
  );

create or replace function public.post_is_visible(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.posts p
    where p.id = post
      and (
        p.author_id = auth.uid()
        or (
          public.profile_is_readable(p.author_id)
          and (
            p.post_kind <> 'check_in'
            or public.check_in_is_visible(p.check_in_id)
          )
          and (
            (
              p.audience = 'everyone'
              and (
                p.tribe_id is null
                or public.tribe_viewable_by(p.tribe_id, auth.uid())
              )
            )
            or (
              p.audience = 'friends'
              and public.friendship_status(auth.uid(), p.author_id) = 'friends'
            )
          )
        )
      )
  );
$$;

comment on function public.post_is_visible(uuid) is
  'Mirrors the posts_select_visible policy, including the stored audience and the check-in reciprocity gate. Used by the like/comment/bookmark/picture policies so engagement cannot be attached to a post the caller cannot see.';

-- ---------------------------------------------------------------------------
-- 3. Favourite friends
-- ---------------------------------------------------------------------------
--
-- A favourite is a pointer at a person, not at a Check-in: it survives every
-- day and it is what the board's star and the Favorites view read. Writes go
-- through one function so the friendship is re-checked at write time — a
-- favourite of somebody who is no longer a friend is refused, and unfriending
-- does not silently keep a stale star alive in the UI (the board only lists
-- accepted friends anyway).

create table public.check_in_friend_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  constraint check_in_friend_favorites_not_self check (user_id <> friend_id)
);

comment on table public.check_in_friend_favorites is
  'Members the viewer pinned to the top of their Check-ins board. One row per (viewer, friend); friendship is enforced by set_check_in_friend_favorite.';

create index check_in_friend_favorites_friend_idx
  on public.check_in_friend_favorites(friend_id);

alter table public.check_in_friend_favorites enable row level security;

-- Supabase default privileges may have granted more than SELECT at CREATE
-- TABLE time; narrow it back to exactly what the RLS policy allows.
revoke all on public.check_in_friend_favorites from public, anon, authenticated;
grant select on public.check_in_friend_favorites to authenticated;

create policy check_in_friend_favorites_select_own on public.check_in_friend_favorites
  for select to authenticated using (user_id = auth.uid());

-- No INSERT/UPDATE/DELETE policy: set_check_in_friend_favorite is the only way
-- in, and it re-derives the caller and the friendship itself.

create or replace function public.set_check_in_friend_favorite(p_friend uuid, p_favorite boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'UNAUTHENTICATED' using errcode = 'P0001'; end if;
  if p_friend is null or p_friend = v_user then
    raise exception 'CHECK_IN_FAVORITE_INVALID' using errcode = 'P0001';
  end if;
  if public.friendship_status(v_user, p_friend) <> 'friends' then
    raise exception 'CHECK_IN_FAVORITE_NOT_FRIEND' using errcode = 'P0001';
  end if;
  if p_favorite then
    insert into public.check_in_friend_favorites(user_id, friend_id)
    values (v_user, p_friend)
    on conflict do nothing;
  else
    delete from public.check_in_friend_favorites
    where user_id = v_user and friend_id = p_friend;
  end if;
  return p_favorite;
end;
$$;

revoke all on function public.set_check_in_friend_favorite(uuid, boolean) from public, anon;
grant execute on function public.set_check_in_friend_favorite(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The board read model
-- ---------------------------------------------------------------------------
--
-- One row per person on the board: the viewer first, then accepted friends —
-- favourites ahead of the rest, alphabetical inside each group. `items` and
-- `note` are populated only when `check_in_is_visible` says the viewer may see
-- that Check-in, so the function cannot leak what the policies hide: it is
-- security definer because it must *count* friends' Check-ins (for
-- `checked_in_today`) that RLS would otherwise hide, and it re-derives the
-- caller from auth.uid() like every other writer here.
--
-- `check_in_visibility` is returned even when the content is locked: it is the
-- difference between "check in to see their check-in" and "private check-in",
-- and it reveals nothing the status dot does not already imply.

create or replace function public.check_in_board()
returns table(
  person_id uuid,
  username text,
  display_name text,
  avatar_path text,
  is_self boolean,
  is_favorite boolean,
  checked_in_today boolean,
  check_in_visible boolean,
  check_in_id uuid,
  check_in_date date,
  check_in_visibility text,
  note text,
  items jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select p.id, p.username, p.display_name, p.avatar_path,
           true as is_self, 0 as sort_group
    from public.profiles p
    where p.id = auth.uid()

    union all

    select p.id, p.username, p.display_name, p.avatar_path,
           false as is_self,
           case
             when exists (
               select 1 from public.check_in_friend_favorites fav
               where fav.user_id = auth.uid() and fav.friend_id = p.id
             ) then 1
             else 2
           end as sort_group
    from public.friendships f
    join public.profiles p
      on p.id = case
        when f.requester_id = auth.uid() then f.addressee_id
        else f.requester_id
      end
    where f.status = 'accepted'
      and (f.requester_id = auth.uid() or f.addressee_id = auth.uid())
      and public.profile_is_readable(p.id)
  ),
  todays as (
    select distinct on (c.user_id)
           c.user_id, c.id, c.check_in_date, c.note, c.visibility
    from public.check_ins c
    join people pe on pe.id = c.user_id
    where c.check_in_date = current_date
    order by c.user_id, c.created_at desc
  )
  select
    pe.id,
    pe.username,
    pe.display_name,
    pe.avatar_path,
    pe.is_self,
    pe.sort_group = 1,
    (t.id is not null),
    (t.id is not null and public.check_in_is_visible(t.id)),
    case
      when t.id is not null and public.check_in_is_visible(t.id) then t.id
    end,
    t.check_in_date,
    t.visibility,
    case
      when t.id is not null and public.check_in_is_visible(t.id) then t.note
    end,
    case
      when t.id is not null and public.check_in_is_visible(t.id) then (
        select jsonb_agg(
                 jsonb_build_object('title', i.title_snapshot, 'emoji', i.emoji_snapshot)
                 order by i.position
               )
        from public.check_in_items i
        where i.check_in_id = t.id
      )
    end
  from people pe
  left join todays t on t.user_id = pe.id
  order by pe.is_self desc, pe.sort_group, pe.display_name;
$$;

comment on function public.check_in_board() is
  'The Check-ins board: the viewer plus accepted friends, each with today''s status. Content columns are populated only for Check-ins check_in_is_visible allows — the same-day unlock included.';

revoke all on function public.check_in_board() from public, anon;
grant execute on function public.check_in_board() to authenticated;
