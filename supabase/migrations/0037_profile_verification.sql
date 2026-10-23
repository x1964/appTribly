-- ===========================================================================
-- 0037 — Administrator-approved profile verification
-- ===========================================================================
--
-- Verification is a database fact, not a public-profile field a member can
-- write. Platform admins approve or revoke it through the guarded RPC below.
-- The profile read model exposes only the resulting boolean, not the approval
-- timestamp.
-- ===========================================================================

alter table public.profiles
  add column if not exists verified_at timestamptz;

comment on column public.profiles.verified_at is
  'Set only by admin_set_profile_verification() after platform-admin approval; null means this profile is not verified.';

create or replace function public.protect_profile_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.verified_at is not null then
      raise exception 'PROFILE_VERIFICATION_ADMIN_ONLY' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.verified_at is distinct from old.verified_at
     and (
       auth.uid() is null
       or auth.uid() = new.id
       or not public.is_platform_admin()
     ) then
    raise exception 'PROFILE_VERIFICATION_ADMIN_ONLY' using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.protect_profile_verification() from public, anon, authenticated;

create trigger profiles_protect_verification_insert
  before insert on public.profiles
  for each row
  execute function public.protect_profile_verification();

create trigger profiles_protect_verification_update
  before update of verified_at on public.profiles
  for each row
  execute function public.protect_profile_verification();

create or replace function public.admin_set_profile_verification(
  p_profile_id uuid,
  p_verified boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_profile_id = auth.uid() then
    raise exception 'PROFILE_CANNOT_VERIFY_SELF' using errcode = '42501';
  end if;

  if p_verified is null then
    raise exception 'PROFILE_VERIFICATION_INVALID' using errcode = '22023';
  end if;

  update public.profiles
  set verified_at = case when p_verified then coalesce(verified_at, now()) else null end
  where id = p_profile_id;

  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.admin_set_profile_verification(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_set_profile_verification(uuid, boolean)
  to authenticated;

create or replace function public.admin_search_profiles(p_query text)
returns table (
  profile_id uuid,
  username text,
  display_name text,
  is_verified boolean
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

  if char_length(v_query) < 2 then
    return;
  end if;

  return query
  select
    p.id,
    p.username,
    p.display_name,
    p.verified_at is not null
  from public.profiles p
  where p.id <> auth.uid()
    and (
     strpos(lower(p.username), v_query) > 0
     or strpos(lower(p.display_name), v_query) > 0
    )
  order by
    (lower(p.username) = v_query) desc,
    (p.verified_at is not null),
    lower(p.username)
  limit 30;
end;
$$;

revoke all on function public.admin_search_profiles(text) from public, anon;
grant execute on function public.admin_search_profiles(text) to authenticated;

create or replace view public.v_profile_detail
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  p.avatar_path,
  public.is_following(auth.uid(), p.id) as is_followed_by_viewer,
  public.follower_count(p.id) as follower_count,
  public.following_count(p.id) as following_count,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.friend_count(p.id) as friend_count,
  p.occupation,
  p.country,
  p.birth_date,
  (p.verified_at is not null) as is_verified
from public.profiles p;

comment on view public.v_profile_detail is
  'Profile page and editor read model. Visibility is decided by RLS on public.profiles; the follow and friendship columns describe the viewer''s own relationship to the profile. is_verified is true only after platform-admin approval (0037).';
