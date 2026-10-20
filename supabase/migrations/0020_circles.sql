-- ===========================================================================
-- 0020 — Circles
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Connections already shows the people a member is friends with. A circle is a
-- smaller, private grouping of those friends — "coffee people", "work buddies",
-- "the ones I travel with" — with a name, a colour its owner chooses and a small
-- icon. It is not a community: a circle has no feed, no chat, no join flow and no
-- second membership system. It is a personal shelf the owner arranges.
--
-- The only member who can read a circle is the owner. The friends in it are not
-- told they were added and cannot read the circle; they remain ordinary friends.
-- That is deliberate for this first version: grouping somebody is a low-stakes
-- act only while the grouping stays private. A shared circle needs an invitation
-- and an answer, and that is a different feature.
--
-- What this migration adds
-- ------------------------
--   * public.circles         — one row per circle, owned by one member.
--   * public.circle_members  — the owner plus the accepted friends they picked.
--   * two caller-scoped read models for the Connections page and a circle page.
--   * two SECURITY DEFINER functions for the only two writes: create and delete.
--     Both re-derive the caller from auth.uid(); neither takes an owner argument.
--
-- What it deliberately does not do
-- --------------------------------
--   * No row on an existing table is touched.
--   * No circle, member or colour is seeded or invented.
--   * No table gets an INSERT, UPDATE or DELETE policy. The tables are readable
--     by their owner and writable only through the functions below.
--   * A friend can only be added when the friendship is accepted at the moment
--     the circle is created. The database checks it again.
--
-- Apply after 0019:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

create table public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  color text not null,
  icon text not null default 'people',
  created_at timestamptz not null default now(),

  constraint circles_name_length check (char_length(btrim(name)) between 2 and 40),
  constraint circles_color_valid check (color in (
    '#be185d', '#7e22ce', '#047857', '#0369a1',
    '#b45309', '#c2410c', '#0f766e', '#4338ca'
  )),
  constraint circles_icon_valid check (icon in (
    'people', 'coffee', 'star', 'heart', 'beach', 'target',
    'seedling', 'palette', 'idea', 'headphones', 'run', 'food'
  ))
);

comment on table public.circles is
  'A private grouping of the owner''s friends. Only the owner can read it; the friends in it are never notified.';
comment on column public.circles.color is
  'One of the eight values in CIRCLE_COLORS (src/lib/constants.ts), chosen by the owner.';
comment on column public.circles.icon is
  'A stable slug in CIRCLE_ICONS; the interface maps it to an emoji.';

create index circles_owner_created_idx
  on public.circles (owner_id, created_at desc);

create table public.circle_members (
  circle_id uuid not null references public.circles (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now(),

  primary key (circle_id, member_id)
);

comment on table public.circle_members is
  'The owner and the accepted friends they grouped. Readable only through the owning circle; writable only by create_circle.';

create index circle_members_member_idx
  on public.circle_members (member_id);


-- ---------------------------------------------------------------------------
-- 1. Row Level Security
-- ---------------------------------------------------------------------------
--
-- The owner is the whole visibility rule. No actor argument exists anywhere in
-- this feature, so a browser cannot ask "show me somebody else's circle": the
-- policy compares the circle's owner column to auth.uid() itself.

alter table public.circles enable row level security;
alter table public.circle_members enable row level security;

create policy circles_select_own on public.circles
  for select to authenticated
  using (owner_id = auth.uid());

-- A circle member row is readable only when the circle around it is the caller's.
-- The EXISTS is evaluated against public.circles, whose own policy is above, so
-- this is caller-scoped twice over.
create policy circle_members_select_own on public.circle_members
  for select to authenticated
  using (
    circle_id in (
      select c.id
      from public.circles c
      where c.owner_id = auth.uid()
    )
  );


-- ---------------------------------------------------------------------------
-- 2. The two writes
-- ---------------------------------------------------------------------------

-- Create one circle, its owner membership and the accepted friends picked for
-- it, in one transaction. The caller is re-derived; the member ids are untrusted
-- input and every one is checked against the friendship table.
create or replace function public.create_circle(
  p_name text,
  p_color text,
  p_icon text,
  p_member_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_member_ids uuid[] := coalesce(p_member_ids, '{}'::uuid[]);
  v_circle_id uuid;
  v_member uuid;
  v_friend_count integer;
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 40 then
    raise exception 'CIRCLE_NAME_INVALID' using errcode = '22023';
  end if;

  if p_color is null or p_color not in (
    '#be185d', '#7e22ce', '#047857', '#0369a1',
    '#b45309', '#c2410c', '#0f766e', '#4338ca'
  ) then
    raise exception 'CIRCLE_COLOR_INVALID' using errcode = '22023';
  end if;

  if p_icon is null or p_icon not in (
    'people', 'coffee', 'star', 'heart', 'beach', 'target',
    'seedling', 'palette', 'idea', 'headphones', 'run', 'food'
  ) then
    raise exception 'CIRCLE_ICON_INVALID' using errcode = '22023';
  end if;

  -- The owner counts towards the limit, so at most 23 friends can be added.
  select count(distinct member_id)
  into v_friend_count
  from unnest(v_member_ids) as member_id
  where member_id is not null
    and member_id <> v_viewer;

  if v_friend_count > 23 then
    raise exception 'CIRCLE_MEMBERS_LIMIT' using errcode = '22023';
  end if;

  insert into public.circles (owner_id, name, color, icon)
  values (v_viewer, v_name, p_color, p_icon)
  returning id into v_circle_id;

  insert into public.circle_members (circle_id, member_id)
  values (v_circle_id, v_viewer);

  for v_member in
    select distinct member_id
    from unnest(v_member_ids) as member_id
    where member_id is not null
      and member_id <> v_viewer
  loop
    -- A circle may only contain people the caller is actually friends with at
    -- this moment. A public profile is not enough: friendship is the permission.
    if not exists (
      select 1
      from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = v_viewer and f.addressee_id = v_member)
          or (f.requester_id = v_member and f.addressee_id = v_viewer)
        )
    ) then
      raise exception 'CIRCLE_MEMBER_NOT_FRIEND' using errcode = '42501';
    end if;

    insert into public.circle_members (circle_id, member_id)
    values (v_circle_id, v_member)
    on conflict (circle_id, member_id) do nothing;
  end loop;

  return v_circle_id;
end;
$$;

comment on function public.create_circle(text, text, text, uuid[]) is
  'Creates a private circle owned by the caller. The owner is added automatically; every other member must be an accepted friend. Returns the new circle id.';

-- Delete one circle and, by cascade, its member rows. The WHERE clause is the
-- authorization rule: somebody else's id simply matches no row.
create or replace function public.delete_circle(p_circle uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_viewer uuid := auth.uid();
begin
  if v_viewer is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  delete from public.circles
  where id = p_circle
    and owner_id = v_viewer;

  if not found then
    raise exception 'CIRCLE_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.delete_circle(uuid) is
  'Deletes one of the caller''s own circles. Refuses by the stable name CIRCLE_NOT_FOUND for an unknown or somebody else''s id.';


-- ---------------------------------------------------------------------------
-- 3. Read models
-- ---------------------------------------------------------------------------
--
-- `v_circle_list` is the card: identity plus a count of the members the caller
-- can actually see. The count goes through profile_is_readable so an unfriended
-- member who has since gone private stops inflating a number the page cannot
-- back up with a face.
create or replace view public.v_circle_list
with (security_invoker = true)
as
select
  c.id,
  c.owner_id,
  c.name,
  c.color,
  c.icon,
  c.created_at,
  (
    select count(*)::integer
    from public.circle_members cm
    where cm.circle_id = c.id
      and public.profile_is_readable(cm.member_id)
  ) as member_count
from public.circles c;

comment on view public.v_circle_list is
  'The caller''s own circles with the real number of members they can read. Never returns a circle owned by another member.';

-- `v_circle_member_list` is the face row inside a circle and the detail page.
-- The profiles join and profile_is_readable keep the same rule as the count.
create or replace view public.v_circle_member_list
with (security_invoker = true)
as
select
  cm.circle_id,
  cm.member_id,
  cm.added_at,
  (c.owner_id = cm.member_id) as is_owner,
  p.username,
  p.display_name,
  p.avatar_path
from public.circle_members cm
join public.circles c on c.id = cm.circle_id
join public.profiles p on p.id = cm.member_id
where public.profile_is_readable(cm.member_id);

comment on view public.v_circle_member_list is
  'The owner and friends in a circle, with the member summary the page draws. Caller-scoped by RLS on circles and circle_members.';


-- ---------------------------------------------------------------------------
-- 4. Privileges (explicit: never rely on project defaults — see 0003)
-- ---------------------------------------------------------------------------

-- Read your own rows, change none of them directly: create/delete are functions.
grant select on public.circles to authenticated;
revoke insert, update, delete on public.circles from anon, authenticated;
revoke all on public.circles from anon;

grant select on public.circle_members to authenticated;
revoke insert, update, delete on public.circle_members from anon, authenticated;
revoke all on public.circle_members from anon;

grant select on public.v_circle_list to authenticated;
revoke all on public.v_circle_list from anon;

grant select on public.v_circle_member_list to authenticated;
revoke all on public.v_circle_member_list from anon;

revoke execute on function public.create_circle(text, text, text, uuid[]) from public, anon;
revoke execute on function public.delete_circle(uuid) from public, anon;

grant execute on function public.create_circle(text, text, text, uuid[]) to authenticated;
grant execute on function public.delete_circle(uuid) to authenticated;
