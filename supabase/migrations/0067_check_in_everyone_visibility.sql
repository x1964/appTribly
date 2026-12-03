-- ===========================================================================
-- 0067 — Check-in "everyone" visibility
-- ===========================================================================
-- The composer offered two audiences — Connections (friends, behind the
-- same-day unlock) and Only me. Members asked for a third: a Check-in any
-- member can open, with no unlock. This migration adds 'everyone' end to end:
--
--   1. `check_ins_visibility_valid` accepts 'everyone'.
--   2. `check_in_is_visible` opens an 'everyone' Check-in to any member who
--      can read the author's profile — the same gate `posts.audience =
--      'everyone'` already applies, so a suspended or hidden profile stays
--      hidden here too.
--   3. `create_check_in` / `update_check_in` validate the new value and map
--      it onto the feed post's audience: 'everyone' → 'everyone', so the
--      teaser post is visible to every member while the Check-in content
--      stays behind `check_in_is_visible` exactly like the other two.
--
-- Signatures are unchanged, so existing grants survive `create or replace`.
-- Apply with the other migrations; the app degrades safely before it lands
-- (an 'everyone' row simply cannot be written yet).

alter table public.check_ins
  drop constraint check_ins_visibility_valid;

alter table public.check_ins
  add constraint check_ins_visibility_valid
    check (visibility in ('everyone', 'friends', 'only_me'));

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
          c.visibility = 'everyone'
          and public.profile_is_readable(c.user_id)
        )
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
  'Owner, any member for everyone-visibility, or an accepted friend who filed their own Check-in for the same date. The board''s "check in to see" gate lives here.';

create or replace function public.create_check_in(
  p_check_in_date date,
  p_note text,
  p_visibility text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_check_in uuid;
  v_item jsonb;
  v_position integer := 0;
  v_title text;
  v_emoji text;
  v_post uuid;
begin
  if v_user is null then raise exception 'UNAUTHENTICATED' using errcode = 'P0001'; end if;
  if p_check_in_date > current_date then raise exception 'CHECK_IN_DATE_FUTURE' using errcode = 'P0001'; end if;
  if p_visibility not in ('everyone', 'friends', 'only_me') then raise exception 'CHECK_IN_VISIBILITY_INVALID' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 8 then
    raise exception 'CHECK_IN_ITEMS_INVALID' using errcode = 'P0001';
  end if;

  insert into public.check_ins(user_id, check_in_date, note, visibility)
  values (v_user, p_check_in_date, nullif(btrim(p_note), ''), p_visibility)
  returning id into v_check_in;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_title := nullif(btrim(v_item ->> 'title'), '');
    v_emoji := coalesce(nullif(btrim(v_item ->> 'emoji'), ''), '✓');
    if v_title is null or char_length(v_title) > 80 or char_length(v_emoji) > 8 then
      raise exception 'CHECK_IN_ITEM_INVALID' using errcode = 'P0001';
    end if;
    insert into public.check_in_items(check_in_id, title_snapshot, emoji_snapshot, position)
    values (v_check_in, v_title, v_emoji, v_position);
    v_position := v_position + 1;
  end loop;

  insert into public.posts(author_id, content, audience, comments_disabled, post_kind, check_in_id)
  values (
    v_user,
    public.check_in_activity_content(v_check_in),
    p_visibility,
    true,
    'check_in',
    v_check_in
  ) returning id into v_post;

  return v_check_in;
end;
$$;

create or replace function public.update_check_in(
  p_check_in uuid,
  p_check_in_date date,
  p_note text,
  p_visibility text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_item jsonb;
  v_position integer := 0;
  v_title text;
  v_emoji text;
begin
  if v_user is null then raise exception 'UNAUTHENTICATED' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.check_ins where id = p_check_in and user_id = v_user) then
    raise exception 'CHECK_IN_NOT_FOUND' using errcode = 'P0001';
  end if;
  if p_check_in_date > current_date or p_visibility not in ('everyone', 'friends', 'only_me') then
    raise exception 'CHECK_IN_INPUT_INVALID' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 8 then
    raise exception 'CHECK_IN_ITEMS_INVALID' using errcode = 'P0001';
  end if;

  update public.check_ins
  set check_in_date = p_check_in_date,
      note = nullif(btrim(p_note), ''),
      visibility = p_visibility,
      updated_at = now()
  where id = p_check_in and user_id = v_user;

  delete from public.check_in_items where check_in_id = p_check_in;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_title := nullif(btrim(v_item ->> 'title'), '');
    v_emoji := coalesce(nullif(btrim(v_item ->> 'emoji'), ''), '✓');
    if v_title is null or char_length(v_title) > 80 or char_length(v_emoji) > 8 then
      raise exception 'CHECK_IN_ITEM_INVALID' using errcode = 'P0001';
    end if;
    insert into public.check_in_items(check_in_id, title_snapshot, emoji_snapshot, position)
    values (p_check_in, v_title, v_emoji, v_position);
    v_position := v_position + 1;
  end loop;

  update public.posts
  set content = public.check_in_activity_content(p_check_in),
      audience = p_visibility,
      updated_at = now()
  where check_in_id = p_check_in and author_id = v_user;

  return p_check_in;
end;
$$;
