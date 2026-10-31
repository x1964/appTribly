-- ===========================================================================
-- 0053 — Atomic post like mutation
-- ===========================================================================
--
-- A like toggle must be one database operation. The caller supplies only the
-- desired end state; the function re-derives the member from auth.uid(),
-- checks post visibility, writes at most that member's row, and returns the
-- authoritative state and count after the write.
--
-- This also avoids requiring a client DELETE statement to read filter columns.
-- The narrow SELECT grants in 0052 remain necessary for bookmarks and follows.
--
-- Apply with:
--
--   supabase db push
-- ===========================================================================

create or replace function public.set_post_like(
  p_post_id uuid,
  p_liked boolean
)
returns table (
  active boolean,
  like_count integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member uuid := auth.uid();
begin
  if v_member is null then
    raise exception 'UNAUTHENTICATED' using errcode = 'P0001';
  end if;

  if not public.post_is_visible(p_post_id) then
    raise exception 'POST_NOT_FOUND' using errcode = 'P0001';
  end if;

  if p_liked then
    insert into public.post_likes (post_id, user_id)
    values (p_post_id, v_member)
    on conflict (post_id, user_id) do nothing;
  else
    delete from public.post_likes
    where post_id = p_post_id
      and user_id = v_member;
  end if;

  return query
  select
    public.post_is_liked_by(p_post_id, v_member),
    public.post_like_count(p_post_id);
end;
$$;

comment on function public.set_post_like(uuid, boolean) is
  'Atomically sets the caller''s like state for one visible post and returns the authoritative state and count.';

revoke execute on function public.set_post_like(uuid, boolean) from public;
grant execute on function public.set_post_like(uuid, boolean) to authenticated;
