# Check-ins

The Check-ins feature uses the existing `posts` table and `v_global_feed`. A successful `create_check_in` RPC inserts the Check-in, its item snapshots, and exactly one `posts` row with `post_kind = 'check_in'` in one database transaction. The post stores `check_in_id`, and the unique partial index prevents duplicate activity posts.

Apply `0054_check_ins.sql` before using the feature. `0055_check_in_reminder_schedule.sql` registers a five-minute `pg_cron` job when the `pg_cron` extension is already enabled. The migrations are intentionally not applied by the local agent.

The reminder dispatcher is `public.dispatch_check_in_reminders()`. It writes an idempotent delivery row only when the viewer has reminders enabled and has not completed a Check-in for the local date. If the hosted Supabase project does not expose `pg_cron`, enable that extension through the project dashboard or schedule the function from the project's approved scheduler. The application does not use browser timers and does not claim that reminders are active until the server-side scheduler is present.

Check-in visibility is either `friends` or `only_me`. The `check_in_is_visible` security-definer helper re-derives the viewer from `auth.uid()`, checks the existing friendship and profile-readability rules, and is used by the table policies and favorite RPC. Direct writes to Check-ins and posts are not part of the client contract.
