-- ===========================================================================
-- 0013 — Profile favourites
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- A profile says what a member does (role, experience, skills) and what they
-- want to do next (collaboration goals). It says nothing about what they like,
-- which is most of what somebody reads a profile for once they know the first
-- part. This migration adds that: four short lists a member writes about
-- themselves — favourite books, YouTube channels, films and shows — shown on
-- /members/<username> beside the interests they already pick in onboarding.
--
-- What a favourite is
-- -------------------
-- One row per entry, in one table, discriminated by `kind`:
--
--   * `book`    — title + credit (the author).
--   * `channel` — title + credit (the handle, as the member writes it).
--   * `movie`   — title + year.
--   * `show`    — title + year, and an optional end year: null means the show
--                 is still running, which is what the editor's hint says.
--
-- The columns are shared because the shape is shared, and the CHECK constraint
-- `profile_favorites_shape_valid` is what ties each kind to the columns it is
-- allowed to fill. Without it the table would accept an author on a film, and
-- the interface would have to decide which of two contradictory values to draw.
--
-- `position` is 0..9 and unique per (profile, kind), which is two statements in
-- one: a list keeps the order the member arranged it in, and a list can never
-- hold more than ten entries. Ordering is stored rather than derived because
-- these lists are curated by hand, not sorted by a rule.
--
-- Who may write it
-- ----------------
-- Nobody from the application: `public.profile_favorites` has no INSERT, UPDATE
-- or DELETE policy at all. Every change goes through
-- `public.set_profile_favorites`, which re-derives the caller from auth.uid().
-- Reading is the same gate `profile_skills` has used since 0001 —
-- `public.profile_is_readable`, which is a private profile's owner, a member
-- who may otherwise see that profile, and nobody else — so a private profile's
-- favourites are as private as the profile, and a block hides them from both
-- sides. Nothing here re-implements visibility: it calls the one function that
-- already answers that question.
--
-- What this migration does NOT do
-- -------------------------------
-- No links out. A favourite is a title, an author and a year — text a member
-- wrote — and not a URL, so the product never renders a member-supplied link
-- that nobody vets. No "currently reading", no ratings, no reviews, no
-- automatic import from Goodreads/YouTube: every one of those is a second
-- product with a data source behind it, and the profile spec records them as
-- deferred rather than faking an empty shell for them
-- (docs/PRODUCT_SPEC.md §4.3).
--
-- The member's *interests* are deliberately untouched. They are the catalogue
-- picks that discovery filters and shared-interest counts are built on
-- (`0001_initial_schema.sql`), so the new Interests card reads them rather than
-- inventing a second, free-form list with the same name.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0012
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The list
-- ---------------------------------------------------------------------------

create table public.profile_favorites (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  position smallint not null,
  title text not null,
  credit text,
  year smallint,
  end_year smallint,
  created_at timestamptz not null default now(),

  constraint profile_favorites_kind_valid
    check (kind in ('book', 'channel', 'movie', 'show')),
  -- 0..9 is what makes a list at most ten entries long.
  constraint profile_favorites_position_valid check (position between 0 and 9),
  constraint profile_favorites_title_length
    check (char_length(title) between 1 and 120),
  constraint profile_favorites_credit_length
    check (credit is null or char_length(credit) between 1 and 120),
  constraint profile_favorites_year_valid
    check (year is null or year between 1800 and 2200),
  constraint profile_favorites_end_year_valid
    check (end_year is null or (year is not null and end_year between year and 2200)),
  -- Which columns a kind may fill, in one place. A film with an author, a book
  -- with a release year and a show that ends before it starts are all refused
  -- here rather than by four rules spread across the interface.
  constraint profile_favorites_shape_valid check (
    case kind
      when 'book' then credit is not null and year is null and end_year is null
      when 'channel' then credit is not null and year is null and end_year is null
      when 'movie' then credit is null and year is not null and end_year is null
      when 'show' then credit is null and year is not null
      else false
    end
  ),
  constraint profile_favorites_position_unique unique (profile_id, kind, position)
);

comment on table public.profile_favorites is
  'A member''s own favourites, four lists discriminated by kind, at most ten entries each. Written only by public.set_profile_favorites — there is no write policy and no write path in the application.';
comment on column public.profile_favorites.kind is
  'Mirrored by FAVORITE_KINDS in src/lib/constants.ts. Which of credit / year / end_year this row may fill is decided by profile_favorites_shape_valid, not by the reader.';
comment on column public.profile_favorites.credit is
  'A book''s author, or a channel''s handle as the member wrote it. Null on a film or a show, which are credited to nobody in particular.';
comment on column public.profile_favorites.end_year is
  'A show''s last year. Null means it is still running, which is what the editor tells the member before they leave it empty.';
comment on column public.profile_favorites.position is
  'The member''s own order, 0..9. Stored rather than derived: these lists are curated by hand, not sorted by a rule.';

-- A profile page reads all four lists in one go, ordered by the order the
-- member chose.
create index profile_favorites_profile_idx
  on public.profile_favorites (profile_id, kind, position);


-- ---------------------------------------------------------------------------
-- 2. Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profile_favorites enable row level security;

-- Readable exactly when the profile is: the same helper 0001 gave
-- `profile_skills`, which answers "own profile, or a readable one without a
-- block". A private member's favourites are therefore invisible to everybody
-- else, and a block hides them in both directions, without this file restating
-- the rule.
create policy profile_favorites_select_readable on public.profile_favorites
  for select to authenticated
  using (public.profile_is_readable(profile_id));

-- No INSERT, UPDATE or DELETE policy, on purpose (see the header). Every write
-- goes through the SECURITY DEFINER function below, which re-derives the caller
-- and can therefore only ever write the caller's own lists.


-- ---------------------------------------------------------------------------
-- 3. Writing a list
-- ---------------------------------------------------------------------------
--
-- One function, four kinds. The payload is a JSON array of entries because an
-- entry is not one value: it is a title plus whichever of the three optional
-- fields its kind allows, and a signature of parallel arrays would let a caller
-- send a title without knowing which entry it belonged to.
--
-- The delete and the insert are one transaction, so a list is never left
-- half-replaced — the same reason `set_profile_skills` (0001) exists rather
-- than two round trips. The shape CHECK constraint on the table remains the
-- backstop for a request that skipped the interface, which is why this function
-- does not restate it.

create or replace function public.set_profile_favorites(p_kind text, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := auth.uid();
  v_items jsonb := coalesce(p_items, '[]'::jsonb);
  v_count integer;
begin
  if v_caller is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;

  if p_kind is null or p_kind not in ('book', 'channel', 'movie', 'show') then
    raise exception 'FAVORITE_KIND_UNKNOWN' using errcode = '22023';
  end if;

  if jsonb_typeof(v_items) <> 'array' then
    raise exception 'FAVORITES_INVALID' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(v_items);

  -- Mirrors profile_favorites_position_valid: ten positions, so at most ten
  -- entries. Refused by name here because "one of the values is not allowed"
  -- would not tell a member that the list is too long for its own card.
  if v_count > 10 then
    raise exception 'TOO_MANY_FAVORITES' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_caller) then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- A title is the one field every entry has, so an entry without one is a
  -- blank row in a list rather than a value out of range.
  if exists (
    select 1
    from jsonb_to_recordset(v_items) as item (title text)
    where item.title is null or btrim(item.title) = ''
  ) then
    raise exception 'FAVORITES_INVALID' using errcode = '22023';
  end if;

  delete from public.profile_favorites f
   where f.profile_id = v_caller
     and f.kind = p_kind;

  insert into public.profile_favorites (
    profile_id, kind, position, title, credit, year, end_year
  )
  select
    v_caller,
    p_kind,
    item.position,
    btrim(item.title),
    -- An empty string is what a cleared input sends; the column stores "no
    -- credit" as null, so a blank never becomes a value.
    nullif(btrim(coalesce(item.credit, '')), ''),
    item.year,
    item.end_year
  from jsonb_to_recordset(v_items) as item (
    position smallint,
    title text,
    credit text,
    year smallint,
    end_year smallint
  );

  return v_count;
end;
$$;

comment on function public.set_profile_favorites(text, jsonb) is
  'Replaces the caller''s own list of one kind in one transaction. Takes a JSON array of {position, title, credit, year, end_year}; raises FAVORITES_INVALID for a blank title, TOO_MANY_FAVORITES past ten, and lets the shape constraint refuse an entry whose kind may not carry its fields.';


-- ---------------------------------------------------------------------------
-- 4. Privileges (explicit: never rely on project default privileges — see 0003)
-- ---------------------------------------------------------------------------

-- Readable when the profile is; changed only by the function.
grant select on public.profile_favorites to authenticated;
revoke insert, update, delete on public.profile_favorites from anon, authenticated;
revoke all on public.profile_favorites from anon;

revoke execute on function public.set_profile_favorites(text, jsonb) from public, anon;
grant execute on function public.set_profile_favorites(text, jsonb) to authenticated;
