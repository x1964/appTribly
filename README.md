# Tribly

**Find your people. Share what you love. Grow together.**

Tribly is a platform for interest-based communities and real-world
connection. Members discover each other by the interests and goals they share,
join small focused **communities**, show up to **meetups**, and share what they
are into in the **community feed**.

Built with Next.js (App Router), React, strict TypeScript, Tailwind CSS and
Supabase (PostgreSQL + Auth + Row Level Security).

---

## Quick start

```bash
npm install
cp .env.example .env.local     # PowerShell: Copy-Item .env.example .env.local
# put your Supabase URL + publishable key into .env.local
npm run dev
```

Open <http://localhost:3000>. Without credentials the app still starts: the
landing page renders and product pages show a "not connected to Supabase yet"
notice instead of crashing.

Set up the database (migrations, seed data, local stack) in
[`docs/SETUP.md`](./docs/SETUP.md).

---

## What works today

| Area | Status |
| --- | --- |
| Marketing landing page | ✅ |
| Auth: sign up, sign in, sign out, password recovery, protected routes | ✅ |
| Google sign-up and sign-in, next to the email and password form | ⚠️ Needs the Google provider switched on in the Supabase project (see [`docs/SETUP.md`](./docs/SETUP.md), section 5) |
| Onboarding and editable profiles (interests from a curated catalogue, visibility) | ✅ |
| Member profile pictures: upload, replace, remove, and shown wherever the member appears | ⚠️ Needs migration `0005` applied to the database (see below) |
| Discovery: filters, pagination, transparent shared-interest / shared-goal ranking | ✅ |
| Communities: create, join, private-community requests, moderation, ownership transfer | ✅ |
| Tribe workspace: invitation-only tribes and invitations, tribe chat with live updates, projects, a task board | ⚠️ Needs migration `0007` applied to the database (see below) |
| Coworking sessions: host, capacity-safe join/leave, participant list, restricted meeting link | ✅ |
| Trust & safety: blocking (mutually enforced) and private reporting | ✅ |
| Dashboard aggregating your tribes, sessions and members to meet | ✅ |
| Community feed: Global / Egypt / Alexandria / Communities / Friends / Just You views, composer, likes, private bookmarks, comments, edit/delete, reporting | ⚠️ Needs migrations `0004` and `0018` applied to the database (see below) |
| Following a member (one-way; it no longer scopes the feed) | ⚠️ Needs migration `0009` applied to the database (see below) |
| Notifications: a bell in the top navbar, an unread count, and one row per follow, like, comment, friend request, friend acceptance and tribe invitation | ⚠️ Needs migration `0010` applied to the database (see below) |
| Friends: ask, accept, decline, withdraw, remove, and a `/friends` screen for your own friends and requests | ⚠️ Needs migration `0011` applied to the database (see below) |
| Blocked-members list | ⚠️ Needs migration `0002` applied to the database (see below) |

Everything above is enforced by Row Level Security in the database, not by the
UI. See [`docs/SECURITY.md`](./docs/SECURITY.md).

### Required database steps

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

1. **Table privileges.** Migration `supabase/migrations/0003_table_privileges.sql`
   grants the `authenticated` role the table privileges that `0001` assumed
   Supabase would provide as a project default. On a project that lacks those
   defaults, a signed-in member cannot read any table and every product page
   fails with `permission denied for table …` — apply `0003`.
2. **Community feed.** `supabase/migrations/0004_post_feed.sql` adds the `posts`,
   `post_likes`, `post_comments` and `post_bookmarks` tables, their policies,
   their rate-limit triggers, the read models the feed renders from, and the
   `'post'` report subject. Until it is applied, `/feed` keeps working as a page
   but says it could not load the posts rather than showing an empty feed.
3. **Trust & safety read models.**
   `supabase/migrations/0002_safety_read_models.sql` adds the two helpers the
   `Settings → Trust & safety` page needs to list the members you have blocked.
   Until it is applied, everything keeps working and that page shows an honest
   "needs a database update" warning rather than a misleading empty list.
4. **Profile pictures.** `supabase/migrations/0005_profile_avatars.sql` creates
   the `avatars` Storage bucket, adds `profiles.avatar_path` with the constraint
   that pins a picture to its owner's folder, and adds the write policies. Until
   it is applied, `Settings → Profile` shows a "needs a database update" warning
   where the picture editor would be, and every avatar stays initials.
5. **Usernames.** `supabase/migrations/0006_username_registration.sql` makes the
   username the member's own choice: `public.username_available(candidate)` is the
   boolean question the sign-up form asks before an account exists (granted to
   `anon`, because the caller is not signed in yet), and `handle_new_user()` uses
   the chosen username instead of deriving one from the e-mail address, refusing
   the registration if it has just been taken. It changes no table and no row.
   Until it is applied, the sign-up field says the database needs that migration
   rather than silently assigning a different username.
6. **Tribe workspace.** `supabase/migrations/0007_tribe_workspace.sql` adds
   invitation-only tribes and invitations, the tribe chat (`tribe_messages`, and a
   publication guarded so plain PostgreSQL still applies the file), projects, the
   task board, four read models and the directory's activity columns. It is
   additive for data, and it rewrites one policy
   (`tribe_memberships_insert_self`) so an invitation-only tribe has no
   self-service way in. Until it is applied, `/tribes` works as it does today and
   the workspace tabs are unavailable — the code asks for tables that do not exist
   yet rather than pretending the tribe is empty.
7. **Following.** `supabase/migrations/0009_follows.sql` adds `public.follows`
   (one-way, no self-follow, no `select` policy) and the three definer helpers the
   interface reads it through, and it appends a follow column to
   `v_profile_detail` and `v_post_feed`. It is additive and safe on a live project
   — `create or replace view` keeps the granted privileges. Until it is applied,
   `/<username>` says the database needs the update instead of drawing a
   follow control (the profile read reports no follow columns at all, so nothing
   renders a zeroed count), while the feed no longer reads a follow column and
   keeps loading.
8. **Notifications.** `supabase/migrations/0010_notifications.sql` adds
   `public.notifications`, one read model (`v_notification_list`) and the one
   `security definer` writer the five triggers call: a follow, a like, a comment,
   a tribe invitation and an approved join request each write a row, and nothing
   else can — the table has no `insert` policy at all, and the only column a
   member may change is `read_at`. It is additive and safe on a live project.
   Until it is applied, the navbar draws the bell but no badge (rather than a zero
   it cannot back up) and opening it says the database needs the update.
9. **Friends.** `supabase/migrations/0011_friendship.sql` adds
   `public.friendships` (one row per pair, `pending` or `accepted`, with a
   canonical unique index so a duplicate is impossible in either direction), the
   four functions of the life cycle, the derived `friendship_status`, the
   `v_friend_list` read model, `/friends`, and two more notification kinds. It is
   additive in schema, **but it is the migration that changes the most
   behaviour**: the table deliberately has no write policy *and* no write
   privilege — a direct write could set `status = 'accepted'` and forge consent —
   and it replaces `profile_is_readable` (an accepted friend may read a private
   profile; a pending requester is readable by the addressee only) and
   `v_notification_list`. Until it is applied, `/friends` says the database needs
   the update, and a profile draws the follow control but no friend control and no
   friend count.
10. **Google profile names.** `supabase/migrations/0012_oauth_profile_names.sql`
   replaces the one trigger that creates a profile, teaching it the keys an OAuth
   provider uses for the member's name (`full_name`, `name`) instead of only the
   one the sign-up form sends, and clamping the result to the column's own range.
   Without it a Google member still signs up successfully — their display name is
   simply derived from their e-mail prefix until they change it. No table, policy,
   view or privilege is touched, and no existing profile changes.

Google sign-in is not a migration: it is a provider switch in the Supabase project
plus a Google OAuth client, documented step by step in
[`docs/SETUP.md`](./docs/SETUP.md) section 5. Nothing about it is stored in this
repository — no client secret, no key — because the exchange happens between
Google and Supabase and this app only receives the resulting session at
`/auth/callback`.

---

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen && tsc --noEmit` (strict) |
| `npm test` | Vitest unit + integration suites |
| `npm run db:validate` | Parse every `supabase/**/*.sql` with the real Postgres grammar, and check that a replaced view only appends columns |
| `npm run db:start` / `db:reset` / `db:types` | Local Supabase stack / reapply migrations + seed / regenerate types |
| `npm run verify` | `db:validate` → `lint` → `typecheck` → `test` |

`npm run e2e` is declared but the end-to-end suite is **not written yet**, and
Playwright is not installed.

---

## Project structure

```
src/
  app/          # routes only — (marketing), (auth), (platform)
  features/     # one folder per capability: schemas, rules, filters, queries, actions, components
  components/   # ui primitives, layout, shared widgets
  lib/          # supabase clients, errors, notices, datetime, constants
  types/        # hand-maintained database types and view models
  proxy.ts      # session refresh + optimistic routing (Next 16 successor of middleware)
supabase/
  migrations/   # 0001 schema, 0002 safety read models, 0003 table privileges,
                # 0004 community feed, 0005 profile pictures,
                # 0006 username registration, 0007 tribe workspace,
                # 0008 focus posts, 0009 following, 0010 notifications,
                # 0011 friendship, 0012 Google profile names,
                # 0013 favourites, 0014 profile identity,
                # 0015 interest communities, 0016 interest catalogue,
                # 0017 collaboration goals, 0018 feed author country,
                # 0019 feedback, 0020 circles, 0021 direct messages,
                # 0022 circles workspace, 0023-0030 IRL and meetups,
                # 0031 removal of the technology catalogue,
                # 0032 the short profile address and its reserved names,
                # 0033-0036 feed, assessment, notifications and realtime,
                # 0037 administrator-approved profile verification
  seed.sql      # empty; the technology catalogue retired in 0031 was its only content
  seed.demo.sql # optional local-only demo content
tests/          # unit + integration
```

Full detail: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

---

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md) | Problem, personas, feature set, user flows, data model, non-goals |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | Stack, layering, request path, Supabase access, testing, scope decisions |
| [`docs/SETUP.md`](./docs/SETUP.md) | Environment, database, auth configuration, verification, troubleshooting |
| [`docs/SECURITY.md`](./docs/SECURITY.md) | Enforcement layers, RLS policy table, atomic mutations, known gaps, reviewer checklist |
| [`AGENTS.md`](./AGENTS.md) | Working conventions for contributors and coding agents |

---

## Scope

This is an **MVP**. English/LTR only; Arabic and RTL support is explicitly
deferred rather than half-built. Also out of scope for now: direct messages
between members, payments, AI matching, **e-mail and push** notifications (in-app
notifications are built — see migration `0010`), post image attachments, calendar
sync and a native mobile app. None of them has a placeholder button in the UI. See
[`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md#7-non-goals-for-the-mvp).

Members can set a **profile picture**, and that is the only image the app stores.
A post still has no attachments of its own (that needs a bucket and a policy set
separate from the `avatars` bucket), and notifications have no page — the bell is
a panel in the top bar that loads the newest twenty and says how many more there
are. Both are documented as deferred rather than stubbed.

Known gaps are listed honestly in
[`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md#11-known-gaps) and
[`docs/SECURITY.md`](./docs/SECURITY.md#7-known-gaps-and-accepted-risks-mvp).
