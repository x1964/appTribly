-- ===========================================================================
-- 0059 — Fix the audit target types written by 0058
--
-- `admin_actions.target_type` has a CHECK constraint allowing only
-- ('report', 'member', 'feedback') — the vocabulary 0041 established. 0058
-- wrote 'profile', 'post', 'comment' and 'tribe', which the constraint
-- rejects, so every suspension and content/community deletion would have
-- failed at the audit insert.
--
-- This migration:
--   1. Widens the CHECK to the full vocabulary, keeping the old values.
--   2. Re-creates the four 0058 write functions with corrected target types:
--      suspensions log as 'member' (same as verification and warnings), and
--      deletions log as 'post', 'comment' and 'community'.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0058
-- ===========================================================================

alter table public.admin_actions
  drop constraint admin_actions_target_type_valid;

alter table public.admin_actions
  add constraint admin_actions_target_type_valid
  check (target_type in ('report', 'member', 'feedback', 'post', 'comment', 'community'));

-- ---------------------------------------------------------------------------
-- Member suspension (target type 'member', matching profile.verified)
-- ---------------------------------------------------------------------------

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
    'member',
    '@' || v_username,
    case when p_suspend then btrim(p_reason) else null end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Content moderation
-- ---------------------------------------------------------------------------

create or replace function public.admin_delete_post(p_post uuid)
returns table (object_path text)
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

  select left(p.content, 80) into v_excerpt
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

-- ---------------------------------------------------------------------------
-- Community deletion
-- ---------------------------------------------------------------------------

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

  perform public.record_admin_action('community.deleted', 'community', v_name, null);
end;
$$;

-- Grants are preserved by `create or replace`, but restated so a database
-- that applied 0058 partially still ends up correct.
revoke all on function public.admin_set_member_suspension(uuid, boolean, text)
  from public, anon;
grant execute on function public.admin_set_member_suspension(uuid, boolean, text)
  to authenticated;
revoke all on function public.admin_delete_post(uuid) from public, anon;
grant execute on function public.admin_delete_post(uuid) to authenticated;
revoke all on function public.admin_delete_post_comment(uuid) from public, anon;
grant execute on function public.admin_delete_post_comment(uuid) to authenticated;
revoke all on function public.admin_delete_community(uuid) from public, anon;
grant execute on function public.admin_delete_community(uuid) to authenticated;
