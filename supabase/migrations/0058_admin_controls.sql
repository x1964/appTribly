-- ===========================================================================
-- 0058 — Real admin controls
--
--   1. `profiles.suspended_at`: a member suspension timestamp. Only a
--      platform admin may change it (trigger-protected, same pattern as
--      `verified_at` in 0037). While set, the member cannot publish posts or
--      comments (triggers below); reads are untouched.
--   2. Admin RPCs: suspend/unsuspend a member, delete a post or comment,
--      delete a community, browse recent content, list communities, and a
--      14-day analytics series. Every function re-checks
--      `is_platform_admin()` and derives the caller from `auth.uid()`.
--   3. `admin_directory` gains `suspended_at` so the Members tab can show and
--      manage suspensions. Its return type changes, so it is dropped and
--      recreated (grants re-applied).
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0057
-- ===========================================================================

-- ===========================================================================
-- 1. Member suspension
-- ===========================================================================

alter table public.profiles
  add column if not exists suspended_at timestamptz;

comment on column public.profiles.suspended_at is
  'Set only by admin_set_member_suspension() after platform-admin approval; while set, the member cannot publish posts or comments.';

create or replace function public.protect_profile_suspension()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.suspended_at is not null then
      raise exception 'PROFILE_SUSPENSION_ADMIN_ONLY' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.suspended_at is distinct from old.suspended_at
     and (
       auth.uid() is null
       or auth.uid() = new.id
       or not public.is_platform_admin()
     ) then
    raise exception 'PROFILE_SUSPENSION_ADMIN_ONLY' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_suspension() from public, anon, authenticated;

create trigger profiles_protect_suspension_insert
  before insert on public.profiles
  for each row
  execute function public.protect_profile_suspension();

create trigger profiles_protect_suspension_update
  before update of suspended_at on public.profiles
  for each row
  execute function public.protect_profile_suspension();

create or replace function public.admin_set_member_suspension(
  p_profile_id uuid,
  p_suspend boolean,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_username text;
  v_is_admin boolean;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_profile_id is null or p_suspend is null then
    raise exception 'SUSPENSION_INVALID' using errcode = '22023';
  end if;

  if p_profile_id = auth.uid() then
    raise exception 'CANNOT_SUSPEND_SELF' using errcode = '42501';
  end if;

  if p_suspend and (p_reason is null or char_length(btrim(p_reason)) < 5
                    or char_length(btrim(p_reason)) > 500) then
    raise exception 'SUSPENSION_REASON_REQUIRED' using errcode = '22023';
  end if;

  select p.username into v_username
  from public.profiles p
  where p.id = p_profile_id;

  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Suspending a platform admin is refused: it could lock the console out.
  select exists (select 1 from public.platform_admins a where a.user_id = p_profile_id)
    into v_is_admin;
  if p_suspend and v_is_admin then
    raise exception 'CANNOT_SUSPEND_ADMIN' using errcode = '42501';
  end if;

  update public.profiles
  set suspended_at = case when p_suspend then coalesce(suspended_at, now()) else null end
  where id = p_profile_id;

  perform public.record_admin_action(
    case when p_suspend then 'member.suspended' else 'member.unsuspended' end,
    'profile',
    v_username,
    case when p_suspend then btrim(p_reason) else null end
  );
end;
$$;

comment on function public.admin_set_member_suspension(uuid, boolean, text) is
  'Suspends or restores a member. Platform admins only; the caller comes from auth.uid(). Suspending requires a 5-500 character reason, which is kept in the audit log. While suspended_at is set, write triggers on posts and post_comments refuse new content from that member.';

revoke all on function public.admin_set_member_suspension(uuid, boolean, text)
  from public, anon;
grant execute on function public.admin_set_member_suspension(uuid, boolean, text)
  to authenticated;

-- While suspended, a member cannot publish. The trigger fires on the author's
-- own writes; reads are untouched so history stays visible.
create or replace function public.prevent_suspended_member_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.profiles p
    where p.id = new.author_id and p.suspended_at is not null
  ) then
    raise exception 'MEMBER_SUSPENDED' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_suspended_member_write() from public, anon, authenticated;

create trigger posts_block_suspended_author
  before insert or update on public.posts
  for each row execute function public.prevent_suspended_member_write();

create trigger post_comments_block_suspended_author
  before insert or update on public.post_comments
  for each row execute function public.prevent_suspended_member_write();

-- ===========================================================================
-- 2. Content moderation
-- ===========================================================================

-- Deletes one post and returns its picture object paths so the caller can
-- remove the storage objects (the database cannot reach the bucket). Likes,
-- comments, bookmarks and post_images rows cascade.
create or replace function public.admin_delete_post(p_post uuid)
returns table (object_path text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
  v_excerpt text;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select p.author_id, left(p.content, 80)
    into v_author, v_excerpt
  from public.posts p
  where p.id = p_post;

  if not found then
    raise exception 'POST_NOT_FOUND' using errcode = 'P0002';
  end if;

  return query
    select pi.object_path from public.post_images pi where pi.post_id = p_post;

  delete from public.posts where id = p_post;

  perform public.record_admin_action('post.deleted', 'post', v_excerpt, null);
end;
$$;

comment on function public.admin_delete_post(uuid) is
  'Platform-admin post deletion. Returns the post''s image object paths before deleting so the app can remove the storage objects; comments, likes and bookmarks cascade.';

revoke all on function public.admin_delete_post(uuid) from public, anon;
grant execute on function public.admin_delete_post(uuid) to authenticated;

create or replace function public.admin_delete_post_comment(p_comment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_excerpt text;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select left(c.content, 80) into v_excerpt
  from public.post_comments c
  where c.id = p_comment;

  if not found then
    raise exception 'COMMENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.post_comments where id = p_comment;

  perform public.record_admin_action('comment.deleted', 'comment', v_excerpt, null);
end;
$$;

revoke all on function public.admin_delete_post_comment(uuid) from public, anon;
grant execute on function public.admin_delete_post_comment(uuid) to authenticated;

-- Recent posts for the moderation queue, newest first.
create or replace function public.admin_recent_posts(p_limit integer default 30)
returns table (
  id uuid,
  author_username text,
  author_display_name text,
  excerpt text,
  comment_count bigint,
  like_count bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  return query
  select
    p.id,
    pr.username,
    pr.display_name,
    left(p.content, 140),
    (select count(*) from public.post_comments c where c.post_id = p.id),
    (select count(*) from public.post_likes l where l.post_id = p.id),
    p.created_at
  from public.posts p
  join public.profiles pr on pr.id = p.author_id
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
end;
$$;

revoke all on function public.admin_recent_posts(integer) from public, anon;
grant execute on function public.admin_recent_posts(integer) to authenticated;

create or replace function public.admin_recent_comments(p_limit integer default 30)
returns table (
  id uuid,
  post_id uuid,
  post_excerpt text,
  author_username text,
  author_display_name text,
  excerpt text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  return query
  select
    c.id,
    c.post_id,
    left(po.content, 100),
    pr.username,
    pr.display_name,
    left(c.content, 140),
    c.created_at
  from public.post_comments c
  join public.posts po on po.id = c.post_id
  join public.profiles pr on pr.id = c.author_id
  order by c.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
end;
$$;

revoke all on function public.admin_recent_comments(integer) from public, anon;
grant execute on function public.admin_recent_comments(integer) to authenticated;

-- ===========================================================================
-- 3. Community management
-- ===========================================================================

-- Same deletion as delete_community() (0046), but the platform admin is the
-- actor instead of the owner. Kept as a separate function so the owner-only
-- rule of the member-facing one stays untouched.
create or replace function public.admin_delete_community(p_tribe uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select t.name into v_name
  from public.tribes t
  where t.id = p_tribe;

  if not found then
    raise exception 'COMMUNITY_NOT_FOUND' using errcode = 'P0002';
  end if;

  delete from public.notifications n
   where n.subject_type = 'tribe'
     and n.subject_id = p_tribe;

  delete from public.posts p
   where p.tribe_id = p_tribe;

  delete from public.tribes t
   where t.id = p_tribe;

  perform public.record_admin_action('community.deleted', 'tribe', v_name, null);
end;
$$;

comment on function public.admin_delete_community(uuid) is
  'Platform-admin community deletion with the same cleanup as delete_community(): posts (and their comments, likes and pictures), memberships, chat, projects, tasks, gallery rows and links go with it; events are detached.';

revoke all on function public.admin_delete_community(uuid) from public, anon;
grant execute on function public.admin_delete_community(uuid) to authenticated;

-- Every community with the numbers an operator needs, newest first.
create or replace function public.admin_community_directory()
returns table (
  id uuid,
  slug text,
  name text,
  visibility text,
  owner_username text,
  owner_display_name text,
  member_count bigint,
  post_count bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  return query
  select
    t.id,
    t.slug,
    t.name,
    t.visibility,
    pr.username,
    pr.display_name,
    (select count(*) from public.tribe_memberships m
       where m.tribe_id = t.id and m.status = 'active'),
    (select count(*) from public.posts p where p.tribe_id = t.id),
    t.created_at
  from public.tribes t
  join public.profiles pr on pr.id = t.owner_id
  order by t.created_at desc
  limit 200;
end;
$$;

revoke all on function public.admin_community_directory() from public, anon;
grant execute on function public.admin_community_directory() to authenticated;

-- ===========================================================================
-- 4. Analytics
-- ===========================================================================

-- Two weeks of daily activity plus headline totals, as one jsonb document so
-- the overview can draw a real chart without a second round trip.
create or replace function public.admin_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_daily jsonb;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_to_json(d) order by d.day), '[]'::jsonb)
    into v_daily
  from (
    select
      gs.day::date as day,
      (select count(*) from public.profiles p
         where p.created_at >= gs.day and p.created_at < gs.day + interval '1 day') as new_members,
      (select count(*) from public.posts p
         where p.created_at >= gs.day and p.created_at < gs.day + interval '1 day') as posts,
      (select count(*) from public.post_comments c
         where c.created_at >= gs.day and c.created_at < gs.day + interval '1 day') as comments
    from generate_series(
      (now() - interval '13 days')::date,
      now()::date,
      interval '1 day'
    ) as gs(day)
  ) d;

  return jsonb_build_object(
    'daily', v_daily,
    'totals', jsonb_build_object(
      'members', (select count(*) from public.profiles),
      'members_7d', (select count(*) from public.profiles
                       where created_at >= now() - interval '7 days'),
      'posts_7d', (select count(*) from public.posts
                    where created_at >= now() - interval '7 days'),
      'comments_30d', (select count(*) from public.post_comments
                         where created_at >= now() - interval '30 days'),
      'suspended', (select count(*) from public.profiles
                      where suspended_at is not null)
    )
  );
end;
$$;

comment on function public.admin_analytics() is
  'Platform-admin analytics: headline totals plus a 14-day daily series (new members, posts, comments) for the overview chart.';

revoke all on function public.admin_analytics() from public, anon;
grant execute on function public.admin_analytics() to authenticated;

-- ===========================================================================
-- 5. Member directory gains suspension state
-- ===========================================================================
-- The return type changes, so the function is dropped and recreated; the
-- grants from 0041 are re-applied below.

drop function public.admin_directory(text);

create function public.admin_directory(p_query text)
returns table (
  profile_id uuid,
  username text,
  display_name text,
  is_verified boolean,
  is_admin boolean,
  is_suspended boolean,
  suspended_at timestamptz,
  city text,
  country text,
  joined_at timestamptz,
  post_count bigint,
  warning_count bigint,
  open_report_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := lower(btrim(coalesce(p_query, '')));
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if char_length(v_query) > 80 then
    raise exception 'PROFILE_SEARCH_INVALID' using errcode = '22023';
  end if;

  return query
  select
    p.id,
    p.username,
    p.display_name,
    p.verified_at is not null,
    exists (select 1 from public.platform_admins a where a.user_id = p.id),
    p.suspended_at is not null,
    p.suspended_at,
    p.city,
    p.country,
    p.created_at,
    (select count(*) from public.posts po where po.author_id = p.id),
    (select count(*) from public.member_warnings w where w.recipient_id = p.id),
    (select count(*) from public.user_reports ur
       where ur.subject_type = 'profile' and ur.subject_id = p.id and ur.status = 'open')
  from public.profiles p
  where p.id <> auth.uid()
    and (
      v_query = ''
      or strpos(lower(p.username), v_query) > 0
      or strpos(lower(p.display_name), v_query) > 0
    )
  order by
    (v_query <> '' and lower(p.username) = v_query) desc,
    (p.suspended_at is not null) desc,
    (p.verified_at is not null) desc,
    p.created_at desc
  limit case when v_query = '' then 8 else 30 end;
end;
$$;

comment on function public.admin_directory(text) is
  'Member directory for the admin console: identity, verification, admin and suspension state, location, join date and activity counts. Platform admins only.';

revoke all on function public.admin_directory(text) from public, anon;
grant execute on function public.admin_directory(text) to authenticated;
