-- ===========================================================================
-- 0078 - Member locale, notification preferences and push subscriptions
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- Three small, member-owned settings land together because they share the same
-- shape: one row (or one column) per member, readable and writable only by that
-- member, with every multi-row consequence handled elsewhere.
--
--   * `profiles.locale` - the member's interface language ('en' or 'ar'). It
--     lives on the profile rather than only in a cookie so a signed-in member
--     gets the same language on every device; the cookie remains the
--     signed-out / first-paint hint.
--   * `notification_preferences` - per-category on/off switches for the
--     in-app inbox. One row per member, created lazily; absent row means the
--     defaults (everything on), which is why the columns default true.
--   * `push_subscriptions` - Web Push endpoints for the installed app. The
--     browser owns the subscription; this table only remembers which endpoint
--     belongs to which member so a dispatcher can address it later. Sending
--     itself is not part of this migration.
--
-- It also widens the notification vocabulary for the meetup lifecycle that the
-- next migrations introduce: waitlist promotion, reminders, post-meetup
-- feedback and host announcements. `meetup_request_threshold` is used by 0080.
-- Every new kind still flows through `create_notification()`, so the
-- no-self-notification and unread-dedupe rules apply unchanged.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0077
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. Interface language
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists locale text not null default 'en';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_locale_valid'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_locale_valid
      check (locale in ('en', 'ar'));
  end if;
end $$;

comment on column public.profiles.locale is
  'The member''s interface language: en or ar. Mirrored by LOCALES in src/lib/i18n; the cookie of the same name is the signed-out hint.';


-- ---------------------------------------------------------------------------
-- 2. Per-category notification preferences
-- ---------------------------------------------------------------------------
--
-- One row per member, written only by that member. There is no INSERT policy
-- on purpose for reads of other members: nobody else's inbox settings are any
-- of your business, and the dispatcher that will honour these preferences runs
-- as security definer anyway.

create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  meetup_updates boolean not null default true,
  social_activity boolean not null default true,
  community_activity boolean not null default true,
  product_updates boolean not null default true,
  updated_at timestamptz not null default now()
);

comment on table public.notification_preferences is
  'Per-member on/off switches for notification categories. Absent row = all defaults (everything on). Owner reads and writes only their own row.';

alter table public.notification_preferences enable row level security;

create policy notification_preferences_select_own on public.notification_preferences
  for select to authenticated
  using (user_id = auth.uid());

create policy notification_preferences_insert_own on public.notification_preferences
  for insert to authenticated
  with check (user_id = auth.uid());

create policy notification_preferences_update_own on public.notification_preferences
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.notification_preferences from anon;
grant select, insert, update on public.notification_preferences to authenticated;


-- ---------------------------------------------------------------------------
-- 3. Web Push subscriptions
-- ---------------------------------------------------------------------------
--
-- The Push API gives the browser an opaque endpoint URL plus the keys needed to
-- encrypt payloads for it. Both are secrets-ish: the endpoint is a capability
-- (whoever holds it can push to that browser), so the table is owner-only and
-- `anon` gets nothing. `endpoint` is globally unique — two members cannot claim
-- the same browser subscription, which also makes re-subscribing idempotent.
--
-- No DELETE policy: unsubscribing goes through a definer function is overkill
-- for removing your own row, so delete-own is allowed directly — the row only
-- ever addresses the caller's own browser.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null,
  keys jsonb not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,

  constraint push_subscriptions_endpoint_length
    check (char_length(endpoint) between 20 and 2000),
  constraint push_subscriptions_endpoint_https
    check (endpoint ~ '^https://'),
  constraint push_subscriptions_keys_valid
    check (jsonb_typeof(keys) = 'object'
       and keys ? 'p256dh'
       and keys ? 'auth')
);

comment on table public.push_subscriptions is
  'Web Push endpoints belonging to a member''s browsers. Owner-only: the endpoint URL is a send capability. Written by the client subscribe flow through the server; never readable by anyone else.';
comment on column public.push_subscriptions.keys is
  'The subscription''s p256dh and auth keys as JSON, exactly as the Push API returned them.';
comment on column public.push_subscriptions.last_used_at is
  'Set by the dispatcher when a send succeeds or the endpoint is found gone; lets a cleanup pass retire dead subscriptions.';

create unique index push_subscriptions_endpoint_idx
  on public.push_subscriptions (endpoint);

create index push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using (user_id = auth.uid());

create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated
  with check (user_id = auth.uid());

create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated
  using (user_id = auth.uid());

-- No UPDATE policy: a subscription's endpoint and keys are immutable — a changed
-- browser subscription is a new row (new endpoint), and last_used_at is
-- dispatcher bookkeeping that definer code owns.

revoke all on public.push_subscriptions from anon;
grant select, insert, delete on public.push_subscriptions to authenticated;


-- ---------------------------------------------------------------------------
-- 4. Notification vocabulary for the meetup lifecycle
-- ---------------------------------------------------------------------------
--
-- Re-created from 0075 with five kinds appended. `subject_type` already accepts
-- 'session' (0072) and gains 'meetup_request' for the cold-start flow in 0080.

alter table public.notifications drop constraint notifications_kind_valid;
alter table public.notifications add constraint notifications_kind_valid check (
  kind in (
    'follow',
    'post_like',
    'post_comment',
    'tribe_invitation',
    'membership_approved',
    'friend_request',
    'friend_accepted',
    'circle_invitation',
    'direct_message',
    'admin_warning',
    'event_live',
    'event_rejected',
    'community_post',
    'meetup_request_threshold',
    'waitlist_promoted',
    'meetup_reminder',
    'meetup_feedback_request',
    'meetup_announcement'
  )
);

alter table public.notifications drop constraint notifications_subject_valid;
alter table public.notifications add constraint notifications_subject_valid check (
  (subject_type is null and subject_id is null)
  or (
    subject_type in ('post', 'tribe', 'circle', 'conversation', 'session', 'meetup_request')
    and subject_id is not null
  )
);
