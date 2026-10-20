-- ===========================================================================
-- 0019 - Private product feedback
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The rail's Feedback row is a real destination, not a promise: it opens a form
-- that writes one row here. The table is deliberately small and private - the
-- member can read only their own feedback, nobody can update or delete it, and
-- the operator reads it with the service role or the SQL editor.
--
-- What it deliberately does not do
-- --------------------------------
--   * No column, value or row on an existing table is touched.
--   * No feedback is seeded or invented.
--   * No service-role key exists in the application; the member writes through
--     their own RLS client, and the author column is pinned to auth.uid().
--
-- Apply after 0018:
--
--   supabase db push            # or the SQL editor, in order
--
-- ===========================================================================

create table public.product_feedback (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint product_feedback_body_length
    check (char_length(btrim(body)) between 1 and 2000)
);

comment on table public.product_feedback is
  'Private product feedback. Readable only by its author (policy) and the operator (service role / SQL).';
comment on column public.product_feedback.body is
  'What the member wrote, 1-2000 characters after trimming.';

create index product_feedback_author_created_idx
  on public.product_feedback (author_id, created_at desc);

alter table public.product_feedback enable row level security;

create policy product_feedback_insert_own on public.product_feedback
  for insert to authenticated
  with check (author_id = auth.uid());

create policy product_feedback_select_own on public.product_feedback
  for select to authenticated
  using (author_id = auth.uid());

-- The table is not public and no caller may rewrite or erase a sent note.
revoke all on public.product_feedback from anon, authenticated;
grant select, insert on public.product_feedback to authenticated;
