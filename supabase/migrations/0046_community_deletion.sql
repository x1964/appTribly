-- ===========================================================================
-- 0046 - Deleting a community
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A community could be created but never removed. `tribes_delete_owner` in 0001
-- allowed the owner to delete the row directly, but a deletion is not one row:
-- memberships, chat, projects, tasks, the gallery, password joins, affiliations
-- and attempt records all hang off it, and the community's posts must not be
-- left behind as detached rows (see below).
--
-- `delete_community()` is the one write that does it. It is deliberately
-- narrower than the old policy: only the owner may delete, and only through this
-- function. The function is SECURITY DEFINER because it removes rows the caller
-- cannot (and should not be able to) delete directly, but it re-derives the
-- caller from `auth.uid()` and never accepts an identity from the form.
--
-- What happens to the content
-- ---------------------------
-- * memberships, chat messages, projects, tasks, gallery rows, join passwords,
--   join attempts and affiliations cascade with the row (their foreign keys say
--   `on delete cascade`);
-- * the community's posts are deleted with it, together with their comments,
--   likes, bookmarks and picture rows. `posts.tribe_id` is `on delete set null`,
--   so leaving them behind would turn a former `community_only` post into a
--   `tribe_id is null` row; the 0033 policy's standalone arm would then make it
--   readable by anybody at its permalink. Deleting the workspace deletes its
--   writing, and the settings page says so before the confirmation;
-- * `cowork_sessions.community_id` is `on delete set null`, so an event keeps
--   its own identity instead of disappearing with the community;
-- * notifications that name the community as their subject have no foreign key
--   (0010 stores a polymorphic `subject_id`), so they are removed here; leaving
--   them would leave a link to a page that no longer exists;
-- * Storage objects are NOT deleted here. They live in the Storage API, not in
--   a table this function owns; the Server Action removes the known cover,
--   avatar and gallery objects through the Storage API before calling this
--   function, while the caller is still the owner of a community that exists.
--
-- One new function and its grants. The old owner-only DELETE policy and the
-- DELETE privilege are removed, so this function is the only way to delete a
-- community.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0045
-- ===========================================================================

create or replace function public.delete_community(p_tribe_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_owner_id uuid;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  select t.owner_id
    into v_owner_id
  from public.tribes t
  where t.id = p_tribe_id;

  if not found then
    raise exception 'COMMUNITY_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Deleting somebody else's community is reported as a refusal, not as
  -- "not found": the caller already knows the community exists because they
  -- reached this control from its settings page. Only an owner may pass.
  if v_owner_id <> v_caller then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  -- The subject is not a foreign key (0010), so the cleanup is explicit.
  delete from public.notifications n
   where n.subject_type = 'tribe'
     and n.subject_id = p_tribe_id;

  -- A community's posts belong to the community. Deleting them here (rather
  -- than letting `posts.tribe_id` go null through `on delete set null`) is what
  -- stops a former community-only post from becoming a public permalink: with no
  -- community left, the 0033 policy's `tribe_id is null` arm would otherwise let
  -- anybody read it at /feed/<id>. Their comments, likes, bookmarks and picture
  -- rows cascade with them. Events are different: their link is detached, not
  -- deleted.
  delete from public.posts p
   where p.tribe_id = p_tribe_id;

  -- Everything else with a foreign key to the community cascades: memberships,
  -- chat, projects, tasks, gallery rows, join password, attempts, affiliations.
  delete from public.tribes t
   where t.id = p_tribe_id;
end;
$$;

comment on function public.delete_community(uuid) is
  'Deletes one community and everything that belongs to it: posts (with their comments, likes and pictures), memberships, chat, projects, tasks, gallery rows and links. Owner only; the caller comes from auth.uid(). Events are detached, not deleted.';

-- Only a signed-in caller may attempt it; the function itself checks ownership.
revoke execute on function public.delete_community(uuid) from public, anon;
grant execute on function public.delete_community(uuid) to authenticated;

-- The old owner-only DELETE policy is replaced by the function above. Removing
-- it keeps direct table deletes impossible: a caller can no longer skip the
-- notification cleanup and the ownership rule that the function enforces.
drop policy if exists tribes_delete_owner on public.tribes;

revoke delete on public.tribes from authenticated;
