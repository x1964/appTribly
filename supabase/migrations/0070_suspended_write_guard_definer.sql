-- 0070: fix suspended-member write guard running with caller privileges.
--
-- `prevent_suspended_member_write()` (0058) is a `security invoker` trigger
-- function that reads `profiles.suspended_at`. Since 0048, `authenticated`
-- holds only column-level SELECT on `profiles` and `suspended_at` is not in
-- the granted list (deliberately — suspension state is read only through admin
-- definer functions). As a result every INSERT/UPDATE on `posts` and
-- `post_comments` failed with `permission denied for table profiles`
-- (SQLSTATE 42501) for every member, surfacing in the app as
-- "You do not have permission to do that."
--
-- The function only reads suspension state and raises a stable error name; it
-- never returns data to the caller, so running it as the definer leaks
-- nothing. EXECUTE stays revoked from all roles — it can only fire as a
-- trigger.

create or replace function public.prevent_suspended_member_write()
returns trigger
language plpgsql
security definer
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
