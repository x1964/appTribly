-- ===========================================================================
-- 0039 — Favourite provider metadata shape
-- ===========================================================================
--
-- A hand-written favourite has no catalogue identity or provider metadata.
-- A provider-backed favourite has the provider id and public page needed to
-- explain where its artwork came from. The application validates this shape too,
-- but the database remains the authority for direct RPC callers.
--
-- Apply explicitly, in order, after 0038:
--
--   supabase db push
-- ===========================================================================

alter table public.profile_favorites
  add constraint profile_favorites_provider_metadata_shape check (
    (
      provider is null
      and provider_id is null
      and image_url is null
      and external_url is null
    )
    or (
      provider is not null
      and provider_id is not null
      and external_url is not null
    )
  );

comment on constraint profile_favorites_provider_metadata_shape on public.profile_favorites is
  'Hand-written rows carry no provider metadata; provider-backed rows carry a provider id and public page.';
