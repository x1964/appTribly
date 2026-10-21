-- ===========================================================================
-- 0025 - Connection Game: a real room, a real deck and real answers
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The Connection Game began as a local conversation card: one member, a deck of
-- prompts and no storage (`features/irl/game.ts`). That is still a good way to
-- play at a table with no phones. It cannot, however, answer the request the
-- online room makes:
--
--   * several members in different places share one game;
--   * the room knows who has joined before it starts;
--   * a round collects one answer per player and shows them together;
--   * every member sees the same state after a refresh or a reconnect.
--
-- This migration adds that room. It is deliberately small and self-contained:
-- four tables, one helper per question the policies ask, and one `security
-- definer` function per state transition. Nothing here touches meetups, the
-- feed, tribes, circles or the IRL line.
--
--   * `connection_games`       - the room: host, status, round count, cursor.
--   * `connection_game_players` - who was invited, who joined, who was removed.
--   * `connection_game_rounds`  - one prompt per round, plus its reveal state.
--   * `connection_game_answers` - one answer per player per round.
--
-- The lifecycle is a single state machine:
--
--   waiting ──start──> playing ──last reveal + advance──> finished
--      │                 │
--      └────cancel───────┴────cancel────────────────────> cancelled
--
--   finished | cancelled ──restart (host)──> waiting
--
-- Every transition is a function that locks the game row (`for update`) before
-- it decides anything, so two hosts pressing "Start" at the same moment cannot
-- create two decks: the second call sees `playing` and is refused. An answer is
-- unique per `(round_id, user_id)`, so a double submit is an edit, not a second
-- row.
--
-- Privacy and authorization
-- -------------------------
--   * A member sees a room only when they have a row in
--     `connection_game_players` for it (joined or invited). There is no public
--     list of rooms.
--   * A link opened by somebody who is not a participant returns a *preview*:
--     the host's display name, the status and the number of joined players.
--     Nothing else. The eight-character code is the invitation.
--   * During a round, only the author reads their own answer. Once the host
--     reveals the round, every joined player reads all of them. RLS and the
--     state function implement the same rule.
--   * Nobody can insert, update or delete a row through PostgREST: the tables
--     grant `select` only. Every write goes through a function that re-derives
--     the caller from `auth.uid()` and re-checks the host/player rule. A client
--     cannot claim a host id, a status, a round or another member's answer.
--   * Blocking is honoured: a blocked pair cannot join or invite each other.
--   * A member removed by the host is `removed`, not deleted: the link is
--     refused, so removal cannot be undone by the removed member. The host may
--     explicitly re-invite them. Leaving is a delete, because the member chose
--     it and there is nothing to remember.
--
-- Realtime
-- --------
-- The room subscribes to `connection_games`, `connection_game_players` and
-- `connection_game_rounds`. Answers are not published: a submitted answer
-- updates its round's `answer_count`, which is the only fact other players are
-- allowed to see before the reveal. That keeps the publication free of rows whose
-- visibility changes with the round status.
--
-- Apply after 0024:
--
--   supabase db push            # or the SQL editor, in order
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The room, the players, the rounds, the answers
-- ---------------------------------------------------------------------------

create table public.connection_games (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  host_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'waiting',
  round_count integer not null default 5,
  current_round integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,

  constraint connection_games_code_unique unique (code),
  constraint connection_games_code_format
    check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  constraint connection_games_status_valid
    check (status in ('waiting', 'playing', 'finished', 'cancelled')),
  constraint connection_games_round_count_valid
    check (round_count in (3, 5, 7)),
  constraint connection_games_current_round_valid
    check (current_round between 0 and round_count),
  constraint connection_games_started_valid
    check (
      (status = 'waiting' and started_at is null and finished_at is null)
      or (status = 'playing' and started_at is not null and finished_at is null)
      or (status = 'finished' and started_at is not null and finished_at is not null)
      or (status = 'cancelled' and finished_at is not null)
    )
);

comment on table public.connection_games is
  'One Connection Game room: its eight-character invite code, host, status and round cursor. Written only by the functions in this migration.';
comment on column public.connection_games.code is
  'The invitation. Uppercase, no ambiguous characters (no I, O, 0 or 1). Knowing it opens a preview of the room and lets a member join while it waits.';
comment on column public.connection_games.current_round is
  'The round being played, 1-based. Zero while the room waits.';

create table public.connection_game_players (
  game_id uuid not null references public.connection_games (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'player',
  status text not null default 'joined',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  joined_at timestamptz,

  primary key (game_id, user_id),
  constraint connection_game_players_role_valid
    check (role in ('host', 'player')),
  constraint connection_game_players_status_valid
    check (status in ('invited', 'joined', 'declined', 'removed')),
  constraint connection_game_players_joined_valid
    check ((status = 'joined' and joined_at is not null) or status <> 'joined')
);

comment on table public.connection_game_players is
  'The guest list of one room. `invited` means the invitation is pending; `joined` means they are in the room; `removed` is terminal for that member.';
comment on column public.connection_game_players.status is
  '`invited` | `joined` | `declined` | `removed`. A removed member cannot rejoin from the room link; the host may explicitly invite them again.';

create table public.connection_game_rounds (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.connection_games (id) on delete cascade,
  round_number integer not null,
  prompt_id text not null,
  prompt_text text not null,
  theme text not null default '',
  status text not null default 'collecting',
  answer_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revealed_at timestamptz,

  constraint connection_game_rounds_number_unique unique (game_id, round_number),
  constraint connection_game_rounds_number_valid check (round_number between 1 and 7),
  constraint connection_game_rounds_prompt_length
    check (char_length(prompt_text) between 1 and 300),
  constraint connection_game_rounds_theme_length check (char_length(theme) <= 40),
  constraint connection_game_rounds_status_valid
    check (status in ('collecting', 'revealed')),
  constraint connection_game_rounds_answer_count_valid check (answer_count >= 0),
  constraint connection_game_rounds_revealed_valid
    check ((status = 'revealed') = (revealed_at is not null))
);

comment on table public.connection_game_rounds is
  'One prompt per round. The whole deck is written when the host starts, so a round never depends on a prompt catalogue being present at reveal time.';
comment on column public.connection_game_rounds.answer_count is
  'How many answers the round holds. Other players may see this number before the reveal; they may not see the answers themselves.';

create table public.connection_game_answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.connection_games (id) on delete cascade,
  round_id uuid not null references public.connection_game_rounds (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  answer text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint connection_game_answers_round_unique unique (round_id, user_id),
  constraint connection_game_answers_length
    check (char_length(btrim(answer)) between 1 and 280)
);

comment on table public.connection_game_answers is
  'One answer per member per round. Editable until the host reveals the round, then read-only.';

create index connection_game_players_user_idx
  on public.connection_game_players (user_id, status);

create index connection_game_players_game_idx
  on public.connection_game_players (game_id, status);

create index connection_game_rounds_game_idx
  on public.connection_game_rounds (game_id, round_number);

create index connection_game_answers_round_idx
  on public.connection_game_answers (round_id);

create index connection_game_answers_game_idx
  on public.connection_game_answers (game_id, user_id);

create trigger connection_games_set_updated_at
  before update on public.connection_games
  for each row execute function public.set_updated_at();

create trigger connection_game_players_set_updated_at
  before update on public.connection_game_players
  for each row execute function public.set_updated_at();

create trigger connection_game_rounds_set_updated_at
  before update on public.connection_game_rounds
  for each row execute function public.set_updated_at();

create trigger connection_game_answers_set_updated_at
  before update on public.connection_game_answers
  for each row execute function public.set_updated_at();

/**
 * Keeps the round's public answer count in step with its answers.
 *
 * The count is what the room may show before the reveal, and it is also the
 * Realtime signal: an answer changes a `connection_game_rounds` row, which every
 * joined player is allowed to receive. The answers themselves never enter the
 * publication.
 */
create or replace function public.connection_game_sync_answer_count()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_round uuid;
begin
  v_round := coalesce(new.round_id, old.round_id);

  update public.connection_game_rounds r
     set answer_count = (
           select count(*)::integer
           from public.connection_game_answers a
           where a.round_id = v_round
         )
   where r.id = v_round;

  return coalesce(new, old);
end;
$$;

comment on function public.connection_game_sync_answer_count() is
  'Maintains connection_game_rounds.answer_count and touches the round, which is the Realtime signal for "somebody answered".';

create trigger connection_game_answers_sync_count
  after insert or update or delete on public.connection_game_answers
  for each row execute function public.connection_game_sync_answer_count();


-- ---------------------------------------------------------------------------
-- 2. The questions the policies ask
-- ---------------------------------------------------------------------------
--
-- These are `security definer` so a policy on `connection_game_players` can ask
-- about `connection_game_players` without recursing, and so the answer rule can
-- read the round. Each is narrow: one boolean about the caller.

create or replace function public.connection_game_can_view(p_game uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.connection_game_players p
    where p.game_id = p_game
      and p.user_id = auth.uid()
      and p.status in ('joined', 'invited')
  );
$$;

comment on function public.connection_game_can_view(uuid) is
  'True when the caller is on the guest list of the room (joined or invited).';

create or replace function public.connection_game_answer_visible(p_round uuid, p_author uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.connection_game_rounds r
    join public.connection_game_players p
      on p.game_id = r.game_id
     and p.user_id = auth.uid()
     and p.status = 'joined'
    where r.id = p_round
      and (r.status = 'revealed' or p_author = auth.uid())
  );
$$;

comment on function public.connection_game_answer_visible(uuid, uuid) is
  'True when the caller is a joined player of the round''s game and the round is revealed, or the caller wrote the answer.';

alter table public.connection_games enable row level security;
alter table public.connection_game_players enable row level security;
alter table public.connection_game_rounds enable row level security;
alter table public.connection_game_answers enable row level security;

create policy connection_games_select_participant on public.connection_games
  for select to authenticated
  using (public.connection_game_can_view(id) or host_id = auth.uid());

create policy connection_game_players_select_participant on public.connection_game_players
  for select to authenticated
  using (public.connection_game_can_view(game_id));

create policy connection_game_rounds_select_participant on public.connection_game_rounds
  for select to authenticated
  using (public.connection_game_can_view(game_id));

create policy connection_game_answers_select_visible on public.connection_game_answers
  for select to authenticated
  using (public.connection_game_answer_visible(round_id, user_id));


-- ---------------------------------------------------------------------------
-- 3. Small helpers
-- ---------------------------------------------------------------------------

/**
 * An eight-character code from an alphabet without I, O, 0 or 1.
 *
 * Read aloud across a table, `B7KQ-M2XA` has no pair that sounds the same. The
 * unique constraint is the real guarantee; the loop only avoids a collision
 * before the insert.
 */
create or replace function public.connection_game_new_code()
returns text
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i integer;
  attempt integer;
begin
  for attempt in 1..10 loop
    candidate := '';
    for i in 1..8 loop
      candidate := candidate
        || substr(alphabet, (1 + floor(random() * length(alphabet)))::integer, 1);
    end loop;

    if not exists (select 1 from public.connection_games g where g.code = candidate) then
      return candidate;
    end if;
  end loop;

  raise exception 'GAME_CODE_UNAVAILABLE';
end;
$$;

-- `random()` is not a stable function, so the helper above is volatile; the
-- code is generated once, inside a writing function.

/**
 * The caller of a writing function, or a named refusal.
 *
 * `auth.uid()` is the only source of identity. No parameter names a member as
 * "the actor".
 */
create or replace function public.connection_game_require_member()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  return v_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Reads
-- ---------------------------------------------------------------------------

/**
 * Everything the room draws, in one read.
 *
 * The server component renders this object; Realtime only says "something
 * changed, read it again". That is the reason there is no second source of truth
 * in a React store.
 *
 * A caller who is not on the guest list gets a preview: host name, status,
 * joined count. No player list, no round, no answers.
 */
create or replace function public.connection_game_state(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_game public.connection_games%rowtype;
  v_player public.connection_game_players%rowtype;
  v_host public.profiles%rowtype;
  v_round public.connection_game_rounds%rowtype;
  v_joined integer;
  v_players jsonb;
  v_rounds jsonb;
  v_round_json jsonb;
  v_answers jsonb;
  v_answer_count integer;
  v_answered_ids jsonb;
  v_is_participant boolean;
  v_has_player boolean;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into v_game
  from public.connection_games g
  where g.code = upper(btrim(p_code));

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  select * into v_player
  from public.connection_game_players p
  where p.game_id = v_game.id and p.user_id = auth.uid();

  v_has_player := found;
  -- A full room read is for players who are *in* the room. An invited member
  -- gets the preview plus their invitation status, so the invite screen can
  -- offer Accept without leaking a round they are not part of.
  v_is_participant := v_has_player and v_player.status = 'joined';

  select * into v_host from public.profiles pr where pr.id = v_game.host_id;

  select count(*)::integer into v_joined
  from public.connection_game_players p
  where p.game_id = v_game.id and p.status = 'joined';

  if not v_is_participant then
    return jsonb_build_object(
      'preview', true,
      'game', jsonb_build_object(
        'id', v_game.id,
        'code', v_game.code,
        'status', v_game.status,
        'roundCount', v_game.round_count,
        'currentRound', v_game.current_round,
        'createdAt', v_game.created_at
      ),
      'viewer', jsonb_build_object(
        'isHost', false,
        'role', case when v_has_player then v_player.role else null end,
        'status', case when v_has_player then v_player.status else null end,
        'isJoined', false,
        'canStart', false,
        'canManage', false
      ),
      'host', jsonb_build_object(
        'displayName', v_host.display_name,
        'username', v_host.username,
        'avatarPath', v_host.avatar_path
      ),
      'players', '[]'::jsonb,
      'joinedCount', v_joined,
      'maxPlayers', 8,
      'round', null,
      'rounds', '[]'::jsonb
    );
  end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'userId', p.user_id,
               'username', pr.username,
               'displayName', pr.display_name,
               'avatarPath', pr.avatar_path,
               'role', p.role,
               'status', p.status,
               'joinedAt', p.joined_at
             )
             order by
               case when p.role = 'host' then 0 when p.status = 'joined' then 1 else 2 end,
               p.joined_at asc nulls last,
               pr.display_name asc
           ),
           '[]'::jsonb
         )
    into v_players
  from public.connection_game_players p
  join public.profiles pr on pr.id = p.user_id
  where p.game_id = v_game.id
    and p.status in ('joined', 'invited');

  -- Only the rounds that have been reached. The deck is written at start, but a
  -- future prompt is a spoiler, so the read stops at the cursor.
  select coalesce(
           jsonb_agg(
             jsonb_build_object(
               'number', r.round_number,
               'promptId', r.prompt_id,
               'promptText', r.prompt_text,
               'theme', r.theme,
               'status', r.status,
               'answers',
                 case
                   when r.status = 'revealed' then (
                     select coalesce(
                              jsonb_agg(
                                jsonb_build_object(
                                  'userId', a.user_id,
                                  'displayName', pr.display_name,
                                  'username', pr.username,
                                  'avatarPath', pr.avatar_path,
                                  'answer', a.answer,
                                  'updatedAt', a.updated_at
                                )
                                order by pr.display_name
                              ),
                              '[]'::jsonb
                            )
                     from public.connection_game_answers a
                     join public.profiles pr on pr.id = a.user_id
                     where a.round_id = r.id
                   )
                   else '[]'::jsonb
                 end
             )
             order by r.round_number
           ),
           '[]'::jsonb
         )
    into v_rounds
  from public.connection_game_rounds r
  where r.game_id = v_game.id
    and r.round_number <= v_game.current_round;

  if v_game.current_round > 0 then
    select * into v_round
    from public.connection_game_rounds r
    where r.game_id = v_game.id and r.round_number = v_game.current_round;

    if found then
      select count(*)::integer into v_answer_count
      from public.connection_game_answers a
      where a.round_id = v_round.id;

      select coalesce(jsonb_agg(a.user_id order by a.created_at), '[]'::jsonb)
        into v_answered_ids
      from public.connection_game_answers a
      where a.round_id = v_round.id;

      if v_round.status = 'revealed' then
        select coalesce(
                 jsonb_agg(
                   jsonb_build_object(
                     'userId', a.user_id,
                     'displayName', pr.display_name,
                     'username', pr.username,
                     'avatarPath', pr.avatar_path,
                     'answer', a.answer,
                     'updatedAt', a.updated_at
                   )
                   order by pr.display_name asc
                 ),
                 '[]'::jsonb
               )
          into v_answers
        from public.connection_game_answers a
        join public.profiles pr on pr.id = a.user_id
        where a.round_id = v_round.id;
      else
        -- Before the reveal a player reads only their own words. The room still
        -- learns *that* they answered from `answeredUserIds`.
        select coalesce(
                 jsonb_agg(
                   jsonb_build_object(
                     'userId', a.user_id,
                     'displayName', pr.display_name,
                     'username', pr.username,
                     'avatarPath', pr.avatar_path,
                     'answer', a.answer,
                     'updatedAt', a.updated_at
                   )
                 ),
                 '[]'::jsonb
               )
          into v_answers
        from public.connection_game_answers a
        join public.profiles pr on pr.id = a.user_id
        where a.round_id = v_round.id
          and a.user_id = auth.uid();
      end if;

      v_round_json := jsonb_build_object(
        'id', v_round.id,
        'number', v_round.round_number,
        'promptId', v_round.prompt_id,
        'promptText', v_round.prompt_text,
        'theme', v_round.theme,
        'status', v_round.status,
        'answerCount', v_answer_count,
        'answeredUserIds', v_answered_ids,
        'answers', v_answers,
        'revealedAt', v_round.revealed_at
      );
    end if;
  end if;

  return jsonb_build_object(
    'preview', false,
    'game', jsonb_build_object(
      'id', v_game.id,
      'code', v_game.code,
      'status', v_game.status,
      'roundCount', v_game.round_count,
      'currentRound', v_game.current_round,
      'createdAt', v_game.created_at,
      'startedAt', v_game.started_at,
      'finishedAt', v_game.finished_at
    ),
    'viewer', jsonb_build_object(
      'isHost', v_game.host_id = auth.uid(),
      'role', v_player.role,
      'status', v_player.status,
      'isJoined', v_player.status = 'joined',
      'canStart',
        v_game.host_id = auth.uid() and v_game.status = 'waiting' and v_joined >= 2,
      'canManage',
        v_game.host_id = auth.uid() and v_game.status in ('waiting', 'playing')
    ),
    'host', jsonb_build_object(
      'displayName', v_host.display_name,
      'username', v_host.username,
      'avatarPath', v_host.avatar_path
    ),
    'players', v_players,
    'joinedCount', v_joined,
    'maxPlayers', 8,
    'round', v_round_json,
    'rounds', v_rounds
  );
end;
$$;

comment on function public.connection_game_state(text) is
  'The authoritative room state for the caller. Non-participants receive a preview only. Players receive the current round, their own answer, and all answers once revealed.';

/**
 * The rooms the member belongs to, for the lobby.
 *
 * One row per game, newest activity first. Pending invitations are included
 * because that is how the member learns somebody asked them to play.
 */
create or replace function public.connection_game_my_games()
returns table (
  id uuid,
  code text,
  status text,
  role text,
  player_status text,
  round_count integer,
  current_round integer,
  joined_count integer,
  host_display_name text,
  host_username text,
  host_avatar_path text,
  created_at timestamptz,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    g.id,
    g.code,
    g.status,
    p.role,
    p.status,
    g.round_count,
    g.current_round,
    (
      select count(*)::integer
      from public.connection_game_players p2
      where p2.game_id = g.id and p2.status = 'joined'
    ) as joined_count,
    pr.display_name,
    pr.username,
    pr.avatar_path,
    g.created_at,
    g.updated_at
  from public.connection_game_players p
  join public.connection_games g on g.id = p.game_id
  join public.profiles pr on pr.id = g.host_id
  where p.user_id = auth.uid()
    and p.status in ('joined', 'invited')
  order by
    case when p.status = 'invited' then 0 when g.status in ('waiting', 'playing') then 1 else 2 end,
    g.updated_at desc
  limit 20;
$$;

comment on function public.connection_game_my_games() is
  'The caller''s rooms and pending invitations, for the Connection Game lobby. Re-derives the caller from auth.uid().';

/**
 * Eligible members to invite, searched by name or username.
 *
 * Public profiles only (`v_profile_discovery`), never the caller, never a blocked
 * pair, and never somebody already on the guest list. The caller has to be the
 * host of a room that is still waiting; the parameters cannot be used as a
 * general member directory.
 */
create or replace function public.connection_game_invite_candidates(
  p_game uuid,
  p_query text
)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_path text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pattern text;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if not exists (
    select 1 from public.connection_games g
    where g.id = p_game and g.host_id = auth.uid() and g.status = 'waiting'
  ) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  v_pattern := '%' || replace(replace(btrim(coalesce(p_query, '')), '%', ''), '_', '') || '%';

  return query
    select d.id, d.username, d.display_name, d.avatar_path
    from public.v_profile_discovery d
    where (d.username ilike v_pattern or d.display_name ilike v_pattern)
      and not exists (
        select 1
        from public.connection_game_players p
        where p.game_id = p_game
          and p.user_id = d.id
          and p.status in ('joined', 'invited')
      )
      and not public.blocks_exist_between(auth.uid(), d.id)
    order by
      case when d.username ilike v_pattern then 0 else 1 end,
      d.display_name asc
    limit 8;
end;
$$;

comment on function public.connection_game_invite_candidates(uuid, text) is
  'Public, unblocked members matching a name or username who are not already on the host''s guest list. Host of a waiting room only.';


-- ---------------------------------------------------------------------------
-- 5. Writes: one function per transition
-- ---------------------------------------------------------------------------

/**
 * Create a room, or return the host's open one.
 *
 * Reusing an open room is what makes a double-click, a refresh and a second tab
 * harmless: the host cannot accidentally own two live decks. It also means the
 * "Start a room" button is idempotent.
 */
create or replace function public.create_connection_game(p_rounds integer default 5)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_existing public.connection_games%rowtype;
  v_game public.connection_games%rowtype;
begin
  v_user := public.connection_game_require_member();

  if p_rounds is null or p_rounds not in (3, 5, 7) then
    raise exception 'GAME_ROUNDS_INVALID';
  end if;

  if not exists (select 1 from public.profiles pr where pr.id = v_user) then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  -- Two tabs pressing "Open a room" at the same instant must not create two:
  -- the advisory lock is released when this transaction ends, and the second
  -- call then sees the first room below.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 0));

  select * into v_existing
  from public.connection_games g
  where g.host_id = v_user
    and g.status in ('waiting', 'playing')
  order by g.created_at desc
  limit 1;

  if found then
    return jsonb_build_object(
      'id', v_existing.id,
      'code', v_existing.code,
      'status', v_existing.status,
      'reused', true
    );
  end if;

  insert into public.connection_games (code, host_id, status, round_count)
  values (public.connection_game_new_code(), v_user, 'waiting', p_rounds)
  returning * into v_game;

  insert into public.connection_game_players (game_id, user_id, role, status, joined_at)
  values (v_game.id, v_user, 'host', 'joined', now());

  return jsonb_build_object(
    'id', v_game.id,
    'code', v_game.code,
    'status', v_game.status,
    'reused', false
  );
end;
$$;

comment on function public.create_connection_game(integer) is
  'Creates a waiting room with the caller as host, or returns their existing waiting/playing room. Refuses a round count outside 3, 5 or 7.';

/**
 * Join by code.
 *
 * An invited member becomes `joined`. A member opening a shared link joins
 * directly while the room waits. A removed member is refused, and nobody joins a
 * game that has already started except to restore their own existing seat.
 */
create or replace function public.join_connection_game(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_player public.connection_game_players%rowtype;
  v_joined integer;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.code = upper(btrim(p_code))
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.status in ('finished', 'cancelled') then
    raise exception 'GAME_ENDED';
  end if;

  if public.blocks_exist_between(v_game.host_id, v_user) then
    raise exception 'BLOCKED_RELATIONSHIP';
  end if;

  select * into v_player
  from public.connection_game_players p
  where p.game_id = v_game.id and p.user_id = v_user;

  if found then
    if v_player.status = 'removed' then
      raise exception 'GAME_MEMBER_REMOVED';
    end if;

    if v_player.status = 'joined' then
      return jsonb_build_object('code', v_game.code, 'status', v_game.status, 'joined', true);
    end if;

    if v_game.status = 'playing' then
      raise exception 'GAME_ALREADY_STARTED';
    end if;

    update public.connection_game_players p
       set status = 'joined', joined_at = now()
     where p.game_id = v_game.id and p.user_id = v_user;

    return jsonb_build_object('code', v_game.code, 'status', v_game.status, 'joined', true);
  end if;

  if v_game.status <> 'waiting' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  select count(*)::integer into v_joined
  from public.connection_game_players p
  where p.game_id = v_game.id and p.status = 'joined';

  if v_joined >= 8 then
    raise exception 'GAME_FULL';
  end if;

  insert into public.connection_game_players (game_id, user_id, role, status, joined_at)
  values (v_game.id, v_user, 'player', 'joined', now());

  return jsonb_build_object('code', v_game.code, 'status', v_game.status, 'joined', true);
end;
$$;

comment on function public.join_connection_game(text) is
  'Joins the caller to a waiting room by code. Invited members and shared-link visitors both join; removed members cannot.';

/**
 * Accept or decline an invitation.
 *
 * Only the invited member can answer, and only while the room still waits (an
 * invitation accepted after the start would put a player into a deck they did not
 * hear the first question of).
 */
create or replace function public.respond_connection_game_invitation(
  p_game uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_player public.connection_game_players%rowtype;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  select * into v_player
  from public.connection_game_players p
  where p.game_id = v_game.id and p.user_id = v_user
  for update;

  if not found or v_player.status <> 'invited' then
    raise exception 'GAME_INVITATION_NOT_FOUND';
  end if;

  if not p_accept then
    update public.connection_game_players p
       set status = 'declined'
     where p.game_id = v_game.id and p.user_id = v_user;

    return jsonb_build_object('code', v_game.code, 'accepted', false);
  end if;

  if v_game.status <> 'waiting' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  if public.blocks_exist_between(v_game.host_id, v_user) then
    raise exception 'BLOCKED_RELATIONSHIP';
  end if;

  if (
    select count(*)
    from public.connection_game_players p
    where p.game_id = v_game.id and p.status = 'joined'
  ) >= 8 then
    raise exception 'GAME_FULL';
  end if;

  update public.connection_game_players p
     set status = 'joined', joined_at = now()
   where p.game_id = v_game.id and p.user_id = v_user;

  return jsonb_build_object('code', v_game.code, 'accepted', true);
end;
$$;

comment on function public.respond_connection_game_invitation(uuid, boolean) is
  'The invited member accepts or declines. Accepting after the start is refused.';

/**
 * Put a member on the guest list.
 *
 * The host is the only inviter. Re-inviting a member who declined or was
 * removed is an explicit new invitation, not a duplicate: removal blocks the
 * link, not the host's decision to undo it.
 */
create or replace function public.invite_connection_game_player(
  p_game uuid,
  p_member uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_player public.connection_game_players%rowtype;
  v_total integer;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if v_game.status <> 'waiting' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  if p_member = v_user then
    raise exception 'GAME_CANNOT_INVITE_SELF';
  end if;

  if not exists (select 1 from public.profiles pr where pr.id = p_member) then
    raise exception 'MEMBER_NOT_FOUND';
  end if;

  if not public.profile_is_readable(p_member) then
    raise exception 'MEMBER_NOT_FOUND';
  end if;

  if public.blocks_exist_between(v_user, p_member) then
    raise exception 'BLOCKED_RELATIONSHIP';
  end if;

  select * into v_player
  from public.connection_game_players p
  where p.game_id = v_game.id and p.user_id = p_member
  for update;

  if found and v_player.status = 'joined' then
    raise exception 'GAME_ALREADY_MEMBER';
  end if;

  if found and v_player.status = 'invited' then
    raise exception 'GAME_ALREADY_INVITED';
  end if;

  select count(*)::integer into v_total
  from public.connection_game_players p
  where p.game_id = v_game.id and p.status in ('joined', 'invited');

  if v_total >= 8 then
    raise exception 'GAME_FULL';
  end if;

  insert into public.connection_game_players (
    game_id, user_id, role, status, invited_by, joined_at
  )
  values (v_game.id, p_member, 'player', 'invited', v_user, null)
  on conflict (game_id, user_id) do update
    set status = 'invited',
        role = 'player',
        invited_by = excluded.invited_by,
        joined_at = null;
end;
$$;

comment on function public.invite_connection_game_player(uuid, uuid) is
  'Host-only invitation to a waiting room. Refuses self, duplicates, blocked pairs, unreadable profiles and a full room.';

/**
 * Start the deck.
 *
 * The prompt deck is supplied by the caller (the Server Action has already
 * checked every id against the catalogue) and written as a snapshot, so the room
 * keeps the questions it started with. The game row is locked first, which is
 * what makes "two hosts start at once" impossible: one call wins, the other sees
 * `playing`.
 */
create or replace function public.start_connection_game(
  p_game uuid,
  p_prompts jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_joined integer;
  v_prompt jsonb;
  v_index integer := 0;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if v_game.status = 'playing' then
    raise exception 'GAME_ALREADY_STARTED';
  end if;

  if v_game.status <> 'waiting' then
    raise exception 'GAME_ENDED';
  end if;

  select count(*)::integer into v_joined
  from public.connection_game_players p
  where p.game_id = v_game.id and p.status = 'joined';

  if v_joined < 2 then
    raise exception 'GAME_NEEDS_PLAYERS';
  end if;

  if jsonb_typeof(p_prompts) <> 'array'
     or jsonb_array_length(p_prompts) <> v_game.round_count then
    raise exception 'GAME_DECK_INVALID';
  end if;

  delete from public.connection_game_rounds r where r.game_id = v_game.id;

  for v_prompt in select * from jsonb_array_elements(p_prompts) loop
    v_index := v_index + 1;

    if nullif(btrim(v_prompt ->> 'id'), '') is null
       or nullif(btrim(v_prompt ->> 'text'), '') is null then
      raise exception 'GAME_DECK_INVALID';
    end if;

    insert into public.connection_game_rounds (
      game_id, round_number, prompt_id, prompt_text, theme
    )
    values (
      v_game.id,
      v_index,
      v_prompt ->> 'id',
      v_prompt ->> 'text',
      coalesce(v_prompt ->> 'theme', '')
    );
  end loop;

  update public.connection_games g
     set status = 'playing',
         current_round = 1,
         started_at = now(),
         finished_at = null
   where g.id = v_game.id;

  return jsonb_build_object('code', v_game.code, 'status', 'playing', 'currentRound', 1);
end;
$$;

comment on function public.start_connection_game(uuid, jsonb) is
  'Host-only, two-player minimum. Locks the room, writes the deck snapshot and moves to round one.';

/**
 * Submit or edit the caller's answer for the current round.
 *
 * Locking the round means a submit that races the reveal either lands before it
 * or is refused; it can never slip into a revealed round.
 */
create or replace function public.submit_connection_game_answer(
  p_game uuid,
  p_round integer,
  p_answer text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_round public.connection_game_rounds%rowtype;
  v_answer text;
  v_count integer;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.status <> 'playing' then
    raise exception 'GAME_NOT_PLAYING';
  end if;

  select * into v_round
  from public.connection_game_rounds r
  where r.game_id = v_game.id and r.round_number = p_round
  for update;

  if not found then
    raise exception 'GAME_ROUND_NOT_FOUND';
  end if;

  if v_round.round_number <> v_game.current_round then
    raise exception 'GAME_ROUND_CLOSED';
  end if;

  if v_round.status <> 'collecting' then
    raise exception 'GAME_ROUND_CLOSED';
  end if;

  if not exists (
    select 1 from public.connection_game_players p
    where p.game_id = v_game.id and p.user_id = v_user and p.status = 'joined'
  ) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  v_answer := btrim(coalesce(p_answer, ''));

  if char_length(v_answer) < 1 or char_length(v_answer) > 280 then
    raise exception 'GAME_ANSWER_INVALID';
  end if;

  insert into public.connection_game_answers (game_id, round_id, user_id, answer)
  values (v_game.id, v_round.id, v_user, v_answer)
  on conflict (round_id, user_id) do update
    set answer = excluded.answer;

  select count(*)::integer into v_count
  from public.connection_game_answers a
  where a.round_id = v_round.id;

  return jsonb_build_object('answerCount', v_count);
end;
$$;

comment on function public.submit_connection_game_answer(uuid, integer, text) is
  'Upserts the caller''s answer for the current collecting round. Refuses a closed, future or revealed round and any non-player.';

/**
 * Show the round's answers to the room.
 *
 * The host may reveal before everybody has answered; a missing answer is simply
 * absent. Revealing twice is a no-op, which keeps a double-click safe.
 */
create or replace function public.reveal_connection_game_round(p_game uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if v_game.status <> 'playing' then
    raise exception 'GAME_NOT_PLAYING';
  end if;

  if not exists (
    select 1
    from public.connection_game_rounds r
    where r.game_id = v_game.id and r.round_number = v_game.current_round
  ) then
    raise exception 'GAME_ROUND_NOT_FOUND';
  end if;

  update public.connection_game_rounds r
     set status = 'revealed',
         revealed_at = coalesce(r.revealed_at, now())
   where r.game_id = v_game.id
     and r.round_number = v_game.current_round;

  return jsonb_build_object('round', v_game.current_round, 'status', 'revealed');
end;
$$;

comment on function public.reveal_connection_game_round(uuid) is
  'Host-only reveal of the current round. Idempotent.';

/**
 * Move to the next round, or finish after the last reveal.
 *
 * A round must be revealed first, so the deck cannot skip past words the room
 * never saw.
 */
create or replace function public.advance_connection_game(p_game uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_round public.connection_game_rounds%rowtype;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if v_game.status <> 'playing' then
    raise exception 'GAME_NOT_PLAYING';
  end if;

  select * into v_round
  from public.connection_game_rounds r
  where r.game_id = v_game.id and r.round_number = v_game.current_round
  for update;

  if not found or v_round.status <> 'revealed' then
    raise exception 'GAME_ROUND_NOT_REVEALED';
  end if;

  if v_game.current_round >= v_game.round_count then
    update public.connection_games g
       set status = 'finished',
           finished_at = now()
     where g.id = v_game.id;

    return jsonb_build_object('status', 'finished', 'currentRound', v_game.current_round);
  end if;

  update public.connection_games g
     set current_round = g.current_round + 1
   where g.id = v_game.id;

  return jsonb_build_object(
    'status', 'playing',
    'currentRound', v_game.current_round + 1
  );
end;
$$;

comment on function public.advance_connection_game(uuid) is
  'Host-only. Requires the current round to be revealed; finishes after the last round.';

/**
 * End the room without a result.
 *
 * Cancelling keeps the rows so every client can read the same terminal state and
 * show why the room closed. It does not delete anybody's data through a cascade.
 */
create or replace function public.cancel_connection_game(p_game uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if v_game.status in ('finished', 'cancelled') then
    return;
  end if;

  update public.connection_games g
     set status = 'cancelled',
         finished_at = now()
   where g.id = v_game.id;
end;
$$;

comment on function public.cancel_connection_game(uuid) is
  'Host-only cancellation of a waiting or playing room. Idempotent.';

/**
 * Remove a player.
 *
 * The host cannot remove themselves (leaving is the action for that), and a
 * removed member's answers leave with them. During play, dropping below two
 * joined players cancels the room rather than leaving a deck nobody can finish.
 */
create or replace function public.remove_connection_game_player(
  p_game uuid,
  p_member uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_joined integer;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if p_member = v_game.host_id then
    raise exception 'GAME_CANNOT_REMOVE_HOST';
  end if;

  if v_game.status not in ('waiting', 'playing') then
    raise exception 'GAME_ENDED';
  end if;

  update public.connection_game_players p
     set status = 'removed'
   where p.game_id = v_game.id and p.user_id = p_member;

  if not found then
    raise exception 'MEMBER_NOT_FOUND';
  end if;

  delete from public.connection_game_answers a
  where a.game_id = v_game.id and a.user_id = p_member;

  select count(*)::integer into v_joined
  from public.connection_game_players p
  where p.game_id = v_game.id and p.status = 'joined';

  if v_game.status = 'playing' and v_joined < 2 then
    update public.connection_games g
       set status = 'cancelled',
           finished_at = now()
     where g.id = v_game.id;
  end if;

  return jsonb_build_object('status', v_game.status, 'joinedCount', v_joined);
end;
$$;

comment on function public.remove_connection_game_player(uuid, uuid) is
  'Host-only removal from a waiting or playing room. Cannot remove the host; cancels a live room left with fewer than two players.';

/**
 * Leave.
 *
 * A non-host deletes their seat. A host hands the room to the earliest joined
 * player; with nobody left there is no room, so it is deleted with its deck.
 */
create or replace function public.leave_connection_game(p_game uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
  v_player public.connection_game_players%rowtype;
  v_next uuid;
  v_joined integer;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  select * into v_player
  from public.connection_game_players p
  where p.game_id = v_game.id and p.user_id = v_user
  for update;

  if not found or v_player.status not in ('joined', 'invited') then
    raise exception 'GAME_NOT_A_MEMBER';
  end if;

  if v_game.status in ('finished', 'cancelled') then
    raise exception 'GAME_ENDED';
  end if;

  delete from public.connection_game_answers a
  where a.game_id = v_game.id and a.user_id = v_user;

  if v_player.role <> 'host' then
    delete from public.connection_game_players p
    where p.game_id = v_game.id and p.user_id = v_user;

    select count(*)::integer into v_joined
    from public.connection_game_players p
    where p.game_id = v_game.id and p.status = 'joined';

    if v_game.status = 'playing' and v_joined < 2 then
      update public.connection_games g
         set status = 'cancelled',
             finished_at = now()
       where g.id = v_game.id;
    end if;

    return jsonb_build_object('deleted', false, 'joinedCount', v_joined);
  end if;

  select p.user_id into v_next
  from public.connection_game_players p
  where p.game_id = v_game.id
    and p.user_id <> v_user
    and p.status = 'joined'
  order by p.joined_at asc nulls last
  limit 1;

  if v_next is null then
    delete from public.connection_games g where g.id = v_game.id;
    return jsonb_build_object('deleted', true, 'joinedCount', 0);
  end if;

  delete from public.connection_game_players p
  where p.game_id = v_game.id and p.user_id = v_user;

  update public.connection_game_players p
     set role = 'host'
   where p.game_id = v_game.id and p.user_id = v_next;

  update public.connection_games g
     set host_id = v_next
   where g.id = v_game.id;

  select count(*)::integer into v_joined
  from public.connection_game_players p
  where p.game_id = v_game.id and p.status = 'joined';

  if v_game.status = 'playing' and v_joined < 2 then
    update public.connection_games g
       set status = 'cancelled',
           finished_at = now()
     where g.id = v_game.id;

    return jsonb_build_object(
      'deleted', false,
      'joinedCount', v_joined,
      'newHost', v_next,
      'status', 'cancelled'
    );
  end if;

  return jsonb_build_object('deleted', false, 'joinedCount', v_joined, 'newHost', v_next);
end;
$$;

comment on function public.leave_connection_game(uuid) is
  'Leaves a waiting or playing room. The host transfers to the earliest joined player, or the empty room is deleted; a live room left with one player is cancelled.';

/**
 * Play again in the same room.
 *
 * The guest list is kept, so nobody has to be re-invited; the deck and every
 * answer are deleted, so no stale round can leak into the new game.
 */
create or replace function public.restart_connection_game(p_game uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_game public.connection_games%rowtype;
begin
  v_user := public.connection_game_require_member();

  select * into v_game
  from public.connection_games g
  where g.id = p_game
  for update;

  if not found then
    raise exception 'GAME_NOT_FOUND';
  end if;

  if v_game.host_id <> v_user then
    raise exception 'NOT_AUTHORIZED';
  end if;

  if v_game.status not in ('finished', 'cancelled') then
    raise exception 'GAME_NOT_ENDED';
  end if;

  delete from public.connection_game_rounds r where r.game_id = v_game.id;

  update public.connection_games g
     set status = 'waiting',
         current_round = 0,
         started_at = null,
         finished_at = null
   where g.id = v_game.id;

  return jsonb_build_object('code', v_game.code, 'status', 'waiting');
end;
$$;

comment on function public.restart_connection_game(uuid) is
  'Host-only replay in the same room: clears the deck and answers, keeps the guest list, returns to waiting.';


-- ---------------------------------------------------------------------------
-- 6. Privileges
-- ---------------------------------------------------------------------------
--
-- The four tables are readable through RLS and writable only through the
-- functions above. `anon` reaches nothing: a link without a session lands on the
-- sign-in page first.

grant select on public.connection_games to authenticated;
grant select on public.connection_game_players to authenticated;
grant select on public.connection_game_rounds to authenticated;
grant select on public.connection_game_answers to authenticated;

revoke all on public.connection_games from anon;
revoke all on public.connection_game_players from anon;
revoke all on public.connection_game_rounds from anon;
revoke all on public.connection_game_answers from anon;

revoke insert, update, delete on public.connection_games from authenticated;
revoke insert, update, delete on public.connection_game_players from authenticated;
revoke insert, update, delete on public.connection_game_rounds from authenticated;
revoke insert, update, delete on public.connection_game_answers from authenticated;

revoke execute on function public.connection_game_can_view(uuid) from public, anon;
grant execute on function public.connection_game_can_view(uuid) to authenticated;

revoke execute on function public.connection_game_answer_visible(uuid, uuid) from public, anon;
grant execute on function public.connection_game_answer_visible(uuid, uuid) to authenticated;

revoke execute on function public.connection_game_require_member() from public, anon;
grant execute on function public.connection_game_require_member() to authenticated;

-- Internal helpers: called by the writing functions as their owner, never by a
-- member. Leaving the default PUBLIC grant in place would expose a code
-- generator and a trigger to PostgREST.
revoke execute on function public.connection_game_new_code() from public, anon, authenticated;
revoke execute on function public.connection_game_sync_answer_count() from public, anon, authenticated;

revoke execute on function public.connection_game_state(text) from public, anon;
grant execute on function public.connection_game_state(text) to authenticated;

revoke execute on function public.connection_game_my_games() from public, anon;
grant execute on function public.connection_game_my_games() to authenticated;

revoke execute on function public.connection_game_invite_candidates(uuid, text) from public, anon;
grant execute on function public.connection_game_invite_candidates(uuid, text) to authenticated;

revoke execute on function public.create_connection_game(integer) from public, anon;
grant execute on function public.create_connection_game(integer) to authenticated;

revoke execute on function public.join_connection_game(text) from public, anon;
grant execute on function public.join_connection_game(text) to authenticated;

revoke execute on function public.respond_connection_game_invitation(uuid, boolean) from public, anon;
grant execute on function public.respond_connection_game_invitation(uuid, boolean) to authenticated;

revoke execute on function public.invite_connection_game_player(uuid, uuid) from public, anon;
grant execute on function public.invite_connection_game_player(uuid, uuid) to authenticated;

revoke execute on function public.start_connection_game(uuid, jsonb) from public, anon;
grant execute on function public.start_connection_game(uuid, jsonb) to authenticated;

revoke execute on function public.submit_connection_game_answer(uuid, integer, text) from public, anon;
grant execute on function public.submit_connection_game_answer(uuid, integer, text) to authenticated;

revoke execute on function public.reveal_connection_game_round(uuid) from public, anon;
grant execute on function public.reveal_connection_game_round(uuid) to authenticated;

revoke execute on function public.advance_connection_game(uuid) from public, anon;
grant execute on function public.advance_connection_game(uuid) to authenticated;

revoke execute on function public.cancel_connection_game(uuid) from public, anon;
grant execute on function public.cancel_connection_game(uuid) to authenticated;

revoke execute on function public.remove_connection_game_player(uuid, uuid) from public, anon;
grant execute on function public.remove_connection_game_player(uuid, uuid) to authenticated;

revoke execute on function public.leave_connection_game(uuid) from public, anon;
grant execute on function public.leave_connection_game(uuid) to authenticated;

revoke execute on function public.restart_connection_game(uuid) from public, anon;
grant execute on function public.restart_connection_game(uuid) to authenticated;


-- ---------------------------------------------------------------------------
-- 7. Realtime
-- ---------------------------------------------------------------------------
--
-- The room needs INSERT/UPDATE/DELETE on three tables. `replica identity full`
-- makes a DELETE carry the `game_id` the subscription filters on. Answers stay
-- out of the publication on purpose: the round's answer count is the public
-- signal, and the words themselves are read through `connection_game_state()`
-- under the reveal rule.
--
-- RLS is evaluated for Realtime with the subscriber's JWT, so a non-participant
-- receives nothing even though the publication contains the table.

alter table public.connection_games replica identity full;
alter table public.connection_game_players replica identity full;
alter table public.connection_game_rounds replica identity full;

alter publication supabase_realtime add table public.connection_games;
alter publication supabase_realtime add table public.connection_game_players;
alter publication supabase_realtime add table public.connection_game_rounds;
