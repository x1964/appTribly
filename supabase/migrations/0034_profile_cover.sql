-- ===========================================================================
-- 0034 — Profile cover image
-- ===========================================================================
-- A professional profile deserves a cover banner. This adds a single column
-- to `profiles` that stores the object path in the private `profile-covers`
-- bucket. The bucket is created in 0005, so it already exists.
--
-- The cover is optional. When absent, the profile header falls back to the
-- brand gradient used by the avatar, keeping the page consistent.
--
-- Apply to hosted project after review: one column, no policy changes
-- (the existing `profiles` RLS already covers it), no view changes.
-- ===========================================================================

alter table public.profiles
  add column cover_path text;

comment on column public.profiles.cover_path is
  'Object path inside the private `profile-covers` bucket. Null means no cover; the UI falls back to the brand gradient.';

-- The bucket already exists from 0005. No new bucket, no new policies —
-- `profiles` RLS (select/update own) covers the column automatically.