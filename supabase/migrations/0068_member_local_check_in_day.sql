-- ===========================================================================
-- 0068 — Check-in "today" follows the member's timezone, not the server's
-- ===========================================================================
-- Until now every Check-in function used the database's `current_date` (UTC
-- on hosted Supabase) as "today". For a member in UTC+2 that meant the day
-- flipped at 02:00 local: between local midnight and 02:00 the composer
-- offered a date the RPC rejected as CHECK_IN_DATE_FUTURE, the board kept
-- showing yesterday, and a Check-in saved for "today" landed on the wrong
-- calendar day.
--
-- The fix stores the member's IANA timezone on their profile (synced from the
-- browser once per visit to /check-ins) and derives "today" from it:
--
--   * `profiles.timezone` — nullable, free-text IANA name, written only through
--     the app's own update path. Garbage values cannot break anything:
--     `member_local_today()` falls back to `current_date` on any error.
--   * `member_local_today()` — the member's calendar date right now.
--   * `create_check_in` / `update_check_in` validate the picked date against
--     the member's today instead of the server's.
--   * `check_in_board()` counts "checked in today" against the member's today.
--   * `check_ins_not_future` cannot be timezone-aware (constraints cannot
--     query), so it is relaxed to `current_date + 1` — enough for every real
--     timezone (max offset is UTC+14) while still refusing far-future dates.
--     The RPCs remain the strict gate.
--
-- The same-day unlock in `check_in_is_visible` is unchanged: it compares two
-- stored `check_in_date` values, which are each written in their owner's
-- local day. Members in the same timezone — the normal case — unlock exactly
-- as before.

alter table public.profiles
  add column if not exists timezone text;

alter table public.profiles
  drop constraint if exists profiles_timezone_length,
  add constraint profiles_timezone_length
    check (timezone is null or char_length(btrim(timezone)) between 1 and 80);

comment on column public.profiles.timezone is
  'The member''s IANA timezone (e.g. Africa/Cairo), synced from the browser. Check-in functions derive "today" from it; anything unreadable falls back to the database date.';

-- The member's own calendar date. Security definer so it can read the
-- profile row regardless of profile visibility; the exception guard means a
-- malformed stored value degrades to the server date instead of breaking
-- every Check-in call.
create or replace function public.member_local_today()
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_timezone text;
begin
  select p.timezone into v_timezone
  from public.profiles p
  where p.id = auth.uid();

  return (now() at time zone coalesce(nullif(btrim(v_timezone), ''), 'UTC'))::date;
exception when others then
  return current_date;
end;
$$;

comment on function public.member_local_today() is
  'auth.uid()''s calendar date in their stored profiles.timezone, falling back to current_date. Used by the Check-in RPCs so "today" is the member''s day, not the server''s.';

revoke all on function public.member_local_today() from public, anon;
grant execute on function public.member_local_today() to authenticated;

alter table public.check_ins
  drop constraint if exists check_ins_not_future;

alter table public.check_ins
  add constraint check_ins_not_future
    check (check_in_date <= current_date + 1);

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
  if p_check_in_date > public.member_local_today() then raise exception 'CHECK_IN_DATE_FUTURE' using errcode = 'P0001'; end if;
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
  if p_check_in_date > public.member_local_today() or p_visibility not in ('everyone', 'friends', 'only_me') then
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
    where c.check_in_date = public.member_local_today()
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
  'The Check-ins board: the viewer plus accepted friends, each with today''s status in the viewer''s own timezone (0068). Content columns are populated only for Check-ins check_in_is_visible allows.';
