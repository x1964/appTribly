-- ===========================================================================
-- 0007 — The tribe workspace: chat, projects, tasks and invitations
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A tribe was a page: a description, a member list and a way in. It could not be
-- *used*. This migration gives it the three things a team needs — a place to
-- talk, a place to record what is being built, and a way to invite the people
-- who should be there.
--
-- Three decisions are worth writing down, because each one changes a rule the
-- product already had.
--
-- 1. `invite_only` is a third visibility, and it is not a cosmetic one.
--    Until now "private" meant two different things at once: the tribe is not in
--    the public directory, and asking to join sends a request. Splitting them
--    gives invite-only tribes a real guarantee: the insert policy below only
--    accepts a self-service row (`active` for public, `pending` for private), so
--    a crafted request cannot ask to join an invite-only tribe at all. Getting
--    in requires a moderator to create the row.
--
-- 2. Invitations are a membership status, not a second table. `invited` joins
--    `active` and `pending` on `tribe_memberships`, so "everyone connected to
--    this tribe" is still one row per (tribe, member) and the primary key still
--    makes duplicates impossible. Accepting is an UPDATE from `invited` to
--    `active`; declining is a DELETE. Both go through one `security definer`
--    function that re-derives the caller from `auth.uid()`, because the table has
--    no UPDATE policy by design (a member must never be able to promote
--    themselves by writing a row).
--
--    An invited member can *see* the tribe they were invited to — otherwise
--    there would be nothing to accept — and nothing else: reading messages,
--    projects and tasks all require `active` membership.
--
-- 3. Chat is append-only. `tribe_messages` has `created_at` and no `updated_at`,
--    `authenticated` is granted no UPDATE privilege, and there is no UPDATE
--    policy: a message cannot be rewritten by its author or by a moderator.
--    Deletion is allowed (the author, or a moderator moderating their tribe) and
--    is the only way to change the record. Message editing is deliberately
--    deferred - see docs/PRODUCT_SPEC.md.
--
--    Each message also carries a `client_id`: the composer generates it, the
--    unique index below makes the send idempotent, and the chat list uses it to
--    recognise the same message arriving twice - once as an optimistic echo and
--    once over Realtime. That is what keeps a fast typist from seeing their own
--    sentence appear two times.
--
-- What this migration does NOT do
-- -------------------------------
-- It does not rename, move or re-type anything that already exists, and it does
-- not rewrite `tribe_memberships`: `invited_by` is a new nullable column and the
-- two CHECK constraints it widens are strict supersets of the old ones. Every
-- row a member can see today they can still see.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0006
--
-- The last statement adds `tribe_messages` to the `supabase_realtime`
-- publication, guarded, so that Realtime can deliver new messages. On a project
-- where that publication does not exist the statement is skipped and the chat
-- still works: it falls back to reading on navigation (see docs/SETUP.md).
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Invite-only tribes, and the invitation status
-- ---------------------------------------------------------------------------

alter table public.tribes
  drop constraint if exists tribes_visibility_valid;

alter table public.tribes
  add constraint tribes_visibility_valid
  check (visibility in ('public', 'private', 'invite_only'));

comment on column public.tribes.visibility is
  'public: anyone may join. private: anyone may ask to join. invite_only: a moderator must invite.';

alter table public.tribe_memberships
  drop constraint if exists tribe_memberships_status_valid;

alter table public.tribe_memberships
  add constraint tribe_memberships_status_valid
  check (status in ('active', 'pending', 'invited'));

-- Who invited this member. Null for every row that was not created by the invite
-- function (self-service joins, requests, the owner row).
alter table public.tribe_memberships
  add column if not exists invited_by uuid references public.profiles (id) on delete set null;

comment on column public.tribe_memberships.invited_by is
  'The moderator who invited this member; null when the row came from the member themselves.';

comment on column public.tribe_memberships.status is
  'active: a member. pending: asked to join, waiting for a moderator. invited: a moderator asked, waiting for the member.';


-- ---------------------------------------------------------------------------
-- 2. Visibility helpers (definer: asked from RLS policies on other tables)
-- ---------------------------------------------------------------------------

create or replace function public.tribe_visibility(tribe uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select t.visibility from public.tribes t where t.id = tribe;
$$;

comment on function public.tribe_visibility(uuid) is
  'The stored visibility of a tribe, or null when it does not exist. Used by the membership insert policy.';

-- An invitation is only visible to the member it was sent to, so the tribes
-- policy needs a plain yes/no answer rather than a join.
create or replace function public.is_invited_to_tribe(tribe uuid, member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select member is not null
     and exists (
       select 1 from public.tribe_memberships m
       where m.tribe_id = tribe and m.user_id = member and m.status = 'invited'
     );
$$;

comment on function public.is_invited_to_tribe(uuid, uuid) is
  'True when the member holds an unanswered invitation to the tribe. Nothing but the tribe row itself is readable on this basis.';


-- ---------------------------------------------------------------------------
-- 3. Policies that the new visibility changes
-- ---------------------------------------------------------------------------

-- An invited member must be able to open the tribe in order to answer. Every
-- other read (messages, projects, tasks, members) still requires an active row.
drop policy if exists tribes_select_visible on public.tribes;

create policy tribes_select_visible on public.tribes
  for select to authenticated
  using (
    visibility = 'public'
    or owner_id = auth.uid()
    or public.is_active_tribe_member(id, auth.uid())
    or public.is_invited_to_tribe(id, auth.uid())
  );

-- The one place a stranger may add themselves. `invite_only` is deliberately
-- absent: there is no status a member could submit to get into one.
drop policy if exists tribe_memberships_insert_self on public.tribe_memberships;

create policy tribe_memberships_insert_self on public.tribe_memberships
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and role = 'member'
    and (
      (status = 'active' and public.tribe_visibility(tribe_id) = 'public')
      or (status = 'pending' and public.tribe_visibility(tribe_id) = 'private')
    )
  );


-- ---------------------------------------------------------------------------
-- 4. Invitations
-- ---------------------------------------------------------------------------

-- Invite an existing member by username (owner or moderator).
--
-- Inviting somebody who already asked to join approves them instead of erroring:
-- that is what the moderator means, and it is the only reading that does not
-- leave a member stuck with an unanswered request.
create or replace function public.invite_tribe_member(p_tribe_id uuid, p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_target uuid;
  v_status text;
begin
  if not public.can_moderate_tribe(p_tribe_id, v_caller) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  if p_username is null or btrim(p_username) = '' then
    raise exception 'INVITE_TARGET_REQUIRED' using errcode = 'P0001';
  end if;

  select p.id into v_target
  from public.profiles p
  where p.username = lower(btrim(p_username));

  if v_target is null then
    raise exception 'INVITEE_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_target = v_caller then
    raise exception 'CANNOT_INVITE_SELF' using errcode = 'P0001';
  end if;

  select m.status into v_status
  from public.tribe_memberships m
  where m.tribe_id = p_tribe_id and m.user_id = v_target;

  if v_status = 'active' then
    raise exception 'ALREADY_MEMBER' using errcode = 'P0001';
  elsif v_status = 'invited' then
    raise exception 'ALREADY_INVITED' using errcode = 'P0001';
  elsif v_status = 'pending' then
    update public.tribe_memberships m
    set status = 'active', joined_at = now(), updated_at = now()
    where m.tribe_id = p_tribe_id and m.user_id = v_target;
  else
    insert into public.tribe_memberships (tribe_id, user_id, role, status, invited_by)
    values (p_tribe_id, v_target, 'member', 'invited', v_caller);
  end if;
end;
$$;

comment on function public.invite_tribe_member(uuid, text) is
  'Moderator only. Creates an invited membership, or approves an outstanding request. Never grants a role above member.';

-- Withdraw an invitation that has not been answered (owner or moderator).
create or replace function public.withdraw_tribe_invitation(p_tribe_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.can_moderate_tribe(p_tribe_id, auth.uid()) then
    raise exception 'NOT_AUTHORIZED' using errcode = '42501';
  end if;

  delete from public.tribe_memberships m
  where m.tribe_id = p_tribe_id and m.user_id = p_user_id and m.status = 'invited';

  if not found then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

-- The invitee answers. The caller is taken from the session, so nobody can
-- accept an invitation addressed to somebody else.
create or replace function public.respond_tribe_invitation(p_tribe_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if p_accept then
    update public.tribe_memberships m
    set status = 'active', joined_at = now(), updated_at = now()
    where m.tribe_id = p_tribe_id and m.user_id = v_caller and m.status = 'invited';
  else
    delete from public.tribe_memberships m
    where m.tribe_id = p_tribe_id and m.user_id = v_caller and m.status = 'invited';
  end if;

  if not found then
    raise exception 'INVITATION_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

comment on function public.respond_tribe_invitation(uuid, boolean) is
  'The invitee accepts (status becomes active) or declines (the row is removed). The caller is auth.uid(), never a parameter.';


-- ---------------------------------------------------------------------------
-- 5. Chat
-- ---------------------------------------------------------------------------

create table public.tribe_messages (
  id uuid primary key default gen_random_uuid(),
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  client_id uuid,
  created_at timestamptz not null default now(),

  constraint tribe_messages_body_length check (char_length(body) between 1 and 2000),
  constraint tribe_messages_body_not_blank check (btrim(body) <> '')
);

comment on table public.tribe_messages is
  'Append-only chat inside a tribe. Readable by active members only; a message cannot be edited after it is sent.';
comment on column public.tribe_messages.client_id is
  'Idempotency key from the composer. Makes a retried send harmless and lets the chat list recognise its own optimistic echo.';

-- Newest-first paging for one tribe is the only read pattern: the tie-break on id
-- keeps keyset pagination stable when two messages share a timestamp.
create index tribe_messages_tribe_created_idx
  on public.tribe_messages (tribe_id, created_at desc, id desc);

-- The per-minute abuse guard counts a member's messages across all tribes.
create index tribe_messages_author_created_idx
  on public.tribe_messages (author_id, created_at desc);

create unique index tribe_messages_client_id_idx
  on public.tribe_messages (tribe_id, client_id)
  where client_id is not null;

-- Deliberately generous, like the post and comment limits: it stops a script,
-- not a person. Mirrored by CHAT_RATE_LIMITS in src/lib/constants.ts.
create or replace function public.enforce_tribe_message_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
  from public.tribe_messages m
  where m.author_id = new.author_id
    and m.created_at > now() - interval '1 minute';

  if v_recent >= 20 then
    raise exception 'MESSAGE_RATE_LIMITED' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

comment on function public.enforce_tribe_message_rate_limit() is
  'Rejects more than 20 messages per minute per author. Definer rights: the count must see every message, not only the ones RLS would show.';

create trigger tribe_messages_enforce_rate_limit
  before insert on public.tribe_messages
  for each row execute function public.enforce_tribe_message_rate_limit();

alter table public.tribe_messages enable row level security;

create policy tribe_messages_select_member on public.tribe_messages
  for select to authenticated
  using (public.is_active_tribe_member(tribe_id, auth.uid()));

create policy tribe_messages_insert_member on public.tribe_messages
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_active_tribe_member(tribe_id, auth.uid())
  );

-- Delete your own message. No UPDATE policy and no UPDATE privilege exist: a
-- message is either what was sent or it is gone.
create policy tribe_messages_delete_own on public.tribe_messages
  for delete to authenticated
  using (author_id = auth.uid());

-- A moderator moderates their own tribe. This is the one case where a member may
-- remove a message they did not write, and it is recorded in the audit trail by
-- the deleting user's JWT rather than by a column this table does not have.
create policy tribe_messages_delete_moderator on public.tribe_messages
  for delete to authenticated
  using (public.can_moderate_tribe(tribe_id, auth.uid()));

-- One message with the author resolved. A LEFT join on purpose: a message must
-- not disappear from the conversation because its author later set their profile
-- to private. The name is withheld instead, and the interface says so.
create or replace view public.v_tribe_message_list
with (security_invoker = true)
as
select
  m.id,
  m.tribe_id,
  m.author_id,
  m.client_id,
  m.body,
  m.created_at,
  p.username as author_username,
  p.display_name as author_display_name,
  p.avatar_path as author_avatar_path,
  (m.author_id = auth.uid()) as is_author
from public.tribe_messages m
left join public.profiles p on p.id = m.author_id;

comment on view public.v_tribe_message_list is
  'Chat messages with the author resolved; RLS on tribe_messages decides which rows exist for the viewer.';


-- ---------------------------------------------------------------------------
-- 6. Shared projects
-- ---------------------------------------------------------------------------

create table public.tribe_projects (
  id uuid primary key default gen_random_uuid(),
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  title text not null,
  summary text not null,
  status text not null default 'planning',
  repo_url text,
  tech_tags text[] not null default '{}',
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tribe_projects_title_length check (char_length(title) between 3 and 80 and btrim(title) <> ''),
  constraint tribe_projects_summary_length check (char_length(summary) between 10 and 1000 and btrim(summary) <> ''),
  constraint tribe_projects_status_valid check (status in ('planning', 'active', 'shipped', 'paused')),
  constraint tribe_projects_repo_url_format
    check (repo_url is null or (repo_url ~ '^https://' and char_length(repo_url) <= 200)),
  constraint tribe_projects_tech_tags_size check (cardinality(tech_tags) <= 8)
);

comment on table public.tribe_projects is
  'The one thing a tribe is building (or the few). Lightweight on purpose: a board of projects is a full product of its own.';
comment on column public.tribe_projects.repo_url is
  'Optional https:// link. sql CHECK plus the Zod schema: a javascript: or data: URL is refused inside the database.';

create index tribe_projects_tribe_created_idx
  on public.tribe_projects (tribe_id, created_at desc);

create trigger tribe_projects_set_updated_at
  before update on public.tribe_projects
  for each row execute function public.set_updated_at();

-- Technology tags must exist in the skill catalogue, exactly like tribe tags.
create or replace function public.validate_project_tech_tags()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if exists (
    select 1 from unnest(new.tech_tags) as tag
    where not exists (select 1 from public.skills s where s.slug = tag)
  ) then
    raise exception 'PROJECT_TAG_UNKNOWN' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger tribe_projects_validate_tech_tags
  before insert or update of tech_tags on public.tribe_projects
  for each row execute function public.validate_project_tech_tags();

-- The owner is a member of the tribe, not an arbitrary profile id.
create or replace function public.validate_project_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_active_tribe_member(new.tribe_id, new.owner_id) then
    raise exception 'PROJECT_OWNER_NOT_MEMBER' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger tribe_projects_validate_owner
  before insert or update of owner_id on public.tribe_projects
  for each row execute function public.validate_project_owner();

alter table public.tribe_projects enable row level security;

create policy tribe_projects_select_member on public.tribe_projects
  for select to authenticated
  using (public.is_active_tribe_member(tribe_id, auth.uid()));

-- Any active member may add a project to their tribe; `created_by` is the caller,
-- so a project cannot be attributed to somebody else.
create policy tribe_projects_insert_member on public.tribe_projects
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_active_tribe_member(tribe_id, auth.uid())
  );

-- The project's owner, the member who created it, or a moderator may change it.
-- The WITH CHECK repeats the membership test so a project can never be edited by
-- somebody who has since been removed from the tribe.
create policy tribe_projects_update_managers on public.tribe_projects
  for update to authenticated
  using (
    public.is_active_tribe_member(tribe_id, auth.uid())
    and (
      owner_id = auth.uid()
      or created_by = auth.uid()
      or public.can_moderate_tribe(tribe_id, auth.uid())
    )
  )
  with check (
    public.is_active_tribe_member(tribe_id, auth.uid())
    and (
      owner_id = auth.uid()
      or created_by = auth.uid()
      or public.can_moderate_tribe(tribe_id, auth.uid())
    )
  );

create policy tribe_projects_delete_managers on public.tribe_projects
  for delete to authenticated
  using (
    public.is_active_tribe_member(tribe_id, auth.uid())
    and (created_by = auth.uid() or public.can_moderate_tribe(tribe_id, auth.uid()))
  );

create or replace view public.v_tribe_project_list
with (security_invoker = true)
as
select
  p.id,
  p.tribe_id,
  p.title,
  p.summary,
  p.status,
  p.repo_url,
  p.tech_tags,
  p.owner_id,
  p.created_by,
  p.created_at,
  p.updated_at,
  op.username as owner_username,
  op.display_name as owner_display_name,
  op.avatar_path as owner_avatar_path,
  (p.owner_id = auth.uid()) as is_owner
from public.tribe_projects p
left join public.profiles op on op.id = p.owner_id;

comment on view public.v_tribe_project_list is
  'Projects of a tribe with the owner resolved; RLS on tribe_projects decides which rows exist for the viewer.';


-- ---------------------------------------------------------------------------
-- 7. Lightweight tasks
-- ---------------------------------------------------------------------------

create table public.tribe_tasks (
  id uuid primary key default gen_random_uuid(),
  tribe_id uuid not null references public.tribes (id) on delete cascade,
  project_id uuid references public.tribe_projects (id) on delete set null,
  title text not null,
  details text,
  status text not null default 'todo',
  assignee_id uuid references public.profiles (id) on delete set null,
  due_on date,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tribe_tasks_title_length check (char_length(title) between 3 and 120 and btrim(title) <> ''),
  constraint tribe_tasks_details_length
    check (details is null or (char_length(details) between 1 and 500 and btrim(details) <> '')),
  constraint tribe_tasks_status_valid check (status in ('todo', 'in_progress', 'done'))
);

comment on table public.tribe_tasks is
  'A shared to-do board inside a tribe. Three statuses, one optional assignee, no drag-and-drop dependency.';

create index tribe_tasks_tribe_status_idx on public.tribe_tasks (tribe_id, status);
create index tribe_tasks_assignee_idx on public.tribe_tasks (assignee_id) where assignee_id is not null;
create index tribe_tasks_project_idx on public.tribe_tasks (project_id) where project_id is not null;

create trigger tribe_tasks_set_updated_at
  before update on public.tribe_tasks
  for each row execute function public.set_updated_at();

-- A task may only point at a project of its own tribe, and only at a member who
-- is actually in that tribe. Both are cross-row rules a foreign key cannot state.
create or replace function public.validate_task_references()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_tribe uuid;
begin
  if new.project_id is not null then
    select p.tribe_id into v_project_tribe
    from public.tribe_projects p
    where p.id = new.project_id;

    if v_project_tribe is null or v_project_tribe <> new.tribe_id then
      raise exception 'TASK_PROJECT_MISMATCH' using errcode = '23514';
    end if;
  end if;

  if new.assignee_id is not null
     and not public.is_active_tribe_member(new.tribe_id, new.assignee_id) then
    raise exception 'TASK_ASSIGNEE_NOT_MEMBER' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger tribe_tasks_validate_references
  before insert or update on public.tribe_tasks
  for each row execute function public.validate_task_references();

alter table public.tribe_tasks enable row level security;

create policy tribe_tasks_select_member on public.tribe_tasks
  for select to authenticated
  using (public.is_active_tribe_member(tribe_id, auth.uid()));

create policy tribe_tasks_insert_member on public.tribe_tasks
  for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_active_tribe_member(tribe_id, auth.uid())
  );

-- A board is shared: any active member may move a task, assign it or reword it.
-- That is the point of a small team's board, and it is bounded by the trigger
-- above (the assignee must be in this tribe) and by the column grants below
-- (tribe_id and created_by cannot be rewritten at all).
create policy tribe_tasks_update_member on public.tribe_tasks
  for update to authenticated
  using (public.is_active_tribe_member(tribe_id, auth.uid()))
  with check (public.is_active_tribe_member(tribe_id, auth.uid()));

create policy tribe_tasks_delete_manager on public.tribe_tasks
  for delete to authenticated
  using (
    public.is_active_tribe_member(tribe_id, auth.uid())
    and (created_by = auth.uid() or public.can_moderate_tribe(tribe_id, auth.uid()))
  );

create or replace view public.v_tribe_task_list
with (security_invoker = true)
as
select
  t.id,
  t.tribe_id,
  t.project_id,
  t.title,
  t.details,
  t.status,
  t.assignee_id,
  t.created_by,
  t.due_on,
  t.created_at,
  t.updated_at,
  pr.title as project_title,
  ap.username as assignee_username,
  ap.display_name as assignee_display_name,
  ap.avatar_path as assignee_avatar_path,
  (t.created_by = auth.uid()) as is_creator,
  (t.assignee_id = auth.uid()) as is_assigned_to_viewer
from public.tribe_tasks t
left join public.tribe_projects pr on pr.id = t.project_id
left join public.profiles ap on ap.id = t.assignee_id;

comment on view public.v_tribe_task_list is
  'Tasks of a tribe with the assignee resolved; RLS on tribe_tasks decides which rows exist for the viewer.';


-- ---------------------------------------------------------------------------
-- 8. Activity on a tribe card, and the invitations awaiting a member
-- ---------------------------------------------------------------------------

-- Definer helpers, like tribe_active_member_count: the counts on a directory
-- card are aggregates about the tribe, not content, and must not silently become
-- zero because the viewer is not a member yet.
create or replace function public.tribe_message_count(tribe uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.tribe_messages m where m.tribe_id = tribe;
$$;

create or replace function public.tribe_last_message_at(tribe uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(m.created_at) from public.tribe_messages m where m.tribe_id = tribe;
$$;

comment on function public.tribe_message_count(uuid) is
  'How many messages the tribe really holds. Shown on the directory card as real activity, never as a made-up number.';

-- `create or replace view` may only append: the two new columns go last, after
-- owner_display_name. Everything above them keeps its name and position.
create or replace view public.v_tribe_listing
with (security_invoker = true)
as
select
  t.id,
  t.slug,
  t.name,
  t.description,
  t.category,
  t.tags,
  t.visibility,
  t.owner_id,
  t.created_at,
  t.updated_at,
  public.tribe_active_member_count(t.id) as member_count,
  public.tribe_pending_request_count(t.id) as pending_request_count,
  m.role as viewer_role,
  m.status as viewer_status,
  (t.owner_id = auth.uid()) as is_owner,
  op.username as owner_username,
  op.display_name as owner_display_name,
  public.tribe_message_count(t.id) as message_count,
  public.tribe_last_message_at(t.id) as last_message_at
from public.tribes t
left join public.tribe_memberships m
  on m.tribe_id = t.id and m.user_id = auth.uid()
left join public.profiles op on op.id = t.owner_id;

comment on view public.v_tribe_listing is
  'Tribe directory read model: membership state, member count, pending requests and real chat activity for the viewer.';

-- The invitations addressed to the viewer, for the dashboard and the directory.
create or replace view public.v_tribe_invitation_list
with (security_invoker = true)
as
select
  m.tribe_id,
  m.joined_at as invited_at,
  t.slug as tribe_slug,
  t.name as tribe_name,
  t.category as tribe_category,
  t.visibility,
  public.tribe_active_member_count(t.id) as member_count,
  inviter.username as invited_by_username,
  inviter.display_name as invited_by_display_name
from public.tribe_memberships m
join public.tribes t on t.id = m.tribe_id
left join public.profiles inviter on inviter.id = m.invited_by
where m.user_id = auth.uid() and m.status = 'invited';

comment on view public.v_tribe_invitation_list is
  'Unanswered tribe invitations for the signed-in member. RLS on tribe_memberships limits it to the viewer''s own rows.';


-- ---------------------------------------------------------------------------
-- 9. Privileges
-- ---------------------------------------------------------------------------
-- Supabase grants new tables to anon/authenticated/service_role by default, so
-- every grant below is stated explicitly and the anonymous role is revoked
-- again. Column-level UPDATE is used on projects and tasks: the columns that
-- identify a row (tribe_id, created_by, created_at) are not writable by anyone,
-- which needs no trigger to enforce.

grant select, insert, delete on public.tribe_messages to authenticated;
revoke update on public.tribe_messages from authenticated;

grant select, insert, update, delete on public.tribe_projects to authenticated;
revoke update on public.tribe_projects from authenticated;
grant update (title, summary, status, repo_url, tech_tags, owner_id)
  on public.tribe_projects to authenticated;

grant select, insert, update, delete on public.tribe_tasks to authenticated;
revoke update on public.tribe_tasks from authenticated;
grant update (title, details, status, assignee_id, project_id, due_on)
  on public.tribe_tasks to authenticated;

grant select on public.v_tribe_message_list to authenticated;
grant select on public.v_tribe_project_list to authenticated;
grant select on public.v_tribe_task_list to authenticated;
grant select on public.v_tribe_invitation_list to authenticated;

revoke all on public.tribe_messages from anon;
revoke all on public.tribe_projects from anon;
revoke all on public.tribe_tasks from anon;
revoke all on public.v_tribe_message_list from anon;
revoke all on public.v_tribe_project_list from anon;
revoke all on public.v_tribe_task_list from anon;
revoke all on public.v_tribe_invitation_list from anon;

revoke execute on function public.tribe_visibility(uuid) from public, anon;
revoke execute on function public.is_invited_to_tribe(uuid, uuid) from public, anon;
revoke execute on function public.invite_tribe_member(uuid, text) from public, anon;
revoke execute on function public.withdraw_tribe_invitation(uuid, uuid) from public, anon;
revoke execute on function public.respond_tribe_invitation(uuid, boolean) from public, anon;
revoke execute on function public.tribe_message_count(uuid) from public, anon;
revoke execute on function public.tribe_last_message_at(uuid) from public, anon;

grant execute on function public.tribe_visibility(uuid) to authenticated;
grant execute on function public.is_invited_to_tribe(uuid, uuid) to authenticated;
grant execute on function public.invite_tribe_member(uuid, text) to authenticated;
grant execute on function public.withdraw_tribe_invitation(uuid, uuid) to authenticated;
grant execute on function public.respond_tribe_invitation(uuid, boolean) to authenticated;
grant execute on function public.tribe_message_count(uuid) to authenticated;
grant execute on function public.tribe_last_message_at(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 10. Realtime
-- ---------------------------------------------------------------------------
-- Postgres Changes needs the table in the `supabase_realtime` publication. The
-- guard keeps this file runnable on a Postgres that has no such publication (a
-- plain local instance): the chat then simply does not receive live inserts, and
-- every message is still written by the Server Action and read from the
-- database. Realtime enforces the same RLS as a normal query, because the
-- subscriber connects with the member's own JWT.

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'tribe_messages'
     )
  then
    alter publication supabase_realtime add table public.tribe_messages;
  end if;
end;
$$;
