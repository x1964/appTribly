-- ===========================================================================
-- 0036 — Live notifications
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The bell used to be refreshed only when the shell rendered. A notification
-- that arrived while a member was reading the feed waited for their next
-- navigation, which made the inbox feel like a page rather than a signal.
-- Realtime is already the project's live path for chat; this migration adds the
-- notifications table to the same publication.
--
-- What the browser receives is a Postgres Changes event, not a copy of the row
-- from a privileged process. Realtime evaluates the same SELECT policy the SDK
-- would: `notifications_select_own` returns only the recipient's rows, and the
-- client additionally narrows its subscription with
-- `recipient_id=eq.<the signed-in member>`. The filter is not the authorization.
--
-- `replica identity full` is what lets Realtime evaluate RLS and filters against
-- the changed row for UPDATE and DELETE, not only INSERT. It is also what makes
-- a read-state change in one tab visible in another.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0035
--
-- If the publication is renamed or Realtime is disabled, the guarded block below
-- leaves the database usable: the bell falls back to a count when the tab
-- becomes visible, a reconnect, and every navigation.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The rows Realtime needs to see
-- ---------------------------------------------------------------------------

alter table public.notifications replica identity full;

comment on table public.notifications is
  'One fact per row: this member acted, that way, on this subject. Written only by the security-definer triggers in 0010, 0011, 0022 and 0035 — there is no INSERT policy and no write path in the application.';

-- The badge asks for the caller's unread rows, newest first. The existing
-- `(recipient_id, created_at desc)` index already serves the list; this partial
-- index keeps the count and the badge refresh on the same narrow slice.
create index notifications_recipient_unread_created_idx
  on public.notifications (recipient_id, created_at desc)
  where read_at is null;

comment on index public.notifications_recipient_unread_created_idx is
  'The unread count and the Realtime refresh read: one member, unread rows, newest first.';


-- ---------------------------------------------------------------------------
-- 2. Add the table to Realtime, without failing a database that has no publication
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end
$$;

-- No grants change here. The table still grants SELECT and UPDATE (read_at) to
-- `authenticated` only, and has no INSERT or DELETE policy. Publishing a table
-- does not widen its RLS policies; it only makes the changes available to a
-- subscriber whose own policy matches.
