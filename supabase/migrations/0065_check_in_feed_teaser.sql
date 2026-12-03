-- ===========================================================================
-- 0065 — Check-in feed teaser: "submitted their check-in" + unlock button
-- ===========================================================================
-- 0064 hid a friend's Check-in post entirely until the viewer filed their own
-- for the same day. The product wants the opposite surface: the feed shows a
-- teaser — "Mohamed submitted their check-in" — and a "Check in to see" button
-- that sends the viewer to the board. So this migration splits the two things
-- 0064 kept together:
--
--   * The POST is visible to anyone its audience already allows (friends, or
--     the author for 'only_me'). Its content is now generic — the item names
--     no longer live in `posts.content` at all — so showing the row leaks
--     nothing.
--   * The CHECK-IN content stays behind `check_in_is_visible`: the detail page
--     and the board still refuse locked rows, and `visible_check_in_ids()`
--     tells the feed which teasers the viewer may open.
--
-- `check_in_is_visible` itself is unchanged — it still gates `check_ins`,
-- `check_in_items`, favorites and the detail page exactly as 0064 defined.

-- ---------------------------------------------------------------------------
-- 1. Generic activity text — safe to show before the unlock
-- ---------------------------------------------------------------------------
--
-- "Sara checked in — Coding, Reading" named the activities, which is exactly
-- what the lock exists to hide. The feed post now says only that a Check-in
-- happened; the items are read on the Check-in page once it is visible.

create or replace function public.check_in_activity_content(p_check_in uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.username), ''), 'A member')
      || ' submitted their check-in'
  from public.check_ins c
  join public.profiles p on p.id = c.user_id
  where c.id = p_check_in;
$$;

comment on function public.check_in_activity_content(uuid) is
  'The feed text of a Check-in post. Deliberately generic: it is shown before the same-day unlock, so it must not name the activities.';

-- Existing posts still carry the old item-naming text. Rewrite them in place;
-- `updated_at` is left alone so `is_edited` does not flip on old posts.
update public.posts
set content = public.check_in_activity_content(check_in_id)
where post_kind = 'check_in'
  and check_in_id is not null
  and content is distinct from public.check_in_activity_content(check_in_id);

-- ---------------------------------------------------------------------------
-- 2. The post follows its audience; the Check-in keeps its own gate
-- ---------------------------------------------------------------------------
--
-- Same shape as 0033/0064 minus the `check_in_is_visible` clause: a check-in
-- post is visible exactly when its `audience` allows it. 'friends' posts need
-- an accepted friendship, 'only_me' posts stay with the author. Nothing else
-- about the policy changes.

drop policy if exists posts_select_visible on public.posts;

create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    author_id = auth.uid()
    or (
      public.profile_is_readable(author_id)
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
  'Mirrors the posts_select_visible policy, including the stored audience. Used by the like/comment/bookmark/picture policies so engagement cannot be attached to a post the caller cannot see.';

-- ---------------------------------------------------------------------------
-- 3. Which teasers may be opened
-- ---------------------------------------------------------------------------
--
-- The feed renders a "Check in to see" or "View check-in" button per Check-in
-- post. Answering that per row would be one RPC per post; this takes the whole
-- page's ids at once and returns only the ones `check_in_is_visible` allows —
-- the same rule the detail page enforces, so the button can never promise
-- content the page will refuse.

create or replace function public.visible_check_in_ids(p_ids uuid[])
returns table(check_in_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id
  from public.check_ins c
  where c.id = any(p_ids)
    and public.check_in_is_visible(c.id);
$$;

comment on function public.visible_check_in_ids(uuid[]) is
  'The subset of the given Check-in ids the caller may open, decided by check_in_is_visible. Used by the feed to pick the teaser button; it returns ids only, never content.';

revoke all on function public.visible_check_in_ids(uuid[]) from public, anon;
grant execute on function public.visible_check_in_ids(uuid[]) to authenticated;
