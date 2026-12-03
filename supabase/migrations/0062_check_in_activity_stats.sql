-- ===========================================================================
-- 0062 — Check-in stats and richer feed activity text
-- ===========================================================================
-- Two additive changes on top of 0054:
--
--   1. `check_in_activity_content` now names what was checked in, so the feed
--      post reads "Sara checked in — Coding, Reading" instead of the generic
--      "submitted their check-in". It takes the check-in id (not the user id)
--      because the items live on the check-in; `create_check_in` and
--      `update_check_in` are recreated below with the new call.
--
--   2. `my_check_in_activity` returns the caller's own per-day rollup — how
--      many Check-ins and how many activities each day carried — so the app can
--      compute streaks and a week strip without shipping every row to the
--      client. It re-derives the caller from auth.uid() and reads only that
--      member's rows; nothing here is reachable for another member.

-- The old helper keyed on the author; the new one keys on the Check-in so it
-- can read the item snapshots. Function bodies are not dependency-tracked, so
-- dropping it cannot break the RPCs — they are recreated immediately after.
drop function public.check_in_activity_content(uuid);

create or replace function public.check_in_activity_content(p_check_in uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.username), ''), 'A member')
      || ' checked in'
      || coalesce(' — ' || nullif(agg.summary, ''), '')
  from public.check_ins c
  join public.profiles p on p.id = c.user_id
  cross join lateral (
    select string_agg(i.title_snapshot, ', ' order by i.position)
           || case
                when (select count(*) from public.check_in_items x where x.check_in_id = c.id) > 3
                then ' +' || ((select count(*) from public.check_in_items x where x.check_in_id = c.id) - 3)::text || ' more'
                else ''
              end as summary
    from (
      select ci.title_snapshot, ci.position
      from public.check_in_items ci
      where ci.check_in_id = c.id
      order by ci.position
      limit 3
    ) i
  ) agg
  where c.id = p_check_in;
$$;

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
  if p_visibility not in ('friends', 'only_me') then raise exception 'CHECK_IN_VISIBILITY_INVALID' using errcode = 'P0001'; end if;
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
    case when p_visibility = 'only_me' then 'only_me' else 'friends' end,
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
  if p_check_in_date > current_date or p_visibility not in ('friends', 'only_me') then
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
      audience = case when p_visibility = 'only_me' then 'only_me' else 'friends' end,
      updated_at = now()
  where check_in_id = p_check_in and author_id = v_user;

  return p_check_in;
end;
$$;

-- Per-day rollup of the caller's own Check-ins. `day` is a calendar date in the
-- database's zone — the same `current_date` the RPCs validate against — so the
-- app's "today" is the database's today and the two can never disagree.
create or replace function public.my_check_in_activity()
returns table(day date, check_in_count bigint, item_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select c.check_in_date,
         count(distinct c.id)::bigint as check_in_count,
         count(ci.id)::bigint as item_count
  from public.check_ins c
  left join public.check_in_items ci on ci.check_in_id = c.id
  where c.user_id = auth.uid()
  group by c.check_in_date
  order by c.check_in_date desc;
$$;

revoke all on function public.check_in_activity_content(uuid) from public, anon, authenticated;
revoke all on function public.my_check_in_activity() from public, anon;
grant execute on function public.my_check_in_activity() to authenticated;
