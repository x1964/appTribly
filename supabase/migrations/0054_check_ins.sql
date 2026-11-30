-- ===========================================================================
-- 0054 — Check-ins, their privacy, and their existing-feed activity posts
-- ===========================================================================
-- This migration extends posts/v_global_feed; it does not create a second feed.

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  check_in_date date not null default current_date,
  note text,
  visibility text not null default 'friends',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint check_ins_note_length check (note is null or char_length(note) between 1 and 2000),
  constraint check_ins_visibility_valid check (visibility in ('friends', 'only_me')),
  constraint check_ins_not_future check (check_in_date <= current_date)
);

create table public.check_in_items (
  id uuid primary key default gen_random_uuid(),
  check_in_id uuid not null references public.check_ins(id) on delete cascade,
  title_snapshot text not null,
  emoji_snapshot text not null default '✓',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  constraint check_in_items_title_length check (char_length(btrim(title_snapshot)) between 1 and 80),
  constraint check_in_items_emoji_length check (char_length(emoji_snapshot) between 1 and 8),
  constraint check_in_items_position_valid check (position between 0 and 7)
);

create table public.check_in_favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  check_in_id uuid not null references public.check_ins(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, check_in_id)
);

create table public.check_in_reminder_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default false,
  first_reminder_time time not null default '20:00',
  second_reminder_time time not null default '23:00',
  timezone text not null default 'UTC',
  updated_at timestamptz not null default now(),
  constraint check_in_reminder_timezone_length check (char_length(timezone) between 1 and 80),
  constraint check_in_reminder_times_distinct check (first_reminder_time <> second_reminder_time)
);

create table public.check_in_reminder_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_date date not null,
  reminder_slot text not null,
  created_at timestamptz not null default now(),
  unique (user_id, reminder_date, reminder_slot),
  constraint check_in_reminder_slot_valid check (reminder_slot in ('first', 'second'))
);

create index check_ins_user_created_idx on public.check_ins(user_id, created_at desc);
create index check_ins_visibility_date_idx on public.check_ins(visibility, check_in_date desc);
create index check_in_items_check_in_position_idx on public.check_in_items(check_in_id, position);
create index check_in_reminder_deliveries_user_created_idx on public.check_in_reminder_deliveries(user_id, created_at desc);

alter table public.posts
  add column post_kind text not null default 'standard',
  add column check_in_id uuid references public.check_ins(id) on delete cascade;

alter table public.posts
  add constraint posts_kind_valid check (post_kind in ('standard', 'check_in')),
  add constraint posts_check_in_shape_valid check (
    (post_kind = 'standard' and check_in_id is null)
    or (post_kind = 'check_in' and check_in_id is not null)
  );

create unique index posts_one_check_in_activity_idx
  on public.posts(check_in_id)
  where check_in_id is not null;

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
        )
      )
  );
$$;

create or replace function public.check_in_activity_content(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(p.username), ''), 'A member')
    || ' submitted their check-in'
  from public.profiles p
  where p.id = p_user;
$$;

alter table public.check_ins enable row level security;
alter table public.check_in_items enable row level security;
alter table public.check_in_favorites enable row level security;
alter table public.check_in_reminder_settings enable row level security;
alter table public.check_in_reminder_deliveries enable row level security;

create policy check_ins_select_visible on public.check_ins
  for select to authenticated using (public.check_in_is_visible(id));
create policy check_in_items_select_visible on public.check_in_items
  for select to authenticated using (public.check_in_is_visible(check_in_id));
create policy check_in_favorites_select_own on public.check_in_favorites
  for select to authenticated using (user_id = auth.uid());
create policy check_in_favorites_insert_own on public.check_in_favorites
  for insert to authenticated with check (user_id = auth.uid() and public.check_in_is_visible(check_in_id));
create policy check_in_favorites_delete_own on public.check_in_favorites
  for delete to authenticated using (user_id = auth.uid());
create policy check_in_reminder_settings_select_own on public.check_in_reminder_settings
  for select to authenticated using (user_id = auth.uid());
create policy check_in_reminder_deliveries_select_own on public.check_in_reminder_deliveries
  for select to authenticated using (user_id = auth.uid());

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
    public.check_in_activity_content(v_user),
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
  set content = public.check_in_activity_content(v_user),
      audience = case when p_visibility = 'only_me' then 'only_me' else 'friends' end,
      updated_at = now()
  where check_in_id = p_check_in and author_id = v_user;

  return p_check_in;
end;
$$;

create or replace function public.delete_check_in(p_check_in uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_deleted_count integer;
begin
  if v_user is null then raise exception 'UNAUTHENTICATED' using errcode = 'P0001'; end if;
  delete from public.check_ins where id = p_check_in and user_id = v_user;
  get diagnostics v_deleted_count = row_count;
  return v_deleted_count > 0;
end;
$$;

create or replace function public.set_check_in_favorite(p_check_in uuid, p_favorite boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'UNAUTHENTICATED' using errcode = 'P0001'; end if;
  if not public.check_in_is_visible(p_check_in) then raise exception 'CHECK_IN_NOT_FOUND' using errcode = 'P0001'; end if;
  if p_favorite then
    insert into public.check_in_favorites(user_id, check_in_id) values (v_user, p_check_in) on conflict do nothing;
  else
    delete from public.check_in_favorites where user_id = v_user and check_in_id = p_check_in;
  end if;
  return p_favorite;
end;
$$;

create or replace function public.set_check_in_reminder_settings(
  p_enabled boolean,
  p_first_reminder_time time,
  p_second_reminder_time time,
  p_timezone text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED' using errcode = 'P0001'; end if;
  if p_first_reminder_time = p_second_reminder_time then raise exception 'REMINDER_TIMES_DUPLICATE' using errcode = 'P0001'; end if;
  insert into public.check_in_reminder_settings(user_id, enabled, first_reminder_time, second_reminder_time, timezone)
  values (auth.uid(), p_enabled, p_first_reminder_time, p_second_reminder_time, p_timezone)
  on conflict (user_id) do update set enabled = excluded.enabled,
    first_reminder_time = excluded.first_reminder_time,
    second_reminder_time = excluded.second_reminder_time,
    timezone = excluded.timezone,
    updated_at = now();
end;
$$;

-- Server-side entry point for Supabase Cron or another trusted scheduler. It is
-- idempotent by the unique delivery key and never creates a second delivery for
-- a user who already completed a check-in on the requested date.
create or replace function public.dispatch_check_in_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_settings record;
  v_local_time time;
  v_slot text;
  v_today date;
begin
  for v_settings in select * from public.check_in_reminder_settings where enabled loop
    v_local_time := (p_now at time zone v_settings.timezone)::time;
    v_today := (p_now at time zone v_settings.timezone)::date;
    v_slot := case
      when v_local_time >= v_settings.second_reminder_time then 'second'
      when v_local_time >= v_settings.first_reminder_time then 'first'
      else null
    end;
    if v_slot is not null and not exists (
      select 1 from public.check_ins c where c.user_id = v_settings.user_id and c.check_in_date = v_today
    ) then
      insert into public.check_in_reminder_deliveries(user_id, reminder_date, reminder_slot)
      values (v_settings.user_id, v_today, v_slot)
      on conflict (user_id, reminder_date, reminder_slot) do nothing;
      if found then v_count := v_count + 1; end if;
    end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.create_check_in(date, text, text, jsonb) from public, anon;
revoke all on function public.update_check_in(uuid, date, text, text, jsonb) from public, anon;
revoke all on function public.delete_check_in(uuid) from public, anon;
revoke all on function public.set_check_in_favorite(uuid, boolean) from public, anon;
revoke all on function public.set_check_in_reminder_settings(boolean, time, time, text) from public, anon;
revoke all on function public.dispatch_check_in_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.create_check_in(date, text, text, jsonb) to authenticated;
grant execute on function public.update_check_in(uuid, date, text, text, jsonb) to authenticated;
grant execute on function public.delete_check_in(uuid) to authenticated;
grant execute on function public.set_check_in_favorite(uuid, boolean) to authenticated;
grant execute on function public.set_check_in_reminder_settings(boolean, time, time, text) to authenticated;

create or replace view public.v_post_feed
with (security_invoker = true)
as
select
  p.id, p.author_id, p.tribe_id, p.content, p.created_at, p.updated_at,
  (p.updated_at > p.created_at) as is_edited,
  ap.username as author_username, ap.display_name as author_display_name,
  ap.city as author_city, t.slug as tribe_slug, t.name as tribe_name,
  public.post_like_count(p.id) as like_count,
  public.post_comment_count(p.id) as comment_count,
  public.post_is_liked_by(p.id, auth.uid()) as is_liked,
  public.post_is_bookmarked_by(p.id, auth.uid()) as is_bookmarked,
  (p.author_id = auth.uid()) as is_author,
  public.is_active_tribe_member(p.tribe_id, auth.uid()) as in_viewer_tribe,
  ap.avatar_path as author_avatar_path, p.focus_duration_minutes,
  public.is_following(auth.uid(), p.author_id) as is_followed_author,
  public.friendship_status(auth.uid(), p.author_id) as author_friendship_status,
  public.shared_interest_count(auth.uid(), p.author_id) as author_shared_interests,
  ap.country as author_country,
  coalesce(img.image_ids, '{}'::uuid[]) as image_ids,
  coalesce(img.image_paths, '{}'::text[]) as image_paths,
  p.audience, p.comments_disabled, p.distribution_scope,
  p.global_published_at, p.global_published_by,
  ((p.tribe_id is null and p.distribution_scope = 'global') or
   (p.tribe_id is not null and p.distribution_scope = 'global' and p.global_published_at is not null and coalesce(t.visibility, '') = 'public')) as show_in_global_feed,
  (p.tribe_id is not null and coalesce(t.visibility, '') = 'public' and public.can_manage_tribe(p.tribe_id, auth.uid())) as can_manage_publication,
  p.post_kind, p.check_in_id
from public.posts p
left join public.profiles ap on ap.id = p.author_id
left join public.tribes t on t.id = p.tribe_id
left join lateral (
  select array_agg(pi.id order by pi.position, pi.created_at) as image_ids,
         array_agg(pi.object_path order by pi.position, pi.created_at) as image_paths
  from public.post_images pi where pi.post_id = p.id
) img on true;

comment on view public.v_post_feed is 'Existing feed read model with appended check-in activity kind and check-in id.';
