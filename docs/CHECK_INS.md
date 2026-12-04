# Check-ins

The Check-ins feature uses the existing `posts` table and `v_global_feed`. A successful `create_check_in` RPC inserts the Check-in, its item snapshots, and exactly one `posts` row with `post_kind = 'check_in'` in one database transaction. The post stores `check_in_id`, and the unique partial index prevents duplicate activity posts.

Apply `0054_check_ins.sql` before using the feature. `0068_member_local_check_in_day.sql` adds `profiles.timezone` (synced from the browser by `CheckInTimezoneSync`) and derives "today" from it, so a member's Check-in day is their own calendar day rather than the database's UTC date. `0055_check_in_reminder_schedule.sql` registers a five-minute `pg_cron` job when the `pg_cron` extension is already enabled. `0063_check_in_table_privileges.sql` grants `authenticated` SELECT on the check-in tables (0054 created the tables but never granted privileges, which surfaced as `permission denied for table check_ins`). The migrations are intentionally not applied by the local agent.

`0062_check_in_activity_stats.sql` upgrades the feed activity text to name the checked-in activities ("Sara checked in — Coding, Reading") and adds `my_check_in_activity()`, the caller-scoped per-day rollup behind the streak/week helpers in `rules.ts`.

## The board (`0064_check_in_board.sql`)

`/check-ins` is a three-view page (`?view=board|history|favorites`, with `?tab=favorites` kept as a legacy alias):

- **Board** — `get_check_in_board()` returns one row per accepted friend plus the caller, each with `checked_in_today`, `check_in_visibility`, and today's `entry` (or null). The same-day rule is enforced in SQL: a friend's `friends`-visibility check-in only appears in `entry` once the **viewer** has checked in for the same local date; `only_me` check-ins never leave the database. The UI mirrors this in `checkInColumnState()` (`empty | open | locked_private | locked_checkin`) — locked content cannot leak through the API, HTML, or client state because the RPC simply does not return it.
- **History** — `getCheckIns()` paginated list of visible check-ins with `CheckInCard`s; `?edit=<id>` and `?compose=1` open the composer dialog, `?reminders=1` opens reminder settings.
- **Favorites** — friend favourites live in `check_in_friend_favorites` (PK user_id + friend_id), toggled by `set_check_in_friend_favorite()`. Saved (heart) check-ins still render below via `getCheckIns({ favoritesOnly: true })`.

`0065_check_in_feed_teaser.sql` turns the feed post into a teaser: its content is the generic "X submitted their check-in" (item names no longer live in `posts.content`, and old posts are rewritten), the post follows its normal audience rules so friends always see the teaser, and `visible_check_in_ids()` lets the feed pick "View check-in" vs "Check in to see" — the same `check_in_is_visible` rule the detail page enforces.

The composer (`CheckInComposer`) and reminder settings are shared between the dialog hosts and the `[id]` detail page; both accept `onSuccess` so dialog hosts can close on submit.

The reminder dispatcher is `public.dispatch_check_in_reminders()`. It writes an idempotent delivery row only when the viewer has reminders enabled and has not completed a Check-in for the local date. If the hosted Supabase project does not expose `pg_cron`, enable that extension through the project dashboard or schedule the function from the project's approved scheduler. The application does not use browser timers and does not claim that reminders are active until the server-side scheduler is present.

The bell also carries a derived "Daily check-in" card (`getCheckInReminderNudge` in `src/features/check-ins/queries.ts`, wording in `rules.ts`). It is a nudge, not a notification: no row is written, it never counts toward the badge, and it is drawn only while reminders are enabled and `member_local_today()` has no Check-in — so it clears itself the moment one is filed and returns with the next day.

Check-in visibility is `everyone`, `friends` or `only_me` (0067 added `everyone`: any member who can read the author's profile may open it, with no same-day unlock; the feed post's audience mirrors the choice). The `check_in_is_visible` security-definer helper re-derives the viewer from `auth.uid()`, checks the existing friendship and profile-readability rules, and is used by the table policies and favorite RPC. Direct writes to Check-ins and posts are not part of the client contract.
