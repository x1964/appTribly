-- ===========================================================================
-- 0034 - Personality & interests assessment
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The assessment is a private, resumable questionnaire that turns a member's
-- own answers into (a) a readable summary of their interests, goals and
-- preferences and (b) a transparent starting point for community discovery.
--
-- It is deliberately *not* a psychometric instrument. There is no validated
-- scale here, no diagnosis and no public personality badge. The "community
-- style" on the results page is a restatement of the member's own choices, and
-- the community ordering is a weighted sum of facts the member can check
-- (category, activity and member count), never a hidden or invented score.
--
-- What this migration stores
-- --------------------------
--   * `assessment_attempts` - one row per run of the questionnaire. A member
--     may have one open attempt and one completed attempt at a time; every
--     completed attempt before the current one becomes `superseded` so the
--     history is not lost. `version` records which question set the attempt
--     answered, so a future edit can migrate rather than guess.
--   * `assessment_responses` - one row per answered question in an attempt.
--     The payload is a list of selected option values plus, for the optional
--     note, one short piece of free text.
--
-- Privacy and authorization
-- -------------------------
--   * Both tables have RLS enabled. A member may SELECT only their own
--     attempts, and only the responses belonging to one of their own attempts.
--   * There is no INSERT/UPDATE/DELETE policy and no write grant. Writes happen
--     exclusively through the `security definer` functions below, which
--     re-derive the caller from `auth.uid()`. A browser-supplied user id is
--     never accepted anywhere.
--   * Every definer function sets `search_path = ''` and schema-qualifies
--     every identifier.
--   * Answers are never copied to `profiles.interests` and are never published.
--     `saveInterestsAction` remains the only writer of a profile's interests.
--
-- Completion rules
-- ----------------
-- The seven required questions are mirrored by the `assessment_complete_attempt`
-- function and by `ASSESSMENT_REQUIRED_IDS` in
-- `src/features/assessment/questions.ts`. A test reads this file and fails if
-- the two lists drift apart. A completed attempt is immutable: the only way to
-- change answers is a new attempt (Edit answers / Retake).
--
-- Apply after 0033:
--
--   supabase db push            # or the SQL editor, in order
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Attempts
-- ---------------------------------------------------------------------------

create table public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  version integer not null default 1,
  status text not null default 'in_progress',
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,

  constraint assessment_attempts_status_valid
    check (status in ('in_progress', 'completed', 'superseded')),
  constraint assessment_attempts_version_positive
    check (version between 1 and 1000),
  constraint assessment_attempts_completion_shape
    check (
      (status = 'in_progress' and completed_at is null)
      or (status in ('completed', 'superseded') and completed_at is not null)
    )
);

comment on table public.assessment_attempts is
  'One run of the private personality & interests assessment. A member has at most one open attempt and one current completed attempt; older completed attempts are kept as superseded history.';
comment on column public.assessment_attempts.version is
  'The question-set version this attempt answered. Stored so a later question change can be handled explicitly instead of reinterpreting old answers.';
comment on column public.assessment_attempts.status is
  'in_progress = editable; completed = the current result; superseded = an earlier completed result kept for history.';

-- One open draft per member. The functions rely on this, and it makes a
-- double-clicked Start land on the same draft instead of creating two.
create unique index assessment_attempts_one_open_idx
  on public.assessment_attempts (user_id)
  where status = 'in_progress';

-- One current result per member. Completing a new attempt supersedes the old
-- one in the same transaction, so this never blocks a legitimate completion.
create unique index assessment_attempts_one_completed_idx
  on public.assessment_attempts (user_id)
  where status = 'completed';

-- The history read (latest first) and the foreign-key lookups.
create index assessment_attempts_user_started_idx
  on public.assessment_attempts (user_id, started_at desc);


-- ---------------------------------------------------------------------------
-- 2. Responses
-- ---------------------------------------------------------------------------

create table public.assessment_responses (
  attempt_id uuid not null references public.assessment_attempts (id) on delete cascade,
  question_id text not null,
  option_values text[] not null default '{}'::text[],
  text_value text,
  primary key (attempt_id, question_id),

  -- Mirrors ASSESSMENT_QUESTIONS in src/features/assessment/questions.ts.
  -- Widening this list requires a migration *and* a question-set version bump.
  constraint assessment_responses_question_valid
    check (question_id in (
      'interests',
      'goals',
      'activities',
      'learning_style',
      'participation',
      'communication',
      'atmosphere',
      'format',
      'availability',
      'group_size',
      'newcomer_comfort',
      'note'
    )),
  constraint assessment_responses_options_count
    check (cardinality(option_values) <= 12),
  -- A CHECK cannot contain a subquery, so the per-value 64-character ceiling is
  -- enforced by `assessmentAnswersSchema` on the server. The database still
  -- refuses empty strings and an impossible number of values.
  constraint assessment_responses_option_not_blank
    check (not ('' = any(option_values))),
  constraint assessment_responses_text_length
    check (text_value is null or char_length(text_value) <= 280),
  -- Free text belongs to the optional note only.
  constraint assessment_responses_text_question
    check (text_value is null or question_id = 'note')
);

comment on table public.assessment_responses is
  'The selected option values (and, for the optional note, short free text) of one assessment attempt. Readable only through the member''s own attempt; written only by the definer functions.';
comment on column public.assessment_responses.option_values is
  'Stable option slugs from the question catalogue. Never a display label.';
comment on column public.assessment_responses.text_value is
  'The optional note, at most 280 characters. No other question stores free text.';


-- ---------------------------------------------------------------------------
-- 3. Timestamp trigger
-- ---------------------------------------------------------------------------

create or replace function public.touch_assessment_attempt()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger assessment_attempts_touch
  before update on public.assessment_attempts
  for each row execute function public.touch_assessment_attempt();


-- ---------------------------------------------------------------------------
-- 4. Row Level Security
-- ---------------------------------------------------------------------------

alter table public.assessment_attempts enable row level security;
alter table public.assessment_responses enable row level security;

create policy assessment_attempts_select_own on public.assessment_attempts
  for select to authenticated
  using (user_id = auth.uid());

create policy assessment_responses_select_own on public.assessment_responses
  for select to authenticated
  using (
    exists (
      select 1
      from public.assessment_attempts a
      where a.id = assessment_responses.attempt_id
        and a.user_id = auth.uid()
    )
  );

-- No insert/update/delete policies exist on purpose. The definer functions are
-- the only write path, which is what keeps `user_id` and the completion state
-- out of the browser's reach.


-- ---------------------------------------------------------------------------
-- 5. The write helper
-- ---------------------------------------------------------------------------

-- Replaces the answers of one open attempt in a single transaction.
--
-- The helper is not callable by members directly (see the grants at the end):
-- it assumes the caller has already been checked. Keeping the replace in one
-- place means Save progress and Complete validate and store the payload the
-- same way.
create or replace function public.assessment_replace_responses(
  p_attempt_id uuid,
  p_responses jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_status text;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select a.status
    into v_status
  from public.assessment_attempts a
  where a.id = p_attempt_id
    and a.user_id = v_user_id
  for update;

  if not found then
    raise exception 'ASSESSMENT_NOT_FOUND';
  end if;

  if v_status <> 'in_progress' then
    raise exception 'ASSESSMENT_ALREADY_COMPLETED';
  end if;

  if p_responses is null or jsonb_typeof(p_responses) <> 'array' then
    raise exception 'ASSESSMENT_ANSWERS_INVALID';
  end if;

  -- Shape: every entry is an object with a known question id, an optional
  -- array of string option values, and an optional string/null text value.
  if exists (
    select 1
    from jsonb_array_elements(p_responses) as entry
    where jsonb_typeof(entry) <> 'object'
      or coalesce(entry->>'question_id', '') not in (
        'interests',
        'goals',
        'activities',
        'learning_style',
        'participation',
        'communication',
        'atmosphere',
        'format',
        'availability',
        'group_size',
        'newcomer_comfort',
        'note'
      )
      or (
        entry ? 'option_values'
        and jsonb_typeof(entry->'option_values') <> 'array'
      )
      or (
        entry ? 'text_value'
        and jsonb_typeof(entry->'text_value') not in ('string', 'null')
      )
  ) then
    raise exception 'ASSESSMENT_ANSWERS_INVALID';
  end if;

  -- Option values are strings, never nested structures.
  if exists (
    select 1
    from jsonb_array_elements(p_responses) as entry
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(entry->'option_values') = 'array' then entry->'option_values'
        else '[]'::jsonb
      end
    ) as option
    where jsonb_typeof(option) <> 'string'
  ) then
    raise exception 'ASSESSMENT_ANSWERS_INVALID';
  end if;

  -- One entry per question.
  if exists (
    select 1
    from jsonb_array_elements(p_responses) as entry
    group by entry->>'question_id'
    having count(*) > 1
  ) then
    raise exception 'ASSESSMENT_ANSWERS_INVALID';
  end if;

  delete from public.assessment_responses r
  where r.attempt_id = p_attempt_id;

  insert into public.assessment_responses (attempt_id, question_id, option_values, text_value)
  select
    p_attempt_id,
    entry->>'question_id',
    coalesce(
      array(
        select option.value
        from jsonb_array_elements_text(
          case
            when jsonb_typeof(entry->'option_values') = 'array' then entry->'option_values'
            else '[]'::jsonb
          end
        ) as option(value)
      ),
      '{}'::text[]
    ),
    nullif(btrim(entry->>'text_value'), '')
  from jsonb_array_elements(p_responses) as entry;

  update public.assessment_attempts
  set updated_at = now()
  where id = p_attempt_id;
end;
$$;

comment on function public.assessment_replace_responses(uuid, jsonb) is
  'Internal helper: replaces the answers of one open attempt owned by the caller. Not executable by members directly.';

revoke execute on function public.assessment_replace_responses(uuid, jsonb)
  from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- 6. Start, resume, retake and edit
-- ---------------------------------------------------------------------------

create or replace function public.start_assessment_attempt()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_attempt_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  select a.id
    into v_attempt_id
  from public.assessment_attempts a
  where a.user_id = v_user_id
    and a.status = 'in_progress'
  order by a.started_at desc
  limit 1;

  if v_attempt_id is not null then
    return v_attempt_id;
  end if;

  -- A double-clicked Start can run two calls at once. The partial unique index
  -- is the real guard: the second insert conflicts and waits for the first to
  -- commit, then returns the draft that won instead of raising.
  insert into public.assessment_attempts (user_id, version)
  values (v_user_id, 1)
  on conflict (user_id) where status = 'in_progress' do nothing
  returning id into v_attempt_id;

  if v_attempt_id is null then
    select a.id
      into v_attempt_id
    from public.assessment_attempts a
    where a.user_id = v_user_id
      and a.status = 'in_progress'
    order by a.started_at desc
    limit 1;
  end if;

  if v_attempt_id is null then
    raise exception 'ASSESSMENT_START_FAILED';
  end if;

  return v_attempt_id;
end;
$$;

comment on function public.start_assessment_attempt() is
  'Starts the assessment, or returns the caller''s existing open attempt so a resume never loses progress.';


create or replace function public.retake_assessment()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_attempt_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  -- A retake starts from a blank page. Any unfinished draft is discarded; the
  -- previous completed attempt stays as the current result until this one is
  -- completed, so the member never loses their visible result by starting over.
  delete from public.assessment_attempts a
  where a.user_id = v_user_id
    and a.status = 'in_progress';

  insert into public.assessment_attempts (user_id, version)
  values (v_user_id, 1)
  returning id into v_attempt_id;

  return v_attempt_id;
end;
$$;

comment on function public.retake_assessment() is
  'Starts a blank attempt for the caller, discarding any unfinished draft. The previous completed result remains current until the new attempt is completed.';


create or replace function public.edit_assessment_answers()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_attempt_id uuid;
  v_completed_id uuid;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_user_id) then
    raise exception 'PROFILE_NOT_FOUND';
  end if;

  select a.id
    into v_attempt_id
  from public.assessment_attempts a
  where a.user_id = v_user_id
    and a.status = 'in_progress'
  order by a.started_at desc
  limit 1;

  if v_attempt_id is not null then
    return v_attempt_id;
  end if;

  select a.id
    into v_completed_id
  from public.assessment_attempts a
  where a.user_id = v_user_id
    and a.status = 'completed'
  order by a.completed_at desc
  limit 1;

  if v_completed_id is null then
    raise exception 'ASSESSMENT_NOT_COMPLETED';
  end if;

  insert into public.assessment_attempts (user_id, version)
  values (v_user_id, 1)
  returning id into v_attempt_id;

  insert into public.assessment_responses (attempt_id, question_id, option_values, text_value)
  select
    v_attempt_id,
    r.question_id,
    r.option_values,
    r.text_value
  from public.assessment_responses r
  where r.attempt_id = v_completed_id;

  return v_attempt_id;
end;
$$;

comment on function public.edit_assessment_answers() is
  'Opens an editable copy of the caller''s current completed answers, or returns their existing open draft.';


-- ---------------------------------------------------------------------------
-- 7. Save progress and complete
-- ---------------------------------------------------------------------------

create or replace function public.save_assessment_progress(
  p_attempt_id uuid,
  p_responses jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.assessment_replace_responses(p_attempt_id, p_responses);
end;
$$;

comment on function public.save_assessment_progress(uuid, jsonb) is
  'Saves the answers of one open attempt owned by the caller. Partial answers are allowed; completion is a separate call.';


create or replace function public.complete_assessment_attempt(
  p_attempt_id uuid,
  p_responses jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_status text;
  v_answered integer;
begin
  if v_user_id is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select a.status
    into v_status
  from public.assessment_attempts a
  where a.id = p_attempt_id
    and a.user_id = v_user_id
  for update;

  if not found then
    raise exception 'ASSESSMENT_NOT_FOUND';
  end if;

  if v_status <> 'in_progress' then
    raise exception 'ASSESSMENT_ALREADY_COMPLETED';
  end if;

  -- Store the submitted answers first, then validate them in the same
  -- transaction. A failure rolls the whole call back, so the draft the member
  -- was working on is not damaged by a rejected completion.
  perform public.assessment_replace_responses(p_attempt_id, p_responses);

  select count(*)
    into v_answered
  from public.assessment_responses r
  where r.attempt_id = p_attempt_id
    and (
      (r.question_id = 'interests' and cardinality(r.option_values) >= 3)
      or (r.question_id = 'goals' and cardinality(r.option_values) >= 1)
      or (r.question_id = 'activities' and cardinality(r.option_values) >= 1)
      or (r.question_id = 'learning_style' and cardinality(r.option_values) >= 1)
      or (r.question_id = 'participation' and cardinality(r.option_values) >= 1)
      or (r.question_id = 'communication' and cardinality(r.option_values) >= 1)
      or (r.question_id = 'atmosphere' and cardinality(r.option_values) >= 1)
    );

  if v_answered < 7 then
    raise exception 'ASSESSMENT_INCOMPLETE';
  end if;

  -- The new result becomes the current one; every earlier completed result is
  -- kept but marked superseded. The partial unique indexes allow exactly this
  -- order (supersede, then complete).
  update public.assessment_attempts a
  set status = 'superseded',
      updated_at = now()
  where a.user_id = v_user_id
    and a.status = 'completed'
    and a.id <> p_attempt_id;

  update public.assessment_attempts a
  set status = 'completed',
      completed_at = now(),
      updated_at = now()
  where a.id = p_attempt_id;
end;
$$;

comment on function public.complete_assessment_attempt(uuid, jsonb) is
  'Validates the seven required answers, stores the final payload, supersedes the previous result and marks this attempt completed. Idempotency is explicit: a completed attempt cannot be completed again.';


-- ---------------------------------------------------------------------------
-- 8. The new top-level route is a reserved username
-- ---------------------------------------------------------------------------

-- `/assessment` is now one of the app's own top-level routes. A member called
-- "assessment" would otherwise be shadowed by this page, so the shared reserved
-- list is widened here. This replaces the function from 0032 with the same list
-- plus `assessment`; `username_available()` and `handle_new_user()` already call
-- this helper, so both the availability check and account creation pick it up.
-- Mirrors RESERVED_USERNAMES in src/lib/constants.ts.
create or replace function public.is_reserved_username(candidate text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(btrim(coalesce(candidate, ''))) in (
    'about', 'account', 'admin', 'api', 'assessment', 'auth', 'connections',
    'dashboard', 'discover', 'error', 'events', 'feed', 'feedback',
    'forgot-password', 'friends', 'help', 'irl', 'login', 'logout', 'me',
    'members', 'messages', 'new', 'not-found', 'onboarding', 'privacy',
    'reset-password', 'sessions', 'settings', 'sign-out', 'sign-up', 'support',
    'terms', 'tribly', 'tribes'
  );
$$;

comment on function public.is_reserved_username(text) is
  'True when a username would collide with one of the app''s own top-level routes. Mirrors RESERVED_USERNAMES in src/lib/constants.ts.';

revoke execute on function public.is_reserved_username(text) from public;


-- ---------------------------------------------------------------------------
-- 9. Privileges
-- ---------------------------------------------------------------------------

-- Members read their own rows through RLS; no role writes the tables directly.
grant select on public.assessment_attempts to authenticated;
grant select on public.assessment_responses to authenticated;
revoke all on public.assessment_attempts from anon;
revoke all on public.assessment_responses from anon;

revoke insert, update, delete on public.assessment_attempts from authenticated;
revoke insert, update, delete on public.assessment_responses from authenticated;

revoke execute on function public.touch_assessment_attempt() from public, anon;

revoke execute on function public.start_assessment_attempt() from public, anon;
grant execute on function public.start_assessment_attempt() to authenticated;

revoke execute on function public.retake_assessment() from public, anon;
grant execute on function public.retake_assessment() to authenticated;

revoke execute on function public.edit_assessment_answers() from public, anon;
grant execute on function public.edit_assessment_answers() to authenticated;

revoke execute on function public.save_assessment_progress(uuid, jsonb) from public, anon;
grant execute on function public.save_assessment_progress(uuid, jsonb) to authenticated;

revoke execute on function public.complete_assessment_attempt(uuid, jsonb) from public, anon;
grant execute on function public.complete_assessment_attempt(uuid, jsonb) to authenticated;
