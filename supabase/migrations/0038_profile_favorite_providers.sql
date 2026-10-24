-- ===========================================================================
-- 0038 — Provider-backed favourite metadata
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- 0013 stored a favourite as text the member typed: a title, an author or
-- handle, and a year. The profile could therefore draw a typographic tile but
-- not the cover, poster or channel picture the design reference shows. This
-- migration adds the missing catalogue identity so a member can pick a real
-- book, channel, film or show from its provider and have the profile keep the
-- artwork after a reload:
--
--   * `provider`      — google_books, youtube or tmdb.
--   * `provider_id`   — the provider's stable identifier (Google Books volume
--                       id, YouTube channel id, TMDB id).
--   * `image_url`     — the cover, poster or channel picture, https only.
--   * `external_url`  — the public page the artwork belongs to, https only.
--
-- The identifier is what makes a favourite a catalogue row rather than a name.
-- Two different books can be called "The Sea"; their volume ids cannot collide.
-- A partial unique index therefore refuses the same provider row twice in one
-- list, while the existing (profile_id, kind, position) uniqueness still
-- guarantees that one slot holds one entry.
--
-- Rows written before this migration have no provider. That is deliberate:
-- they are the member's own words and are never rewritten. The reader draws
-- them exactly as before (initials on a tint) and only renders artwork when the
-- database actually holds a provider image.
--
-- Who may write it
-- ----------------
-- Nobody from the application. There is still no INSERT, UPDATE or DELETE
-- policy and no write privilege on the table: every change goes through
-- `public.set_profile_favorites`, which re-derives the caller from auth.uid()
-- and replaces one list in one transaction. This migration only teaches the
-- function to carry the four new fields.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0037
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Catalogue identity
-- ---------------------------------------------------------------------------

alter table public.profile_favorites
  add column provider text,
  add column provider_id text,
  add column image_url text,
  add column external_url text;

comment on column public.profile_favorites.provider is
  'Where the entry came from: google_books, youtube or tmdb. Null on a row the member typed by hand; that row keeps its typographic tile.';
comment on column public.profile_favorites.provider_id is
  'The provider''s stable identifier - a Google Books volume id, a YouTube channel id or a TMDB id. Never the display title, which is not unique.';
comment on column public.profile_favorites.image_url is
  'Cover, poster or channel picture, https only. Metadata read from the provider when the member picked the entry; the profile does not search again on every render.';
comment on column public.profile_favorites.external_url is
  'The public provider page the entry links to. https only, so a stored favourite can never become a javascript: or data: link.';

-- A longer title and credit than 0013 allowed: a real catalogue title can exceed
-- 120 characters, and an author field can hold several names. The application
-- limit in src/lib/constants.ts mirrors these numbers.
alter table public.profile_favorites
  drop constraint profile_favorites_title_length,
  drop constraint profile_favorites_credit_length,
  add constraint profile_favorites_title_length
    check (char_length(title) between 1 and 200),
  add constraint profile_favorites_credit_length
    check (credit is null or char_length(credit) between 1 and 200);

alter table public.profile_favorites
  add constraint profile_favorites_provider_valid check (
    provider is null
    or (provider = 'google_books' and kind = 'book')
    or (provider = 'youtube' and kind = 'channel')
    or (provider = 'tmdb' and kind in ('movie', 'show'))
  ),
  add constraint profile_favorites_provider_id_required check (
    (provider is null) = (provider_id is null)
  ),
  add constraint profile_favorites_provider_id_length check (
    provider_id is null or char_length(provider_id) between 1 and 120
  ),
  add constraint profile_favorites_image_url_valid check (
    image_url is null
    or (char_length(image_url) between 1 and 500 and image_url ~ '^https://')
  ),
  add constraint profile_favorites_external_url_valid check (
    external_url is null
    or (char_length(external_url) between 1 and 500 and external_url ~ '^https://')
  );

-- One catalogue entry appears at most once in one list. Hand-written rows have
-- no provider and are excluded, because two members may genuinely type the same
-- title twice on purpose - the cap and the position still bound them.
create unique index profile_favorites_provider_unique
  on public.profile_favorites (profile_id, kind, provider, provider_id)
  where provider is not null and provider_id is not null;

-- ---------------------------------------------------------------------------
-- 2. The shape a kind may carry
-- ---------------------------------------------------------------------------
--
-- 0013 required an author or handle on a book or channel, and a year on a film
-- or show. Provider metadata is not always complete: Google Books occasionally
-- has no author, YouTube search has no handle for every channel, and TMDB has
-- no release date for an announced title. Refusing those would make the API
-- integration fail on real results, so the shape now pins only what a kind may
-- *not* carry. A missing value is drawn as missing rather than invented.

alter table public.profile_favorites drop constraint profile_favorites_shape_valid;

alter table public.profile_favorites
  add constraint profile_favorites_shape_valid check (
    case kind
      when 'book' then year is null and end_year is null
      when 'channel' then year is null and end_year is null
      when 'movie' then credit is null and end_year is null
      when 'show' then credit is null
      else false
    end
  );

-- ---------------------------------------------------------------------------
-- 3. Writing a list
-- ---------------------------------------------------------------------------
--
-- The signature is unchanged; the recordset carries four more keys. Keeping one
-- function means the delete-and-insert, the caller derivation and the cap stay
-- in the one place that already owns them.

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

  if v_count > 10 then
    raise exception 'TOO_MANY_FAVORITES' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_caller) then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;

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
    profile_id, kind, position, title, credit, year, end_year,
    provider, provider_id, image_url, external_url
  )
  select
    v_caller,
    p_kind,
    item.position,
    btrim(item.title),
    nullif(btrim(coalesce(item.credit, '')), ''),
    item.year,
    item.end_year,
    nullif(btrim(coalesce(item.provider, '')), ''),
    nullif(btrim(coalesce(item.provider_id, '')), ''),
    nullif(btrim(coalesce(item.image_url, '')), ''),
    nullif(btrim(coalesce(item.external_url, '')), '')
  from jsonb_to_recordset(v_items) as item (
    position smallint,
    title text,
    credit text,
    year smallint,
    end_year smallint,
    provider text,
    provider_id text,
    image_url text,
    external_url text
  );

  return v_count;
end;
$$;

comment on function public.set_profile_favorites(text, jsonb) is
  'Replaces the caller''s own list of one kind in one transaction. Takes a JSON array of {position, title, credit, year, end_year, provider, provider_id, image_url, external_url}; raises FAVORITES_INVALID for a blank title, TOO_MANY_FAVORITES past ten, and lets the shape and provider constraints refuse an entry whose kind may not carry its fields.';
