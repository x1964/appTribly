# Tribly — Architecture

How the code is organised, why it is organised that way, and what the request
path actually looks like.

---

## 1. Stack

| Concern | Choice | Version |
| --- | --- | --- |
| Framework | Next.js App Router (`src/app`) | 16.4.2 |
| UI runtime | React | 19.3.0 |
| Language | TypeScript (strict) | 5.x |
| Styling | Tailwind CSS v4 (`@tailwindcss/turbopack`) | 4.x |
| Typography | Manrope, variable and self-hosted by `next/font`; Geist Mono for code | bundled with Next |
| Icons | `lucide-react` | 1.59.0 |
| Database / Auth | Supabase (PostgreSQL, Auth, RLS) | `@supabase/supabase-js` 2.118.0, `@supabase/ssr` 0.12.7 |
| Validation | Zod | 4.x |
| Tests | Vitest | 5.x |

The repository is a plain single Next.js app — **no monorepo, no workspace
packages**, npm only, with `src/app` as the single App Router location.

### Notable Next.js 16 behaviours this codebase depends on

* `params` and `searchParams` are **Promises** — every page awaits them.
* `cookies()` / `headers()` are async.
* **Cache Components** (`cacheComponents: true`) are enabled, so anything that
  reads request state must render inside a `<Suspense>` boundary. That is why
  every product page is a thin wrapper around a `async function …Screen()` child.
* **A clock read during a prerender is an error, not a warning.** `Date.now()`,
  `new Date()` and friends are reported as *unstable values* ("Blocking Route")
  when they run in the prerender pass of a route. `createSupabaseServerClient()`
  therefore opens with `await io()`: `@supabase/auth-js` reads the clock while it
  loads the stored session, so the suspension point is placed at the single
  doorway to the database. Every render-time clock read in the app sits after it
  (for example `new Date()` in `features/sessions/queries.ts`), which is why no
  page reads the clock before its session does.
* **`middleware.ts` is gone** — request interception lives in `src/proxy.ts`
  (Node runtime only).
* `next lint` was removed, so linting is `eslint .`.

---

## 2. Directory layout

```
src/
  app/                       # routes only — thin, no business logic
    (marketing)/             # public landing page
    (auth)/                  # login, sign-up, forgot/reset password
    (platform)/              # the signed-in product
      feed/  dashboard/  discover/  tribes/  sessions/  [username]/  members/  friends/  settings/  onboarding/
    auth/callback/route.ts   # exchange the auth code for a session (email links and Google)
    layout.tsx  error.tsx  not-found.tsx  loading.tsx
  proxy.ts                   # session refresh + optimistic routing

  features/<name>/           # one folder per product capability
    schemas.ts               # Zod input validation
    rules.ts                 # pure business rules (unit-testable)
    filters.ts               # URL <-> filter-state parsing
    queries.ts               # server-only reads (RLS-scoped)
    actions.ts               # "use server" mutations
    components/              # feature UI

  components/
    ui/                      # design-system primitives (button, card, alert, …)
    layout/                  # headers, nav, footer, logo
    shared/                  # cross-feature widgets (tag picker, setup notice)

  lib/
    supabase/{env,server,browser,storage,update-session}.ts
    constants.ts  labels.ts  errors.ts  notices.ts  datetime.ts
    form-data.ts  username.ts  rate-limit.ts  redirects.ts  request-origin.ts  utils.ts

  types/
    database.types.ts        # hand-maintained types for the SQL schema
    domain.ts                # view models + ActionState
```

The capabilities today are `auth`, `profiles`, `discovery`, `tribes`, `chat`,
`projects`, `tasks`, `sessions`, `feed`, `follows`, `friends`, `favorites`,
`notifications` and `safety`. `chat`, `projects` and `tasks` are the three that belong to
a tribe
rather than to the product as a whole: they are separate folders because they own
their own schemas, rules and mutations, and they read the tribe's membership only
through the database (see §5). `follows` owns one relationship between two
members — a one-way follow — and its Server Action; the counts it renders arrive
with the profile row, because the profile read model carries them.
`notifications` owns the bell: its read model is a view, its writers are database
triggers, and its only mutations are "mark this one read" and "mark all read".
Opening the panel is a read and nothing else. The one thing it shows that is
*not* a notification — the profile-setup nudge — is derived from the member's own
profile on the server and counted by nothing, which is why the bell stays a pure
read of that inbox plus one standing invitation
(`features/profiles/rules.ts` → `profileSetupNudge`). The bell's badge slot is
shared between the two and never adds them: `notificationIndicator` gives it to
the unread count when there is one and to a dot for the nudge otherwise. The bell
also owns the project's second Realtime subscription: one channel per signed-in
member, filtered to `recipient_id`, with RLS still the authority and a stored
count re-read after a reconnect or when the tab becomes visible.
`favorites` owns the four lists a member writes on their own profile — one table,
one `security definer` writer, and per-kind vocabulary in `rules.ts` shared by
the shelf that draws an entry and the editor that produces it. Its `queries.ts`
reads through the profile's own RLS policy, so the feature never restates who may
see a list (see §5). `0038_profile_favorite_providers.sql` adds the catalogue
identity a provider entry keeps (`provider`, `provider_id`, `image_url`,
`external_url`) and teaches `set_profile_favorites` to carry it; the table still
has a read policy and no write policy, so the writer remains the only way in.
`providers/` is the server-only half: `mapping.ts` turns each catalogue's JSON
into one shape (pure and unit-tested), `config.ts` answers whether a catalogue is
configured, and `search.ts` calls it with a timeout and a five-minute cache. The
browser reaches that layer only through the authenticated Route Handler
`app/api/favorites/search/route.ts`, which validates the query, rate-limits per
member and returns a stable status — `ok`, `unconfigured`, `invalid`,
`rate-limited` or `error` — rather than ever inventing results. Keys are read on
the server from `GOOGLE_BOOKS_API_KEY` (optional), `YOUTUBE_DATA_API_KEY` and
`TMDB_READ_ACCESS_TOKEN`; none is a `NEXT_PUBLIC_` variable.

### The dependency rule

```
app/ (routes)  ->  features/ (capability)  ->  lib/ + types/ (shared)
```

* `app/` composes features. It holds no queries, no validation and no business
  rules; a page reads its inputs, guards the viewer and renders feature
  components.
* `features/` never import from each other's `components/`, and never from
  `app/`. Cross-feature reuse goes through `components/shared/` or `lib/`.
* `lib/` and `types/` import from nothing above them.

This is what keeps a feature deletable: removing `features/safety/` and its
routes removes the capability, and nothing else breaks.

### The five files inside a feature

The same shape repeats for every capability, which is why an unfamiliar feature
is still navigable:

| File | Contains | Tested by |
| --- | --- | --- |
| `schemas.ts` | Zod schemas, and the raw value types forms send | `tests/unit/schemas.test.ts` |
| `rules.ts` | Pure functions: state machines, permission decisions, labels | `tests/unit/*-rules.test.ts` |
| `filters.ts` | URL search params ↔ typed filter state, and back | `tests/unit/filters.test.ts` |
| `queries.ts` | `import "server-only"` reads through the RLS client | integration tests / live probe |
| `actions.ts` | `"use server"` mutations | integration tests |

Splitting `rules.ts` out of `actions.ts` is deliberate: it makes the interesting
decisions (can this member join? is this transition legal? what does this button
say?) testable as plain functions, without a database or a request.

---

## 3. Request path

```
Browser
  |
  |  GET /tribes?category=backend
  v
src/proxy.ts  ── updateSession(): refresh Supabase cookies, read verified claims
  |              unsigned + product path  ->  307 /login?next=/tribes
  |              signed in + /            ->  307 /feed
  |              signed in + auth page    ->  307 /feed
  v
app/(platform)/tribes/page.tsx
  |  awaits searchParams, wraps the real screen in <Suspense>
  v
TribesScreen()
  |  requireViewer("/tribes")   -> redirect to /login if there is no session,
  |                                or return "setup-required" if there is no
  |                                .env.local (page renders a setup notice)
  |  parseTribesFilters(searchParams)
  |  getTribes(filters)          -> Supabase JS query, executed with the
  v                                member's JWT => RLS decides what comes back
  <TribeCard/> …
```

Mutations take the same route, ending in a Server Action instead of a query:

```
<TribeForm action={createTribeAction}>
  POST (Server Action)
    |
    requireViewerId()             who is this, verified
    schema.safeParse(formData)    is the input well-formed
    supabase.from("tribes").insert(...)   does RLS allow it
    |  error -> errorState(toUserMessage(error))   rendered inline
    v  ok    -> revalidatePath(); redirect(`/tribes/${slug}?notice=tribe-created`)
```

Two conventions make feedback consistent:

* **Server Actions return `ActionState`** when the form stays on the page; the
  form renders field errors from `fieldErrors` and the message from `message`.
* **Redirecting actions pass a machine code in the query string**
  (`?notice=…` / `?error=…`), and the destination page resolves it through
  `src/lib/notices.ts`. Redirecting actions cannot return a value, so this keeps
  the wording in one registry instead of scattered across pages. Any code that is
  a database error name resolves through the same registry
  (`src/lib/errors.ts`), so the same failure reads identically whether it arrived
  from an action result or a redirect.

### The Google sign-in path

OAuth is not a second authentication system: it is a second way to reach the same
session. Nothing in the flow runs in the browser with a key.

```
<GoogleAuthButton>            a real <form> around a server action, so it works
  |                           without JS and the button disables itself while
  |                           the action is in flight (no double flow)
  |  POST signInWithGoogleAction({ next? })
  v
signInWithGoogleAction
  |  origin = getRequestOrigin()          from the request, never from the client
  |  next   = isSafeInternalPath(...) ? ... : dropped
  |  supabase.auth.signInWithOAuth({ provider: "google", skipBrowserRedirect: true })
  |       -> the PKCE code verifier is written into a cookie here
  |          (@supabase/ssr's default: httpOnly false, sameSite lax — the
  |          browser client reads the same jar for Realtime)
  |  redirect(data.url)                    the browser leaves for Google
  v
Google  ->  https://<ref>.supabase.co/auth/v1/callback  ->  this app
  |
  v
GET /auth/callback?code=…
  |  error_code?      -> /login?error=<notice key>   (access_denied is information)
  |  exchangeCodeForSession(code)   through the same cookie-bound server client
  |  destinationFor(user.id, next)
  |       next when it is a same-origin path, else the member's own profile:
  |       onboarding_completed_at is null -> /onboarding, otherwise /feed
  v
redirect + copy every cookie the exchange wrote   (one session, one cookie)
```

Three properties are the reason it is built this way:

* **The verifier never leaves the server's control.** `skipBrowserRedirect` means
  the authorize URL is built server-side and the PKCE verifier is written by the
  server client, not by JavaScript on the page. It is an ordinary `@supabase/ssr`
  cookie (`httpOnly: false`, `sameSite: lax` — the library's defaults, which the
  browser Realtime client depends on), so the honest statement is not that script
  cannot read it, but that reading it buys nothing: the code it pairs with is
  single-use, short-lived, and exchanged only inside this route.
* **`?next=` is re-checked twice** — once before it is put into `redirectTo`, once
  in the callback — and both use the same `isSafeInternalPath`, so an
  attacker-supplied destination cannot turn the callback into an open redirect.
* **The destination is decided from the database, not from the button.** A new
  member is a profile row with `onboarding_completed_at = null`; a returning one
  is not. That is why the sign-up and sign-in buttons are the same action: the
  product does not need to know which one the visitor pressed.

---

## 4. Supabase access

There is **one** client constructor: `createSupabaseServerClient()` in
`src/lib/supabase/server.ts`.

* It is bound to the request's cookies and authenticates as the signed-in member.
* Every query it issues is subject to RLS with that member's JWT.
* It is `server-only`; there is no browser-side client that can read or write, and
  no service-role client anywhere. The single exception is the Realtime
  subscription described below, which can only *subscribe*.

`src/lib/supabase/env.ts` is the configuration boundary. It reads the two public
variables lazily and exposes `isSupabaseConfigured()`, which lets a page render
`<SetupNotice/>` instead of throwing when a developer has not created
`.env.local` yet. That is why `next build` works on a fresh clone.

The same client reaches Supabase Storage for the three buckets the product uses:
`avatars` (public-read, migration `0005`), `circle-album` (private, `0022`) and
`post-images` (private, `0028`). Uploads happen inside Server Actions, so the
file never touches a browser-side client and there is no signed-URL path to
configure — the policies that scope writes to the member's own folder are in
[SECURITY.md](./SECURITY.md).

### The one browser-side client (Realtime only)

`src/lib/supabase/browser.ts` exists, and it has exactly one permitted use:
`getSupabaseRealtimeClient()` hands the tribe chat a client to **subscribe** with.
A websocket belongs to the browser tab, so no server render can do it for them.

It is not a way around the server, and the file says so:

* it carries the member's own JWT (the same auth cookie the server client wrote)
  and never a service-role key, so Realtime evaluates the same RLS policies a
  query would — the chat page renders from the server and the subscription only
  *adds* rows the member is already allowed to read;
* it may not call `.from()`, `.rpc()`, `.storage` or `.auth.signIn*`. Every send,
  edit and delete is a Server Action; if a page needs data, it needs a query in
  `features/<name>/queries.ts`;
* it is client-safe by construction: `getSupabaseBrowserEnv()` in
  `lib/supabase/env.ts` reads the two public variables through literal
  `process.env.NEXT_PUBLIC_*` references, because Next only inlines those when
  the property access is statically visible;
* it can be absent at any moment (`null` when the project is unconfigured), and
  every caller must keep working without it. See §5 for how the chat degrades.

Everything else — the feed, the tribes, the bell's reads and writes, every
profile read — goes through one `createSupabaseServerClient()`, with RLS as the
authority. The bell's list and count are served from `v_notification_list` and
its Server Actions; the browser client is used only to *subscribe* to changes,
exactly as the chat does.

### Where authorization actually happens

`src/proxy.ts` and `requireViewer()` are guards for *user experience*. The
authority is the database: RLS policies plus `security definer` functions that
re-derive the caller from `auth.uid()`. See [SECURITY.md](./SECURITY.md).

---

## 5. Data model and types

`src/types/database.types.ts` mirrors the SQL schema by hand (no code generation
is required to build). `src/types/domain.ts` holds the view models the UI uses
and the shared `ActionState` union.

Reads that join several tables go through the `security_invoker` views in the
migration (`v_profile_discovery`, `v_tribe_listing`, `v_cowork_session_listing`,
`v_post_feed`, …). Because they are `security_invoker`, the caller's table
policies still apply, so a view is never a way around RLS — it is only a
convenient shape.

The feed leans on that shape heavily: `v_post_feed` carries the author, the real
like and comment counts, the viewer's own like/bookmark state and the two
relevance signals (`tag_matches`, `in_viewer_tribe`) in one row, so a page of
posts costs one round trip instead of one query per card. Counts and
"did *I* like this" come from narrowly scoped `security definer` helpers rather
than from a policy on `post_likes`, because a like list is not something the
product ever needs to show. Migration `0028` appends `image_ids` and
`image_paths` to the same row, so the pictures of a post travel with it and the
page signs them all in one call.

Two things are intentionally *not* modelled as foreign keys:

* `user_reports.subject_id` — polymorphic (profile / tribe / session / post), so
  a report outlives its subject.
* Nothing else. Ownership everywhere is a real FK with an explicit
  `on delete` behaviour (a deleted post takes its comments, likes and bookmarks
  with it; a deleted tribe only clears a post's attribution).

`profiles.avatar_path` is the one member-owned file reference. It stores a
**relative object key** (`<user-id>/<random>.<ext>`), never a URL, and a `check`
constraint pins the folder to the profile's own id — so a row cannot be pointed at
somebody else's object even by writing the column directly. Every view that carries
a member's identity carries their picture with it (`avatar_path`, or
`author_avatar_path` in the feed and comment views), so no page needs a second
query to draw a face. `src/lib/supabase/storage.ts` turns a key into the public URL
the components render, and `null` — no picture, or an unconfigured project — falls
back to the initials avatar.

### The tribe workspace (migration 0007)

A tribe grows into a workspace without a second entity: everything below hangs off
`tribes.id`, and the authorization boundary is the same membership row.

| Piece | Table / view | Notes |
| --- | --- | --- |
| Invitations | `tribe_memberships.status = 'invited'` + `invited_by` | An invitation **is** a membership row, not a second entity. Accepting flips it to `active`; declining deletes it. There is no `invited_at` column: `joined_at` records when the row was created, in both cases. |
| Chat | `tribe_messages` → `v_tribe_message_list` | Append-only. `client_id` plus a partial unique index on `(tribe_id, client_id)` makes a send idempotent, which is what lets the composer echo optimistically and deduplicate the Realtime row against it. |
| Projects | `tribe_projects` → `v_tribe_project_list` | An owner who must be an active member, a status, and an https-only link. |
| Tasks | `tribe_tasks` → `v_tribe_task_list` | Optionally on a project, optionally assigned, optionally due. Three statuses. |
| Discovery | `v_tribe_listing` (extended) | Appended `message_count` and `last_message_at`, so the directory can show real activity instead of an invented "active" badge. |

Two rules are cross-row and therefore live in `security definer` triggers rather
than in a policy, a Zod schema or a cascading foreign key:

* `tribe_projects_validate_owner` — the project's owner must be an active member
  of the project's own tribe (`PROJECT_OWNER_NOT_MEMBER`).
* `tribe_tasks_validate_references` — a task's project must belong to the same
  tribe (`TASK_PROJECT_MISMATCH`) and its assignee must be an active member of it
  (`TASK_ASSIGNEE_NOT_MEMBER`).

Both are also backed by column-level `update` grants: `tribe_id` and `created_by`
are not writable by anybody, so a crafted `PATCH` cannot move a project or a task
into a tribe the caller does not belong to, nor rewrite who did what. The
application checks the same things to give a good error message — the trigger is
what makes it true.

The chat's live updates are an **enhancement**. The page is rendered from the
database; the subscription adds rows on top. When it is unavailable the component
says "Live updates unavailable — messages still send" and keeps a manual refresh.
That is why `getSupabaseRealtimeClient()` returning `null` is not an error path.

Everything a member reads in the workspace goes through the RLS client with their
own JWT, so a removed member loses the data at the same moment they lose the
membership row — not on their next page load (see
[SECURITY.md](./SECURITY.md#3-row-level-security)).

### The circle workspace (migrations 0020 and 0022)

A circle is a small shared space for friends — its own chat, its own album and an
invite link — and it is deliberately not a tribe. There is no feed, no projects,
no roles and no second membership system: `circle_members` is the whole
authorization boundary. `0020` introduced the shelf (owner, name, colour, symbol,
members); `0022` makes the circle shared and adds the workspace.

| Piece | Table / view | Notes |
| --- | --- | --- |
| The circle | `circles` → `v_circle_list` | `0022` appends `description` and `is_owner` to the list view, so the card and the workspace header read one row. The eight colours and twelve symbol slugs are the `CIRCLE_*` constants mirrored by `check` constraints. |
| Who is in it | `circle_members` → `v_circle_member_list` | One row per member, owner included, capped at `CIRCLE_MEMBER_LIMIT = 24`. The owner is a member, not a separate concept; there is at most one and they cannot leave while they own it. |
| Chat | `circle_messages` → `v_circle_message_list` | Append-only. `client_id` plus a partial unique index on `(circle_id, client_id)` makes a send idempotent, so the composer can echo optimistically and the Realtime row reconciles against it. |
| Hearts | `circle_message_reactions` | Keyed on `(message_id, member_id)`, so a duplicated heart is impossible. The read model derives `reaction_count` and `reacted_by_me`; a Realtime row carries neither and starts at zero until the next server render. |
| Album | `circle_album_items` → `v_circle_album_item_list` | A row names the object (never a URL). The object lives in the **private** `circle-album` bucket under `<circle-id>/<member-id>/<random>.<ext>`; the page draws server-minted signed URLs. |
| Invite link | `circle_share_links` | One row per circle, one 32-hex token. Reading it is owner-only; redeeming it goes through `join_circle_by_token`, never through a table policy. Rotating replaces the token and retires the old link. |
| Streak | `public.circle_streak(circle)` | Counts the distinct UTC days on which the circle's chat has a real message, ending today or yesterday. It is `security invoker`, so a non-member sees zero, and the header draws no badge at zero rather than a fabricated one. |

Every cross-row write is one `security definer` function that re-derives the
caller from `auth.uid()` and takes no actor argument: `create_circle`,
`update_circle`, `remove_circle_member`, `leave_circle`, `delete_circle`,
`circle_share_token`, `rotate_circle_share_token`, `join_circle_by_token`. The
tables themselves have **no** INSERT, UPDATE or DELETE policy; the only direct
writes are the member's own chat message, heart and album row, each guarded by a
membership policy.

On the application side the split follows the capability, not the route:
`src/features/chat/` owns the transport and drawing of a circle conversation
(`CircleChat`, `CircleMessageList`, and `ChatThread layout="room"`), while
`src/features/circles/` owns the workspace header, the tabs, the album, the
settings/invite dialogs and the join screen. The tribe's chat and the direct
messages stay in the same chat feature but on their own tables; a circle message
can never surface in `/messages` or a tribe because every read is filtered by its
own id and policy.

The Connections page's **Your Circles** shelf (`CircleShelf` → `CircleCard`)
draws each circle as a coloured disc, and its motion is part of that surface:
the discs fade and scale in one after another on load (at most 480ms of stagger),
then keep drifting up and down on a slow loop — duration, phase, travel and sway
come from `circleFloat(index)`, never from `Math.random()`, so neighbours move
out of step and a re-render does not reshuffle the shelf. Under the pointer a
disc lifts with a shallow scale, a deeper shadow and a soft gloss, and the drift
pauses so the disc is steady to click. The entrance keyframe
runs on a frame around the card, because the card carries its own vertical offset
transform, and the drift runs on a second frame so the two animations never
overwrite each other's `transform`. `prefers-reduced-motion` switches all of it
off through the global block in `globals.css`, and the finished state is the
static shelf.

> **Migration state.** `0022_circles_workspace.sql` is authored in this checkout
> and passes `npm run db:validate`, but it has **not** been applied to the hosted
> Supabase project. Until it is, `/friends/circles` shows the migration notice
> instead of an empty shelf and an old circle URL has no workspace to render. No
> data is seeded or faked to cover the gap.

### Friendship: the one relationship that is a permission (migration 0011)

`0009` gave the product a one-way relationship. `0011` adds the mutual one, and
the two are deliberately separate at every layer — a table each, a helper each,
a control each on the profile — because accepting a friend must not follow
anybody and unfollowing must not end a friendship.

| Piece | Table / view | Notes |
| --- | --- | --- |
| The relationship | `public.friendships` | One row per pair in either direction, `pending` or `accepted`. A unique index over `least(requester_id, addressee_id)` / `greatest(...)` is what makes a duplicate impossible **in either direction**, so a request crossing with a request collapses onto one row instead of two contradictory ones. |
| The status | `public.friendship_status(viewer, member)` | One word, derived in one place, read from a view column on every surface. It answers only about `auth.uid()`: asking about two other members returns `none`. |
| The life cycle | `send_friend_request`, `respond_friend_request`, `cancel_friend_request`, `remove_friend` | Four `security definer` functions, all called from one Server Action that passes *who* and *what* and nothing about the caller. `public.friendships` has **no write policy and no write privilege**, so a forged `status = 'accepted'` is not reachable from the application at all. |
| The list | `v_friend_list` | The caller's own friendships with the other member's summary; caller-scoped twice over (RLS on the table, `auth.uid()` in every derived column). |

Two decisions are worth recording because they are visible in the interface:

* **Nothing is optimistic.** Asking somebody who had already asked you completes
  the friendship rather than leaving two requests open, and a refused action can
  leave the relationship exactly as it was — so the action reads the status back
  from `v_profile_detail` after every attempt and the control adopts it, on
  success *and* on failure. There is one answer about a pair, and the interface
  cannot hold an opinion the database would refuse.
* **A relationship control is not drawn where it could not work.** On a database
  without `0011` the profile response carries no friendship state (`null`, not
  `none`) and the page draws no friend button and no friend count — the same
  degradation `0009` uses for following. "Not friends" would be a claim, and an
  absent migration is not evidence for it.

The `friends` feature folder follows the house split (`schemas.ts`, `rules.ts`,
`queries.ts`, `actions.ts`, `components/`), and the app layer composes: the member
page renders `FriendControl` and `FollowControl` side by side, because the choice
of which relationships to show belongs to the page, not to either feature.

### Favourite lists: four shelves, one table (migration 0013)

A member writes four lists on their own profile — favourite books, channels,
films and shows. They are one table, not four:

| Piece | Column | Why |
| --- | --- | --- |
| Which shelf | `kind` (`book` / `channel` / `movie` / `show`) | One discriminator, mirrored by `FAVORITE_KINDS` in `src/lib/constants.ts`. A new shelf is one constant plus a migration, not a new table and a new feature folder. |
| Order | `position` (0–9, unique per `(profile_id, kind)`) | The member's order is theirs, and a unique index makes a duplicate position unpresentable rather than merely unlikely. |
| Shape | `title`, `credit`, `year`, `end_year` | A book's `credit` is its author, a channel's is its handle; a film has one `year`, a show has `year`–`end_year`. The allowed combination is pinned by `profile_favorites_shape_valid`, so a channel with an end year or a film with an author is not storable — the four kinds share columns, but not a shape. |
| Cap | `MAX_PROFILE_FAVORITES = 10` per kind | Enforced by the writer function; the editor offers "Add another" only below it. |

Writes go through one `security definer` function, `set_profile_favorites(kind,
items)`, which re-derives the caller from `auth.uid()` and replaces one shelf in a
single transaction (delete + insert). There are **no** `insert`, `update` or
`delete` policies and no write privilege on the table: a crafted `PATCH` can
neither write a list for somebody else nor reorder one position at a time.
Reads need no new policy — `profile_favorites` is gated by the existing
`public.profile_is_readable(profile_id)`, so a private profile and a blocked
viewer are covered the moment the profile is, and the feature never restates
visibility.

Two things are deliberately absent:

* **No artwork.** The design reference draws covers and channel pictures.
  A favourite here is a title the member typed, not a catalogue row with an
  identifier, so there is nothing to look up; drawing somebody else's cover under
  a member's name would be a claim the database cannot back. The shelf draws a
  typographic tile instead (initials on a tint derived from the title), and the
  caption carries everything the member actually wrote. Member-supplied artwork
  is recorded as deferred in §10.
* **No second "interests" list.** The Interests shelf reads
  `profiles.interests` — the general catalogue that onboarding, the account
  editor and discovery are built around, and that shared-interest counts are built
  from. A free-text list beside it could be neither filtered nor matched, and two
  sections called "interests" on one page would be two answers to one question.

### Interest-first discovery (migrations 0015, 0016 and 0031)

The catalogue and the matching signal were widened by
`0015_interest_communities.sql`; `0016_interest_catalog.sql` made the full
general catalogue authoritative; `0031_remove_tech_catalogue.sql` then removed
the technology vocabulary the product started with:

* `profiles_interests_valid` is now the 107-interest catalogue in
  `src/lib/constants.ts` (16 groups) **plus** every non-technology value the
  database accepted before it — the general values added by 0015. The technology
  values are first stripped from stored rows and then rejected, so no member is
  left holding a value the constraint would refuse. A value that is no longer
  selectable still renders through `LEGACY_INTEREST_LABELS` rather than being
  rewritten.
* `tribes_category_valid` is re-declared in 0031 with the selectable categories
  and the legacy technology ones, so a community can be about photography,
  knitting, hiking or chess — while every existing community keeps its category
  and the interface draws `LEGACY_TRIBE_CATEGORY_LABELS` for a legacy one.
* `public.shared_interest_count(viewer, other)` /
  `public.shared_interest_list(viewer, other)` are `security definer` helpers
  shaped like `shared_goal_count`. They intersect the two lists without either
  list leaving the database, and they work on raw text values, so the catalogue
  needed no change here. Their sibling `shared_skill_count` was dropped with the
  skill catalogue.
* `v_profile_discovery` appends `shared_interests` and `shared_interest_values`;
  `v_post_feed` appends `author_shared_interests`. Both are *appends* — a view
  replacement may not reorder columns (42P16), and appending keeps the grants.

0031 also drops the technology columns (`profiles.primary_role`,
`experience_level`, `github_url`, `portfolio_url`, the tag columns on
`tribes`/`cowork_sessions`/`posts`/`tribe_projects`) and the `skills` and
`profile_skills` tables with the functions and triggers that served them.

`tests/unit/interest-catalog.test.ts` pins the whole catalogue (every label and
emoji) and reads `0031_remove_tech_catalogue.sql` to prove the constraint accepts
every selectable value, every legacy value, and nothing without a label.

Discovery orders by `shared_interests` first, then shared goals and recency, and
the card turns `shared_interest_values` into the sentence "You both enjoy
Photography" (`src/features/discovery/rules.ts`). The Discover page itself
exposes a single free-text search; it does not draw a filter panel, and it
ignores old filter query keys instead of narrowing the list invisibly. Nothing
is a hidden score: every ordering can be read off the row that produced it.

### The personality & interests assessment (migration 0034)

The assessment is a private, resumable questionnaire that produces a readable
summary and a transparent ordering of communities. It is deliberately **not** a
psychometric instrument: there is no validated scale, no diagnosis, no assigned
type and no public personality badge.

* `assessment_attempts` stores one run of the questionnaire (`in_progress`,
  `completed`, `superseded`) with the question-set `version`. Partial unique
  indexes allow exactly one open attempt and one current completed attempt per
  member; older completed results are kept as superseded history.
* `assessment_responses` stores one row per answered question: the selected
  option slugs and, for the optional note only, up to 280 characters of text.
* Members may only `SELECT` their own attempts and the responses belonging to
  them. There are no write policies and no write grants: the five
  `security definer` functions (`start_assessment_attempt`,
  `retake_assessment`, `edit_assessment_answers`, `save_assessment_progress`,
  `complete_assessment_attempt`) are the only write path and re-derive the
  caller from `auth.uid()`.
* Completion stores the submitted payload, checks the seven required answers in
  the same transaction, supersedes the previous result and marks the attempt
  complete. A second completion raises `ASSESSMENT_ALREADY_COMPLETED`.

The application split follows the normal feature shape:

| Piece | Where | What it does |
| --- | --- | --- |
| Question set | `features/assessment/questions.ts` | 12 original questions across 9 steps; 7 required, 5 optional. The seven required ids are mirrored by the migration and checked by a test. |
| Pure rules | `features/assessment/rules.ts` | Completion, stored-row normalisation, display summary, the informal community-style reflection, the matcher profile and the recommended next actions. |
| Validation | `features/assessment/schemas.ts` | Zod input validation; option values are checked against the catalogue and completion re-checks the seven minimums. |
| Reads | `features/assessment/queries.ts` | RLS-scoped attempt/response reads. No user id parameter exists. |
| Mutations | `features/assessment/actions.ts` | Server Actions; the browser sends an attempt id and answers, never an identity. |
| UI | `features/assessment/components/` + `app/(platform)/assessment/` | Own-profile **Personality** tab and its "Personality & Interests" section (the only entry point), introduction/status (`/assessment`), respondent wizard (`/assessment/questions`), post-review confirmation (`/assessment/complete`), private result (`/assessment/results`). |

`src/lib/community-match.ts` owns the recommendation. Interest category is
weighted 0.55, activity category 0.25 and group-size fit 0.20. A signal the
member skipped is excluded and the remaining weights are renormalised, so
skipping an optional question never lowers a score. A community needs at least
one category signal to be recommended at all; matching only on group size would
be a coincidence. Ties break deterministically by score, real member count, name
and id, and every card shows the real category/member-count facts behind its
position. `/tribes?sort=recommended` ranks the same visible rows with the same
function; without a completed assessment it falls back to normal order and says
so.

The assessment does not write `profiles.interests` and nothing from it is
published. `saveInterestsAction` remains the only writer of profile interests.
`assessment` is a reserved username in both `src/lib/constants.ts` and the SQL
helper. The integration tests exercise the pure application contract; they do
not prove Postgres or RLS behaviour.

### IRL meetups on the sessions read model (migration 0023)

IRL is not a second events system. It is the existing `cowork_sessions` model
filtered by `format=in_person` on `/events`, read by the `/irl` hub, and
`0023_irl_meetup_categories.sql` adds only the two discovery facts the meetup
flows need:

* `activity_category` — a non-null `text` with a default of `coworking`, mirrored
  by `SESSION_CATEGORIES` in `src/lib/constants.ts` and the
  `cowork_sessions_activity_category_valid` check. An unknown value is rejected,
  never coerced.
* `city` — a nullable general area, coarser than `location_text`. A trigger
  requires it for a new in-person meetup and forbids it on an online one. The
  trigger deliberately only runs on insert or on an update of `format`/`city`,
  so editing a title does not force a city guess. Nothing is backfilled, and old
  in-person rows remain visible under "Any area" until their host edits one.
* `v_cowork_session_listing` appends `activity_category`, `city` and
  `host_avatar_path` in that order. Appending is the only safe shape for
  `create or replace view`; the migration restates the authenticated grant and
  keeps the view `security_invoker`, so the table policies remain the
  authorization boundary.
* Every participation rule is untouched. Joining and leaving still go through
  `join_cowork_session()` / `leave_cowork_session()`; capacity, schedule, block
  and duplicate-join handling stay in those functions.

The application side follows the established feature split:

| Piece | Where | What it does |
| --- | --- | --- |
| Filter state | `features/sessions/filters.ts` | Parses `format`, `category`, `city`, `within`, `open`, `q` and `when`; `format=in_person` is an ordinary filter, not a separate page; `sessionWindowBounds()` turns `week`/`month` into absolute instants. |
| Read | `features/sessions/queries.ts` | One query against `v_cowork_session_listing`; category/area filters, rolling window, `available_places > 0`, deterministic `(starts_at, id)` order, and `getSessionCities()` for the area select. |
| Controls | `features/sessions/components/session-filter-bar.tsx` | View tabs and category chips are links; the rest is a plain GET form. Every link keeps the active filters, including `format=in_person`. |
| Cards and detail | `session-card.tsx`, `session-seats.tsx`, `events/[id]/page.tsx` | Category, local date block, host avatar, real seat ratio, city + public venue, safety note, join/leave and report. |
| View state | `features/sessions/filters.ts` | `view=cards|calendar|schedule` and `month=YYYY-MM` are presentation, not filters: they travel in the URL, every filter link and both forms carry them, and they never change the query. Cards stays the default. |
| Calendar and schedule reads | `features/sessions/queries.ts` | `getSessionsInRange()` applies the same search, format, activity, area, relationship and open-seat filters without a page. `getCalendarSessions()` reads a month padded by two days so the browser can group by the reader's day; `getScheduleSessions()` reads a year forward (a year back for Past). |
| Calendar geometry | `features/sessions/calendar.ts` | Pure date-only grid: Sunday first, four to six rows as the month requires, leap years and year transitions from `Date.UTC`, no hardcoded month arrays. The browser regroups instants by the reader's local day after a UTC server snapshot. |
| Calendar, schedule, toolbar | `calendar-view.tsx`, `schedule-view.tsx`, `session-toolbar.tsx` | Month heading and real count, previous/next links, day selection with keyboard arrows, a daily list with join controls, a chronological agenda, and a search form that carries the current filters and view. |
| Export | `features/sessions/ics.ts`, `app/(platform)/events/calendar.ics/route.ts` | A valid RFC 5545 VCALENDAR for the exact UTC month, built from the RLS-visible rows, with escaped text, stable `<id>@tribly` UIDs, UTC times and folded lines. The page disables the control when the displayed month has no events. |
| Aliases | `app/(platform)/events/**`, `app/(platform)/sessions/**` | `/events` owns the directory, `/events/[id]` the detail page and `/events/new` the form. `/events/create`, `/events/[id]/edit` and `/events/my-events` forward to them; `/sessions` and every path under it forward to `/events` with the filters, view and month intact. The edit alias lands on the host-only inline panel and My Events on the existing Joined lens. |

An in-person meetup is browsed on the same `/events` list as every other
scheduled session; `format=in_person` is a filter there, not a separate screen.
The `/irl` hub is the meetup *surface*: the city, the line, the activity grid and
the city's scheduled meetups.

> **Migration state.** `0023_irl_meetup_categories.sql` is authored in this
> checkout and passes `npm run db:validate`, but it has **not** been applied to
> the hosted Supabase project (nor has `0022`). Until it is, the sessions list,
> detail and create screens need the new columns and will report a read failure
> rather than showing invented categories or cities. The IRL activity screen's
> meetup reads (`getCityMeetupCounts`, `getCityMeetups`) degrade the same way:
> the grid says the meetup counts are unavailable and the activity screen shows
> the read error, never "no meetups". Apply migrations in order.

### The IRL line (migration 0024)

The line is a separate capability from scheduled meetups, because its question is
different: "who else is free near me, at the same kind of time?" It lives in
`src/features/irl/` and under `app/(platform)/irl/`:

| Route | Screen |
| --- | --- |
| `/irl` | "Find your people": the city filter (`?city=`), the member's own line strip when one exists, the ten-card activity grid with the real waiting counts, the city's live lines, the conditional city Meetups section and the Connection Game card. The first-visit location prompt is mounted only when no city signal exists; with no city at all it shows an inline chooser and reads nothing. |
| `/irl/meetups` | Redirect alias for `/irl`, carrying its query string. |
| `/irl/meetups/city` | "Which city?": the one place a city is chosen, manually or with a single explicit "Use my current location" request. The choice comes back to the hub as `?city=` and is remembered in a cookie. |
| `/irl/meetups/[activity]` | The activity screen (`?city=`): the real waiting count, the viewer's line, the real upcoming meetups for that activity and area with a join control, the safety note and the game. |
| `/irl/meetups/[activity]/when` | Weekday / weekend, at least one. |
| `/irl/meetups/[activity]/time` | Morning / afternoon / evening, optional. |
| `/irl/meetups/[activity]/where` | The city map, area chips and "Get in line". |
| `/irl/meetups/line` | "You're in line": the plan, the real matches, leave and invite. |
| `/irl/my-activity` | The viewer's own IRL: the place in line (an interest), joined upcoming meetups (a confirmed seat) and hosted meetups (organizer). Reads only the caller's rows. |
| `/irl/connection-game` | The Connection Game: original prompts, two modes, no storage. |
| `/irl/meetups/create` | Redirects into the one events system (`/events/new`). No second meetup directory. |
| `/irl`, `/irl/line`, `/irl/activities/[activity]`, `/irl/[city]`, `/irl/[city]/[activity]`, `/irl/[city]/[activity]/when`, `/irl/[city]/[activity]/time`, `/irl/[city]/[activity]/where`, `/irl/game` | Redirect aliases for links written before the hub and the line flow took their current shape. Each one carries the query string it was given. |

The hub lives at **`/irl`**; the line flow lives under **`/irl/meetups`**, so one
folder holds one journey: the city step, the activity, the three preference
steps and the waiting screen. `/irl/meetups` is only an alias for the hub, and it
forwards to `/irl`.

The city is a **filter, not a path segment**: `/irl?city=alexandria` is the hub
with another city, so the heading, the cards and the links stay in place while
the filter changes. `resolveIrlCity()` never fails — requested city, then the
saved city cookie, then the viewer's live line, then the area on their profile,
then the first supported city. The hub only calls it when one of those signals
really exists; with no signal it omits the city line and every count instead of
assuming the first supported city. A stale bookmark therefore opens the grid
instead of a 404. The activity id is the only identity in the activity path; an
id that is not one of the
product's activities is treated as an event id and forwarded to `/events/[id]`,
which is where the meetup detail page has always lived. The meetup creation
route is an alias rather than a page because `/events` already is the directory,
the detail and the creation form; duplicating them under `/irl` would mean two
answers to "what is scheduled?".

The answers travel in the query string (`features/irl/filters.ts`), so every step
is shareable and Back works without a client store. `features/irl/schemas.ts`
validates the join, including that every chosen area belongs to the chosen city;
`0024` enforces the same rules again.

**Choosing a city.** A city is a preference, not member data, so it is remembered
in the HTTP-only `tribly_irl_city` cookie for a year and never written to a table.
`features/irl/location.ts` holds the two supported city centres and an 80 km
haversine radius; `nearestIrlCity()` turns one position into the closest
supported city, or reports `outside` when it is not close to either. There is no
third-party geocoder and no key: the position is used once, in memory, inside
`rememberIrlCityAction`, and only the city slug reaches the cookie. Nothing logs
the coordinates.

The first-visit prompt is a native `<dialog>` and is a question, never an
automatic request: the browser's position is asked for only after a tap on **Use
my current location**. The dialog also offers **Choose a city manually** and
**Not now**; dismissing it writes `tribly_irl_location_prompt=dismissed`, so it
is not asked again. The city screen keeps the location control even after a
dismissal, with the manual list directly beneath it. Denied permission,
unavailable position, timeout, a browser without the API and a position outside
every supported city each map to `PRODUCT_ERRORS` wording shown inside the
control; none of them disables the manual choice. `next.config.ts` allows
geolocation for this origin only (`geolocation=(self)`).

**The grid has ten cards, the vocabulary has fifteen.** `IRL_ACTIVITIES` is the
reference's ten plans in its order: run, padel, coffee, board games, cowork,
movie night, reading, dance, music and trivia. Their values are real
`SESSION_CATEGORIES` slugs, so a card and a scheduled meetup share one
vocabulary. The other five categories (study, creative, community, food,
wellness) are still valid meetup and line categories and still open on their own
activity screen with their canonical label; they are simply not cards on this
screen. A unit test asserts every card value is a stored category and keeps the
SQL check lists in step.

Four cards use one of the four real illustrations in `public/img/`; the rest draw
their emoji. Both are decorative, with the card's label as the accessible name.
A waiting count is drawn under a card only when it is positive; zero is silence,
and a failed read is handled once above the grid instead of being repeated ten
times or drawn as a zero.

**Data model.** `irl_queue_entries` holds at most one row per member (`user_id`
primary key): city, activity category, days, times, areas, `updated_at` and
`expires_at`. A member may read, insert, update and delete only their own row;
there is no policy that exposes another member's plan. The row is live for
`IRL_LINE_TTL_HOURS` (12); expired rows stop counting and are treated as absent.

**Reads.** Three `security definer` functions, all with `search_path = ''`:

* `irl_activity_waiting_counts(p_city)` — waiting counts per activity, excluding
  the caller.
* `irl_day_waiting_counts(p_city, p_activity)` — the same per day.
* `irl_line_matches()` — re-derives the caller from `auth.uid()`, requires a live
  row, and returns members in the same city and activity with at least one shared
  area and one shared day, and overlapping times unless either side left time
  open. It excludes private profiles, blocked pairs and the caller, and returns at
  most `IRL_MATCH_LIMIT` rows with only the display facts the waiting screen draws
  (username, display name, avatar path, shared areas/days/times, waiting since).

The counts and matches are never inferred in the interface. A failed read is
reported as unavailable; a real zero says nobody is waiting yet. The waiting page
refreshes itself every `IRL_LINE_REFRESH_SECONDS` (20) while the tab is visible,
which is stated on the page; it does not claim live presence.

**Meetups on an activity screen.** The activity screen answers the other half of
the question — "is there already a plan?" — with the existing meetup model. Two
reads in `features/sessions/queries.ts` do the work: `getCityMeetupCounts(city)`
asks `v_cowork_session_listing` for the category column of upcoming in-person
rows in that area and counts them in memory, and `getCityMeetups(city, category)`
returns the next few rows for one activity plus the real total. Both match the
area with `ilike` on a sanitised term, because the IRL city is a product label
("Alexandria") while `cowork_sessions.city` is what the host typed. Joining from
that list is the same `SessionJoinButton` and the same `join_cowork_session()`
RPC as `/events`; there is no IRL-specific participation path. A failed read is
drawn as an error, never as "no meetups".

**A real zero draws no section.** On the activity screen the "Upcoming meetups"
heading, count, card list and "See all" are rendered only when at least one
eligible meetup exists; a confirmed empty read removes the whole section and the
next block moves up, rather than leaving an empty card or reserved space. Hosting
stays available as a standalone action, because it is a real next step rather
than an empty-state placeholder. The hub's "Browse N meetups" line follows the
same rule: it is drawn only for a positive count, and a failed count read is
reported in its place. A failed read is never collapsed into a zero.

**The Connection Game** (`features/irl/game.ts`) is a pure catalogue of original
prompts, two modes (`together` and `solo`) and the deck rules — next, previous,
shuffle, and "do not shuffle onto the card already showing". The client component
draws one card, announces it through a live region, and stores nothing: there is
no table, no session and no analytics, so closing the page forgets the game. That
is deliberate for a conversation starter, and it is why `/irl/connection-game`
needs no migration.

> **Migration state.** `0024_irl_line.sql` is authored and passes
> `npm run db:validate`, but has **not** been applied. `getMyLine()` recognises the
> missing table, the where screen disables joining with a plain explanation, and
> the grid and activity screen say the line is not available instead of promising
> a queue. No count or match is drawn before the migration lands. `0030` widens
> the two activity check constraints to the fifteen categories; until it is
> applied, a line for one of the six new plans (padel, movie night, reading,
> dance, music, trivia) is rejected by Postgres even though the card is real, so
> apply 0023, 0024 and 0030 together in order.

### The feed's Meetups section (migrations 0029 and 0030)

The feed's **Meetups** section is a view of the same scheduled meetups, not a
third model. It reads real `cowork_sessions` rows that are `in_person`,
`scheduled` and still ahead, through `v_cowork_session_listing`, and shows the
next six with a real total and an **Open IRL** link to `/irl`. The rail is a
preview of who is free near you, so the link goes to the hub that holds the line,
the city and the full meetup list — not to a directory that promised every
scheduled meetup. Nothing is seeded, mocked or hardcoded; a meetup created
through `/irl/meetups/create` → `/events/new` appears on the next read because it
is the same row the hub reads.

**Two levels of commitment.** `Going` is the existing seat in
`session_participants`, written by `join_cowork_session()`. `Interested` is a new,
lighter row in `session_interests` (0029): it takes no seat, is never exposed to
the host as a participant, and can be withdrawn. `set_session_interest()` is the
only writer. It re-derives the caller from `auth.uid()`, locks the meetup, and
raises the same stable names as joining (`SESSION_CANCELLED`,
`SESSION_ALREADY_STARTED`, `HOST_CANNOT_JOIN_OWN_SESSION`,
`BLOCKED_RELATIONSHIP`) plus `ALREADY_GOING`. The two states are mutually
exclusive in both directions: the function refuses interest for somebody who
already holds a seat, and `join_cowork_session()` (re-created in 0029) deletes the
caller's interest in the same transaction that grants the seat. Both writes are
idempotent (`on conflict do nothing` / a plain delete), and capacity is still
enforced only inside the locked join function.

`session_interests` has RLS enabled with one policy: a member may select their own
rows. There is deliberately no insert/update/delete policy, and those table
privileges are revoked from `authenticated`, so the definer functions are the only
writers. Other members never see a row. The count is exposed as the aggregate
`session_interest_count(session)`; the listing view appends
`s.cover_key`, `interested_count` and `is_interested`, in that order, because
`create or replace view` may only append. A missing 0029 therefore degrades to
`interestedCount: null` in `mapSession()`, and the interface hides the interest
control rather than drawing a zero it cannot prove. Creating or editing a meetup
does need 0029, because the insert names `cover_key`; the action reports that
migration by name instead of a generic failure.

**Covers.** The product ships four illustrations under `public/img/`. The host
picks one stable key in the in-person form (`coffee`, `run`, `padel`,
`board-games`); `cowork_sessions_cover_key_valid` rejects anything else, and
`MEETUP_COVERS` in `src/lib/constants.ts` is the mirror. With no choice,
`resolveMeetupCover()` suggests the closest illustration for the activity
(coffee/food, run/outdoors/wellness, padel, board games). The picture is drawn at
44px inside the card's 56px activity tile (`bg-meetup-tile`), and a joined meetup
tints that same tile green. Activities with no honest match draw the activity
glyph instead of a picture, which is a finished no-image state rather than a
broken asset.

**Time.** `starts_at` remains a UTC instant; the product stores no per-event time
zone, so the card shows the **reader's** local start time, the reader's short zone
name and the local day, split onto the reference card's two lines (`6:00 PM` with
a small `GMT+2`, then `Saturday, May 3`). The server snapshot is UTC and the
browser swaps in its zone through `useSyncExternalStore`, the same pattern as
`LocalDateTime`. `meetupCountdownLabel()` is pure and follows the reference:
minutes/hours left inside the last day, `Today` / `Tomorrow` for the next
calendar day, and no line at all further out; it returns `null` once the start has
passed or the timestamp is unparseable, so there is never a negative countdown.
The client component starts from the server's label and refreshes it every 30
seconds. `MeetupDateTime` says "Date to be confirmed" for an invalid value rather
than inventing one.

**Card geometry.** One `MeetupCard` is the only meetup surface: the feed rail,
the IRL city list, `/events`, the dashboard previews, the tribe event and
experience lists and the activity screens all render it (`SessionCard` and
`MeetupList` are thin wrappers so no second card implementation exists).
`rounded-2xl`, white surface, a 1px hairline (`border-slate-100`) or a 2px
`brand-500` outline when the viewer has joined, a 10px header padding with the
56px tile (the host's 44px illustration or the activity glyph), a truncated
14px bold title, a community badge when the row belongs to a tribe, the
reference's countdown/time/zone/day ordering, the public place (or `Online` with
a video mark for an online session), an optional host line, and an inset footer
(`mx-2.5`) holding `N of M going` / `N interested` / `Be the first`, the 28px
share ghost and one 11px RSVP pill (32px on phones). The feed rail's items are
`w-[78vw] max-w-[300px] sm:w-[272px]` with a 12px gap; `/events` and the tribe
lists use the same card in a `sm:grid-cols-2` grid, and the cards stretch to one
height so the footer sits on the baseline. IRL queue cards (a place in line, not
a scheduled meetup) deliberately keep their own surface: they print no start
instant, seat count or venue because the data has none.

**Section mechanics.** `getUpcomingMeetups(6)` returns `{items, total, failed}`
with `count: "exact"`; the header badge is the total, not the number of cards.
`Hide` is a `localStorage` view preference exposed through
`useSyncExternalStore` (one key, no request, no data change), with a visible
**Show meetups** restore control. A failed read is an error with the See all link
still available; an empty successful read is a distinct empty state that offers
hosting the first meetup. Cancelled, online and past rows never enter the section;
sessions have no privacy flag, so there is no private row to leak. `/events` renders the same card for every format, with the status expressed by
the RSVP control (`Hosting`, `Full`, `Cancelled`, `Ended`) exactly as on the
feed; an online row swaps the pin for a video mark and the place for `Online`.
Every participation action revalidates `/feed` as well as `/events`, the detail
page and `/irl`, so a join or an interest cannot leave the feed's copy stale.

> **Migration state.** `0029_meetup_interest.sql` and
> `0030_irl_activity_categories.sql` are authored and pass `npm run db:validate`,
> but have **not** been applied to the hosted project. Until 0029 is applied,
> reads omit interest counts and controls; creation/editing reports the missing
> migration. 0030 widens the `cowork_sessions` and `irl_queue_entries` activity
> checks to the fifteen `SESSION_CATEGORIES`; until it is applied, the six new
> categories (padel, movie night, reading, dance, music, trivia) are rejected by
> Postgres even though the form offers them.

### Live lines on the Meetups surfaces (migration 0049)

A line is availability, a meetup is a scheduled event. The hub used to show a
member's line through the activity grid and a separate "Waiting in {city}" list,
which repeated every count the grid already printed. It now states the member's
own place in line once, above the grid (`YourLineSection`), and lets the live
lines section name the other people; the Meetups sections used to read only
`cowork_sessions`, so a member who got in line saw "nothing under Meetups" until
somebody else hosted. 0049 closes that gap by letting the Meetups surfaces read
the line **as itself**.

* `getCityLiveLines(city, activity, limit)` (in `src/features/irl/queries.ts`)
  calls `irl_city_lines()`, a `security definer` read defined in
  `0049_irl_meetups.sql`. It returns the same identity/availability fields as
  `irl_feed_lines()` plus a real `total_count`.
* `LiveLinesSection` draws those rows above the meetup cards on `/irl`
  (`?city=` and the activity screens). It deliberately has no seat counter,
  start time, venue or Going button, because a line has none of those; the CTA is
  **Join the plan** (the activity screen, where the member gets into line
  themselves) and **Host it** (the real meetup form). An empty read renders
  nothing; a failed read says it could not check; a deployment missing 0049
  renders nothing (`unsupported`) rather than promising a read it cannot answer.
* The hub translates the stored meetup **label** (`filters.city`) to the IRL
  catalogue **value** with `matchIrlCity()`. A city that is not in the catalogue
  (legacy free text) skips the section entirely instead of falling back to every
  city's lines.
* No row is written when a line is created beyond the existing
  `irl_queue_entries` upsert. A cancelled or expired line leaves the section
  because the read filters on `status = 'waiting'` and `expires_at > now()`.

**Refreshing.** `MeetupsLiveRefresh` (a tiny client component) calls
`router.refresh()` every `MEETUPS_REFRESH_SECONDS` (60) while the tab is visible,
plus a throttled refresh on focus/visibility change. Polling, not Realtime, is
deliberate: `irl_queue_entries` is readable only by its owner, so a
Postgres-changes subscription could not deliver another member's line — the exact
change these screens have to show. The project already polls for the same reason
(`IRL_LINE_REFRESH_SECONDS`, `CONNECTION_GAME_REFRESH_SECONDS`). The refresh is a
server render of the same tree, so React reconciles by key (a card cannot be
duplicated); the effect clears its interval and listeners on unmount, and nothing
runs while the tab is hidden.

> **Migration state.** `0049_irl_meetups.sql` is authored and passes
> `npm run db:validate`, but has **not** been applied to the hosted project.
> Until it is, the live-line sections do not appear (the RPC is reported as
> unsupported), the community-visibility guard on joining is absent, and the
> hosting rate trigger is absent. See `docs/SECURITY.md` §3.

### The IRL discovery rail (`IrlDiscovery`, migration 0051)

The signed-in feed mounts the rail as its own **IRL right now** section, between
the sticky feed filters and the scheduled Meetups:

```
PostComposer → FeedFilters → HomeIrlLines (live IRL queues) → MeetupSection → Feed
```

`HomeIrlLines` resolves the city and reads the aggregate, then renders
`IrlDiscovery`; the feed itself stays thin. The block has no visible heading,
subtitle or extra call to action — the cards are the section, and each card
already carries its own action — while an invisible `aria-label` names it for
assistive technology. The rail stays between the filters and the scheduled
meetups, so live queues and scheduled meetups read as two separate ideas rather
than one mixed list. `MeetupSection`'s optional `lead` slot remains for a surface
that wants the rail above the meetup cards, but the feed does not use it. The
person-level surface (`LiveLinesSection`, `irl_feed_lines`) stays on `/irl` and
`/events`, where there is room for it.

The surface is a **horizontal rail of live queues**, one card per plan, drawn
from the same aggregate the `/irl` hub counts. Cards are ordered by the
database's real waiting count — the plan with the most people is the first thing
the member sees — while the viewer's own line is pinned above that ordering so
the card they leave is never buried under busier plans. Ties keep the grid's
order, so the rail does not shuffle between equal counts.
`LineCarousel` owns the horizontal scroll (snap, native swipe and keyboard
scrolling) and draws a **Next**/**Previous** button only while there is
somewhere to go, so the control is never dead. A card is a share of the rail's
width on a phone (`w-[80vw]`, capped at `19rem`) rather than a fixed pixel width,
so the next card always peeks in and a 320px screen is not left with a sliver;
the rail's own `overscroll-x-contain` keeps a swipe at either end from chaining
to the page and painting blank body beside the layout, and `app-shell.tsx`
clips the page column on the horizontal axis as the last line of defence. When
nothing is waiting at all the rail falls back to the spotlighted plan
(`IRL_FEATURED_ACTIVITY`, `padel`) with a real zero, which keeps a way to start
the first queue instead of hiding the section.

Each card is drawn on the meetup card's compact anatomy: the plan's own line
icon in a soft brand tile beside the plan's name, a status badge (`New` on the
spotlighted padel card, `In line` on the viewer's own), the real waiting
headline, the viewer's own saved days/times/areas when the card is theirs, and
the place line. The whole head of the card links into the activity screen
(`/irl/meetups/[activity]`) — the same destination as **Going** — while the
inset footer keeps the meetup vocabulary's two pill actions, **Interested** and
**Going** (`IrlInterestActions compact`). The icon is decorative; the heading
is the card's accessible name. The `New` badge on the padel card is one product constant (`IRL_FEATURED_BADGE`), an editorial spotlight
rather than a claim that the category shipped recently — padel has been a real
`SESSION_CATEGORIES` value since 0030, so nothing derives the badge from a date
or an invented `created_at`. There is no second "People waiting" block and no person-level rail
on the home page: one card per plan, one reading of the queue.

**Joining from the box.** Interested is the place in line itself and must be one
tap — the row already shows the city, so sending the member to a city/day/area
picker would be a form for a question the tap just answered. It calls
`joinIrlLineQuickAction`, which writes the same `irl_queue_entries` row as the
full form, through the same RLS policy, and revalidates instead of redirecting so
the card flips to "You're in the queue" in place. Once joined, the card shows that
state rather than a second action: pressing Interested again can never cancel the
place it just took. Leaving stays a deliberate step on the plan screen
(`/irl/meetups/[activity]`), and Going links straight there.

What the one tap writes is `quickJoinAvailability(city, saved)`: the member's
existing days/times/areas when they still fit the chosen city, otherwise every
day, every area in that city and no time preference (times are optional by
design). Areas from another city are dropped rather than written, because the
database would reject them and the member never chose them here. The row names
the city it joined, and the plan screen prints the stored values, so the default
is inspectable rather than invented behind the member's back.

**What the number means.** `waiting_count` counts exactly the people the viewer
can discover in that city and activity: `status = 'waiting'`,
`expires_at > now()`, not the caller, a `public`/`unlisted` profile, and no block
in either direction. It is the same eligibility as `irl_city_lines()` (0049), so
"N people waiting" opens a list of those N people. 0051 also re-creates the older
0024 `irl_activity_waiting_counts()` and `irl_day_waiting_counts()` with the same
filters, so the hub, the activity screen and the home page cannot disagree.

**City.** `resolveOptionalIrlCity()` resolves `?city=` → remembered cookie → the
member's live line → the profile's city. Unlike `resolveIrlCity()`, which must
return a city to draw the hub, it may return `null`. The box then says "Choose a
city to see who is waiting" and prints no number, rather than presenting the
first supported city as "yours". Changing the city is the existing `/irl` city
step, which stores the choice; the box labels the city it is counting and never
asks for geolocation.

**Refreshing.** The page reuses `MeetupsLiveRefresh`, already rendered once on
`/feed` just below the Meetups section: every `MEETUPS_REFRESH_SECONDS` while the tab is visible, plus
a throttled refresh on focus. Joining, leaving, selecting a city and remembering
a city revalidate `/feed` in `src/features/irl/actions.ts`, so a member who
returns to Home sees the state they just created. There is no second poller and
no Realtime subscription — see the note on 0049 below for why.

**Failure.** A failed aggregate read is one honest sentence ("Queue sizes are
unavailable right now"), never a zero. A deployment without 0051 reports the read
as `unsupported` and the box draws no numbers. Expired rows leave the counts on
their own, because the predicate is evaluated at read time.

> **Migration state.** `0051_irl_discovery_counts.sql` passes
> `npm run db:validate`, and the hosted project this checkout talks to **already
> has the functions**: `irl_discoverable_waiting_counts()` answers `42501` to an
> anonymous caller (exists, not granted) and returns the reviewed body under
> `pg_proc`. The schema was applied out of band, so
> `supabase_migrations.schema_migrations` still ends at `0019`; a fresh
> deployment must apply the file, and the history needs a repair before
> `supabase db push` can be trusted.

### The landing page's member count (migration 0050)

The marketing hero prints the real size of the platform in its eyebrow slot,
above the headline: **"3,862 people on Tribly"**. It is social proof, and the
number is the definition — `public.profiles` rows with
`onboarding_completed_at` set, not raw sign-ups. `saveProfileAction` writes
that column only after the onboarding checklist is complete
(`shouldFinishOnboarding`), so a half-finished account is not counted as a person
on the platform. There is no seeded figure and the reference site's number is not
reused.

Data path:

```
MemberCountBar (server component)
  -> getPlatformMemberCount()            src/features/marketing/queries.ts
  -> platform_member_count()             supabase/migrations/0050_platform_member_count.sql
```

`platform_member_count()` is a `security definer`, `stable` function that returns
one `bigint` and no member rows, callable by `anon` and `authenticated`. That is
what makes the public hero possible without giving anonymous visitors a `select`
privilege on `profiles` and without adding an RLS policy. The cookie-bound
client is used as everywhere else; no service-role key exists.

**Freshness.** The count is re-read on each request and is deliberately **not**
cross-request cached: the product has no cookie-free Supabase client, so a
`use cache` scope cannot contain the read, and a process-local counter would be a
stale figure pretending to be live. The number is therefore at most one request
old and the copy never calls it "live" or "now". If a shared cache is added later
it must come with a visible "as of" label. The landing page wraps the component
in `<Suspense>` with a same-height fallback, so the static shell still ships
immediately and the pill does not shift the hero when it arrives.

**Empty and failure states.** A failed read, an unapplied 0050 and a count below
one all render nothing: the line is a statement about an existing community, so
"0 people on Tribly" is not shown. Zero is never used as a stand-in for "we could
not check", and a failure keeps the rest of the page intact.

> **Migration state.** `0050_platform_member_count.sql` is authored and passes
> `npm run db:validate`. It is present on the hosted project this checkout talks
> to — the anonymous RPC returned a real count at runtime — but a fresh
> deployment must apply it. Without it, the page simply omits the line.

### Identity fields and the two editors (migration 0014)

There are two profile editors, and they are two screens because they own two
disjoint sets of columns:

| Screen | Owns | Does not touch |
| --- | --- | --- |
| `/settings/profile` (`ProfileForm` → `saveProfileAction`) | display name, username, bio, collaboration goals, country, city, visibility | occupation, birth date, gender, interests |
| `/account/edit` (`AccountEditForm` → `saveAccountProfileAction`) | display name, username, bio, occupation, birth date, gender, country, city | goals, visibility, interests |

`/settings/profile` now redirects to `/account/edit`; the form it used to draw
survives as onboarding's step 2, where `showCountry` is true once the database
has the 0014 columns. When the column is absent the legacy form submits no
`country` key at all, and `saveProfileAction` then leaves the stored value
untouched rather than writing `null` over it.

Each action writes only the fields its screen shows. That is the whole reason
`saveAccountProfileAction` exists beside `saveProfileAction`: an update that
omitted the columns the other screen owns would write `null` over a member's
goals, so a form that cannot express them must not submit them. The two overlap on
name, username, bio, country and city on purpose — those are fields both screens
are allowed to change.

**Interests are written by neither form.** `saveInterestsAction` owns
`profiles.interests` and is the only writer: onboarding's interest step, and the
compact *What you love* card on both `/settings/profile` and `/account/edit`
(`features/profiles/components/interest-picker-dialog.tsx`). Because the two
profile forms do not read or write `interests`, saving a name or a bio can no
longer blank a member's picks — the failure mode the previous combined form had
to be careful about.

`0014_profile_identity.sql` adds `occupation`, `birth_date`, `gender` and
`country` to `profiles` and appends them to `v_profile_detail`. Three details:

* **`country` stores an ISO 3166-1 alpha-2 code**, never a display name, and the
  list lives in `src/lib/countries.ts`. A name is presentation and changes; a code
  is stable and is what a future country filter would match. The check constraint
  is the *shape* (`^[A-Z]{2}$`), not the membership of the list: a code the
  interface does not yet offer is still a real country.
* **`gender` mirrors `ACCOUNT_GENDERS`** (`src/lib/constants.ts`) and treats
  "prefer not to say" as a stored answer rather than a blank. `null` is
  unanswered; the interface never draws a selected button for a value it has no
  option for (`isAccountGender`).
* **The birth date is never rendered raw.** `zodiacFor(profile.birthDate)` in
  `src/features/profiles/rules.ts` is the one pure function that turns a stored
  `YYYY-MM-DD` into a sign, and both the editor's live preview and the public
  card call it, so a boundary day cannot read two ways. `ACCOUNT_INTERESTS_MIN`
  (three) is the account editor's own rule and deliberately not a database
  constraint, so a profile saved before it still loads.

**Location is one value read from one place.** `profiles.country` and
`profiles.city` are the only stored location a member has; nothing derives it
from IP, browser geolocation or a default. `profileLocation()` in
`src/lib/location.ts` is the single formatter — **Egypt · Alexandria** — and it
degrades honestly: country only, legacy city only, or `null` so the caller hides
the row. `0042_profile_location_display.sql` appends `country` to
`v_profile_discovery`, `v_friend_list` and `v_tribe_member_list` (and to the
admin `admin_directory` RPC) so the profile card, discovery, connections, tribe
rosters and the admin directory all read the same pair. Those views stay
`security_invoker`; the migration changes no policy or grant beyond restoring the
recreated function's `EXECUTE`.

The editor's pair is `LocationFields`: a searchable ISO country listbox plus the
free-text city. Changing the country clears a city saved for the previous one
(and says so), while returning to the original country restores it.

---

## 6. Product rules and where they live

A rule is enforced in exactly one authoritative place, chosen by what happens if
it is violated:

| Kind of rule | Enforced by | Example |
| --- | --- | --- |
| Must never be violable, even by a crafted request | Database constraint / trigger / defier function | capacity, "owner cannot be removed", past sessions, private-address venue, one owner per tribe, a like cannot be doubled, an hourly post/comment cap |
| Shapes and types of user input | Zod schema in `features/*/schemas.ts` | bio length, URL format, tag count |
| Presentation and navigation decisions | Pure function in `features/*/rules.ts` | which membership button to show, seat labels, which transitions are offered |

The database is the source of truth for anything with a security consequence. The
application never "trusts itself" to enforce a rule that a direct API call could
bypass.

### The username rule, as a worked example

A username is the one piece of identity that also appears in a URL
(`/<username>`), so its rule is written once — `src/lib/username.ts` —
and repeated at every boundary that a crafted request could reach without the
others. Each repetition is a deliberate duplicate, not an accident:

| Boundary | What it decides | Where |
| --- | --- | --- |
| The sign-up field | The rule, live, before a request is sent at all | `features/auth/components/username-field.tsx` + `lib/username.ts` |
| The availability answer | The rule again, then one boolean from the database | `features/auth/actions.ts` → `public.username_available()` |
| Submitting a form | The rule, in the schema, for sign-up and the profile editor alike | `features/auth/schemas.ts`, `features/profiles/schemas.ts` |
| The database | Format and reserved names for a chosen username, and uniqueness, always | `handle_new_user()`, `profiles_username_unique` (0006) |

Normalisation is part of the rule: `trim` and lowercase only. Nothing else is
"fixed up" — a value with a space in it is refused, not rewritten — because a
member must be able to recognise the username they end up with.

The profile editor is the one place the rule bends: the member's *current*
username always passes, even when it predates the rule (see
`usernameSchema(currentUsername)`), so a legacy account can still save an
unrelated change. A username that was actually changed is held to today's rule.

Two states are worth distinguishing in the UI even though neither can succeed:
`invalid` (the value could not be a username) and `unsupported` (the database has
not received migration 0006, so the question cannot be answered at all — the
deployment has to be fixed). They read differently on purpose.

---

## 7. UI conventions

* **Server Components by default.** `"use client"` is used only where interaction
  requires it: forms, the tag picker, the date-time field, the confirm dialog.
* **One design-system surface.** Feature components compose
  `src/components/ui/*`; they do not restyle raw HTML.
* **Every modal is a native `<dialog>` with the shared panel classes.** The
  platform supplies the top layer, focus trapping and Escape handling, so no
  React portal is needed. `src/components/ui/dialog.tsx` owns
  `DIALOG_PANEL` (`m-auto`, viewport caps, surface and backdrop), the optional
  `DIALOG_SHEET` for phone bottom sheets, and `DialogCloseButton`. The `m-auto`
  is not decoration: Tailwind Preflight resets `margin` on every element, which
  overrides the browser's `dialog:modal { margin: auto }` and pins an otherwise
  untouched dialog to the top-left corner. `globals.css` restores the same
  centring at the element level and locks document scrolling only while a
  modal is open. Forms scroll inside the panel; the header, close control and
  primary actions stay reachable.
* **Feedback is never invented.** Every message comes from
  `src/lib/notices.ts`, `src/lib/errors.ts` or the policy module that owns the
  rule it describes (`src/lib/username.ts`). Buttons always do something real —
  there are no placeholder or disabled "coming soon" actions.
* **No fabricated data.** Nothing in the UI claims a metric, testimonial or user
  count that does not come from the database.
* **Member text is never HTML.** Post and comment content is rendered as text:
  the only transformation is a `https://`-only link splitter
  (`features/feed/rules.ts`), which produces React elements. No
  `dangerouslySetInnerHTML` anywhere in the codebase, so a post cannot inject
  markup or a `javascript:` URL.
* **One typeface.** Manrope carries the whole product. It is declared once, in
  `globals.css` (`--font-sans` → `var(--font-manrope)`), and `next/font`
  self-hosts it, so no request reaches Google and the metric-adjusted fallback
  prevents a layout shift. `Geist Mono` (`--font-mono`) is reserved for code and
  diagnostics. No component sets a font family of its own.
* **One brand green, written once.** The primary brand colour is **`#00c950`**,
  declared as `--color-brand-500` in the `@theme` block of `globals.css`; every
  other green is a step on that one scale (`--color-brand-50`…`950`). No component
  writes a green hex of its own. `#00c950` is a *bright* green — white text on it
  is only about 2.2:1 — so solid brand fills (buttons, selected chips, the chrome
  bar) use the near-black `text-brand-950` (about 6.7:1), and brand text on white
  uses `brand-700` or darker. The chrome bar and its ink are exposed as
  `--color-chrome` / `--color-chrome-ink`, both derived from the brand scale.
  Contrast is a rule of the palette, not a per-component judgement.
* **The brand mark is one asset, rendered by one component.**
  `components/layout/logo.tsx` loads `public/logo.png` (500×500) through
  `next/image`, so the bar cannot shift while it loads and no component has to
  know the intrinsic size. There is no second wordmark and no inline copy of the
  mark. The mark carries its own dark ground instead of a transparent
  background, so it is drawn as a rounded tile on every surface — it does not
  take the colour of what is behind it and needs no plate of its own to stay
  legible. The green chrome top bar honours that like every other surface: the
  mark is bare there too (`size="lg"`, 48px in the 64px bar, no white plate),
  and only the controls at the bar's end wear `TOPBAR_CONTROL` tiles. The mark
  used to sit on one of those plates so the brand would read as the first of a
  row of buttons; its own dark ground already separates it from the green, so
  the plate only made the brand read as a button. The corner radius lives in
  that component (`rounded-[22%]`, a percentage so every size is one shape)
  rather than in the file, because the file is also the source of the tab icon.
  The browser-tab icon is derived from that same file: `app/icon.png` is
  `logo.png` re-encoded at 192×192 as a PNG. There is deliberately no
  `favicon.ico` — a second icon file would just race the first one. Re-generate
  `app/icon.png` from `logo.png` whenever the mark changes.
* **Every page is titled with the product name alone.** `app/layout.tsx` sets
  `title: APP_NAME` and no `template`, and no route declares a `title` of its
  own, so the tab, the history entry and a shared link all read "Tribly" whatever
  the visitor is looking at. No route sets a per-page `description` either: if
  link previews ever matter, add `description`/`openGraph` to a route — not a
  competing `title`.
* **A post's age is drawn by one component and kept live by one timer.**
  `features/feed/components/post-timestamp.tsx` is the only thing that renders a
  post's or a comment's timestamp, and `formatPostTimestamp` in
  `src/lib/datetime.ts` is the only thing that decides its text: `now`, `5m`,
  `3h`, `2d` (floored, never rounded), then the calendar date — `Aug 31`, or
  `Aug 31, 2025` once the year is not the reader's own. A second format for a
  post's age anywhere else is a bug. The values stay current with no refresh and
  no polling through `components/shared/timestamp-clock.ts`, which holds **one**
  timeout per page, armed for the soonest change across every timestamp on
  screen — the post's own next minute, not the wall clock's — and drops it when
  the last timestamp unmounts. The server cannot know the reader's clock, so the
  card passes its request time (`src/lib/request-time.ts`, cached per request) and
  the browser hydrates from that snapshot before switching to its own clock and
  time zone; the full UTC instant stays on `title` and the machine-readable one on
  `dateTime`.
* **A profile is one card of sections.** `[username]/page.tsx` renders
  `ProfileCard` — the identity block, with the sections handed to it as children
  — so the profile is one object rather than a stack of unrelated cards. The
  legacy `members/[username]/page.tsx` mounts the same screen, which is what keeps
  an older link — and a username that collides with an app route — reachable.
  The member's own profile action row is also where the focus timer is opened
  (`features/focus/`): the session is theirs, it keeps running while they browse,
  and the control only appears on their own profile, never on somebody else's.
  Each
  section is a `ProfileSection` (`components/shared/profile-section.tsx`): an
  uppercase heading with an icon, a count, one optional action and an optional
  fold. The interests shelf and the four favourite shelves all use it, which is
  why their headings, counts and pencils cannot drift apart; a new shelf is one
  more `ProfileSection`, not a fifth layout.
* **Two editors, two column sets.** `/settings/profile` is the professional
  profile and `/account/edit` is identity (§5). Each form submits only the fields
  it shows, through its own Server Action, so neither can blank the other's
  columns. `/account/edit` draws its own white page header (`AccountEditForm`) —
  back, a centred title and Save — because the design reference asks for one; the
  Save button reaches the form below it through the `form` attribute rather than
  by nesting, and shares the form's `useActionState` so both Save controls report
  one pending state.
* **Light theme, English, LTR only.** See §10.

---

## 8. Navigation shell

The signed-in chrome is one system with three views, and all three render from a
single configuration.

### Where things live

| File | Responsibility |
| --- | --- |
| `components/layout/app-shell.tsx` | Assembles the shell; owns the Suspense boundaries and the two loading placeholders |
| `components/layout/navigation.ts` | The single source of truth for destinations, groups, active-state rules and route titles |
| `components/layout/sidebar-provider.tsx` | The only shared shell state: expanded / collapsed |
| `components/layout/app-sidebar.tsx` / `app-sidebar-view.tsx` | Server boundary, then the desktop rail: the destinations, the member's own communities, the account row and the Feedback link |
| `components/layout/app-top-navbar.tsx` / `app-top-navbar-view.tsx` | Server boundary, then the top bar — including the unread notification count, profile-setup nudge and database-authorized Admin shortcut |
| `components/layout/mobile-bottom-nav.tsx` / `mobile-bottom-nav-view.tsx` | Server boundary, then the mobile bottom navigation |
| `components/layout/account-menu.tsx` | The one account menu, shared by the sidebar and the mobile top bar |
| `components/ui/topbar-control.ts` | `TOPBAR_CONTROL` — the white square tile the bar's three owners (the bar itself, the bell, the account menu) draw their control with |
| `features/notifications/components/notification-bell.tsx` | The bell and its disclosure; a feature component the top bar owns |
| `components/layout/shell-user.ts` | `server-only`; maps `getViewer()` onto what the shell may show |

`app/(platform)/layout.tsx` is a thin wrapper around `<AppShell>`. The shell does
not leak: `(marketing)` keeps `SiteHeader`/`SiteFooter` and `(auth)` keeps its
focused layout, so neither shows product navigation.

The shell has **no footer**: a signed-in page ends with the page. A product
footer repeated under every screen is chrome, and what one carries — who runs
the product, and where the authorization boundary sits — is said once, on the
public pages. Trust & safety is reached from the account menu and the settings
navigation, so nothing depends on a link at the bottom of every screen.

### Route definitions

`navigationItems(user)` is the only place a destination is described: an id, a
label, an href, a `lucide-react` icon, a group and a match mode. The sidebar and
the bottom bar both read it, and neither keeps a second list.

Platform administration is intentionally not a regular member destination:
the top bar links to `/admin` only when the server reads `is_platform_admin()`
as true for the current session. The admin page and its database functions
enforce authorization independently. The top bar has no site-wide search box;
searches scoped to a specific feature remain with that feature.

The console is one route with eight URL-driven tabs — Overview, Safety, Members,
Content, Communities, Feedback, Warnings and Audit (`features/admin/filters.ts`).
The tab, the report filter, the feedback filter and the member search live in
the query string, so every panel is linkable. Reads come from `security definer`
functions only: `admin_overview_metrics()`, `admin_report_queue()`,
`admin_directory()`, `admin_warning_log()`, `admin_feedback_inbox()` and
`admin_action_log()` (0041), plus the 0058 control reads
(`admin_recent_posts()`, `admin_recent_comments()`, `admin_community_directory()`,
`admin_analytics()`). Every write — resolving a report, verifying a profile,
warning a member, suspending a member, deleting a post, comment or community,
closing a feedback note — appends a row to `admin_actions` in the same
transaction, and `admin_actions` has no member policies: the trail is written
and read by definer functions alone. A deployment that has not applied 0041
still gets a working console from the 0026/0027 read models; counts it cannot
measure stay absent rather than becoming zero. Likewise, a deployment without
0058 keeps every classic section and shows an upgrade notice on the Content,
Communities tab and hides the analytics chart (`controls` is null).

Member suspension (0058) lives on `profiles.suspended_at`, protected by the
same admin-only trigger pattern as `verified_at`. `admin_set_member_suspension()`
refuses self-suspension, platform-admin targets and missing reasons; write
triggers on `posts` and `post_comments` then refuse new content from a
suspended author with `MEMBER_SUSPENDED`. Reads are untouched, so history
stays visible.

The desktop rail is the design reference's full list, in this order:

| id | Label | Route | What it really is |
| --- | --- | --- | --- |
| `feed` | Home | `/feed` | The feed, with its six scopes |
| `discover` | Discovery | `/discover` | The member directory |
| `friends` | Connections | `/friends` | Friendship requests and the member's friends |
| `irl` | IRL | `/irl` | The hub: the activity grid, the line flow, My IRL and the game |
| `events` | Events | `/events` | The scheduled meetups and sessions list |
| `messages` | Messages | `/messages` | The community-chat inbox, ordered by newest message |
| `tribes` | Communities | `/tribes` | Listed in the rail's *Your communities* section, not as a row |
| `profile` | Account | `/<own username>` | The Account row, drawn by the shared account menu |

The **mobile bottom bar** is five of those destinations, in this order:
**Home · Connections · IRL · Events · Account**. It is the phone's whole
destination set, so Discovery, Messages and Communities are the three
the bar leaves out and the rail keeps. `mobileNavItems()` maps the five onto the
viewer's real destinations; the fallback case is described above.

*IRL* is its own flow (`/irl`) and *Events* is the real `cowork_sessions`
read model (`/events`): the grid and the line answer "who is free near me?"
while the calendar answers "what is scheduled?". They share members and cities,
not a route or a table, and the IRL meetup creation route is a redirect into
`/events` rather than a second directory. *Messages* is the viewer's own
communities that have a conversation to open (`v_tribe_listing` rows with
`message_count > 0`), not direct messages, which the MVP does not have. There
is no third inbox and no invented preview.

Everything else is secondary and does not get a slot: Settings, Trust & safety,
Edit profile and Your profile are in the account menu; the notification bell is a
disclosure in the top bar (`features/notifications/`), not a page; the dashboard is
reached from onboarding. Saved posts have no entry because the MVP did not build a
list view (see §10) — a navigation link to a page that does not exist is a broken
promise, not a placeholder.

*Connections* is the existing `/friends` screen and its friendship model, renamed
on the surface only: the route, the tables and the Server Actions are untouched,
so no second relationship system exists to match a new label. *Account* is the
member's own profile, because **Discovery is already the directory of other
people** — a separate public-profile directory would be a second Discovery under a
different name.

Only `friends`, `irl`, `events`, `messages` and `profile` need the viewer's own
profile row; `feed`, `discover` and `tribes` need only a session. A viewer without a
profile row therefore gets those three rather than a link that could not resolve,
and `mobileNavItems()` falls the bottom bar back to the same three instead of
rendering a one-item strip.

The rail still carries **navigation and the member, and nothing else**. It used to
open with a *New post* button and a second focus-timer trigger, and both were
removed: a rail that also tries to be a toolbar makes the one thing it is for —
where am I, and where can I go — harder to read. The focus timer is not chrome at
all: it lives in the action row of the member's own profile, beside *Edit
profile* (`features/focus/`), so starting a session is something you do to
yourself rather than a global switch in the frame. The composer lives at the top
of the feed (`COMPOSER_HREF` is `/feed#composer`), which the feed's own write
links point at. Below `md` the bar's control before the account menu is a
**Messages** shortcut, not a compose button: Messages is one of the three rail
destinations the phone's bottom bar leaves out (with Discovery and Communities),
and the shortcut keeps the inbox a tap away. The composer needs no door of its
own because the feed — the bottom bar's first destination — opens on it. So
writing a post is the feed at every width; there is only one posting flow.

The rail is one continuous list, not a set of headings: the six rows above, then
the Account row, a hairline, the member's actual communities (up to four, from
`v_tribe_listing` where their membership is active) and the Feedback link. The
sections are labelled for assistive technology; the *Your communities* heading is
itself a link to `/tribes`. A member with no active membership gets a link to the
directory, never an invented community row. *Feedback* opens the private
`/feedback` form, which writes one row to `product_feedback` (migration `0019`)
and re-derives its author from the session. The top-bar account menu carries the
same Feedback link on a phone, where the rail is not on screen.

The chrome's shape is taken from the design references in
`docs/design-references/`, and the measurements come from them rather than from
taste: the rail is 288px wide with a 56px destination, 12px of inset, 8px
between rows and a 24px icon, and the bar is 63px tall with a 42px
tile — which is why a destination fills the rail as a tile with its icon centred,
and why every control at the bar's end sits in that same tile. That tile is
`TOPBAR_CONTROL`, declared once in `components/ui/topbar-control.ts` so its four
owners cannot drift. The brand mark is the bar's one exception, and it comes
from the mark rather than the reference: it is drawn bare and larger (48px,
`size="lg"`), because the reference's white plate under it is not needed to make
a dark-ground mark legible on green. Those two shapes are the shell's whole
visual vocabulary, so nothing in the chrome invents a third, and the metrics they
imply live in `--shell-*` (`globals.css`) rather than in any component.

The reference also shows a dark-mode toggle and a live "N people on Tribly"
counter; neither is drawn because neither has anything behind it (§10). The rail
does not draw a control that would do nothing.

### Active state

`activeNavItemId(pathname, items)` returns at most one id.

* `match: "prefix"` owns a section and its children (`/tribes` also owns
  `/tribes/new` and `/tribes/<slug>`), with a segment boundary so
  `/tribesomething` does not match `/tribes`.
* `match: "exact"` owns one page. That is what keeps someone else's profile at
  `/<their-username>` from lighting up *your* Account item.
* `owns` separates the two when they differ — a link that should light up a wider
  section than it points at. No destination needs it today: IRL links to `/irl`
  and owns `/irl`, so My IRL and the Connection Game still light it up. The seam
  is tested because the two can legitimately diverge.
* IRL owns `/irl`, so the pathname rule resolves it like every other
  destination. The account row is active on `/<own>`, `/account` and
  `/settings`, because all three are the member's own account surface.

Selection is never colour-only. In the rail the current destination is a tinted
tile — a change of *surface*, which survives greyscale — with a brand-green icon
and a heavier label; in the mobile bottom bar it is a heavier label under a brand
indicator bar. Both carry `aria-current="page"`, which is what makes the state
reachable without seeing the tile at all.

### The tribe workspace tabs

A tribe has a second, smaller navigation system of its own, and it follows the
same rule as the shell: one list, read by one component.

| File | Responsibility |
| --- | --- |
| `features/tribes/rules.ts` → `tribeTabs(slug, viewerRole, viewerStatus)` | The only list of workspace destinations, in order, for this viewer |
| `features/tribes/components/tribe-tabs.tsx` | Draws that list; resolves the active tab from the pathname |
| `app/(platform)/tribes/[slug]/layout.tsx` | The shared shell for every tab: the tribe's identity strip, the tabs, and the 404 for a tribe the viewer may not see |

Adding a tab is one entry in `tribeTabs()` plus a route under
`app/(platform)/tribes/[slug]/` — never a second list inside a page.

The tab strip has two layers. **All, Posts, Events, Gallery, Tribes, Experiences** and
**Members** are shown to everybody who can see the community, because a public or
password community's page is how somebody decides whether to join; each of those
pages checks active membership before it reads member-only content, and RLS makes
the same decision again. **Chat, Projects** and **Tasks** appear for active members
only, and **Settings** for the owner and admins. A pending requester therefore sees
the community but none of the workspace. `activeTribeTab(pathname, slug)` owns the
active state, so `…/events/new` highlights **Events** without the page knowing the
strip exists.

### Communities: profile, privacy and the six community tabs (0044)

`0044_communities.sql` extends `tribes` rather than adding a second entity:

* **Roles.** `owner` → all; `admin` → details, privacy, pictures, events and roles;
  `moderator` → members and content; `member` → participation. Ownership is
  transferred, never assigned. The database re-checks every decision through
  `can_manage_tribe()` / `can_moderate_tribe()`; `features/tribes/rules.ts` only
  decides what to draw.
* **Privacy.** `password` is a fourth visibility. The community stays findable, but
  its content and members are members-only. The hash lives in
  `community_join_passwords` (RLS on, no policy, no table grants) and is written and
  checked only by definer functions with `extensions.crypt` /
  `gen_salt('bf', 12)`. Failed attempts are rate-limited in
  `community_password_attempts` (five per fifteen minutes).
* **Content reuse.** Posts are still `posts.tribe_id` read through `v_post_feed`;
  events are still `cowork_sessions`, with a nullable `community_id`; Experiences
  are the community's past events; Tribes is `community_affiliations`; the gallery
  is a private `community-gallery` bucket with rows in `community_gallery_items`
  and short-lived signed URLs. Covers and avatars use `community-assets`.
* **New community.** `create_community()` inserts the row, hashes an optional
  password and leaves `handle_new_tribe()` to create the owner membership in the
  same statement. The unique index on `slug` is what refuses a duplicate address.

Each community-facing tab has its own route under `tribes/[slug]/` and renders an
empty state that says what is missing, never a placeholder row.

### Community posts and the global feed are separate scopes (0045)

`0045_post_distribution.sql` records an explicit distribution decision on every
post instead of letting `posts.tribe_id` imply one:

* **Default.** `posts.distribution_scope` is `community_only` for every post
  created inside a community, whatever the community's privacy or the author's
  role. Standalone posts remain `global`. A BEFORE trigger derives this on
  INSERT and resets it when a post moves between a community and the global
  feed, so a crafted insert cannot publish itself.
* **Who publishes.** Only the community's owner or an admin, and only while the
  community is public. `publish_post_to_global()` re-derives the caller from
  `auth.uid()` and stores `global_published_at` / `global_published_by`;
  `remove_post_from_global()` clears them without touching the post, its
  comments or its likes. A moderator does not publish.
* **The lock.** `authenticated` loses UPDATE on the three distribution columns,
  and the trigger refuses a scope change that did not come from one of the two
  definer functions. Hiding the menu is presentation only.
* **Private communities.** Publishing raises `COMMUNITY_NOT_PUBLIC` for
  `private`, `invite_only` and `password`, and changing a community's visibility
  away from `public` revokes every approval it had.
* **Read models.** `v_post_feed` gains the scope, the approval instant and a
  `show_in_global_feed` boolean; `v_global_feed` is that view narrowed to
  `show_in_global_feed`. The global feed's first page, its load-more action and
  the author profile all read `v_global_feed`, while community pages keep
  reading `v_post_feed`. One view is the boundary, not one component.

The community composer is pinned to its community and says so; the global
composer keeps the existing audience choices, but choosing a community now
produces a community-only post that its managers can publish later.

### Deleting a community (0046)

`delete_community()` is the only way to remove a community. It is
`security definer`, derives the caller from `auth.uid()` and raises
`NOT_AUTHORIZED` for anybody but the owner; `NOT_AUTHENTICATED` and
`COMMUNITY_NOT_FOUND` cover the other two refusals. The owner-only DELETE policy
from 0001 and the DELETE privilege are removed with it, so a direct table delete
cannot skip the function.

Everything whose foreign key says `on delete cascade` goes with the row:
memberships, chat, projects, tasks, gallery rows, join password and attempts,
and affiliations. Two subjects get explicit treatment:

* **Posts.** They are deleted with the community, so their comments, likes,
  bookmarks and picture rows cascade too. This is deliberate: `posts.tribe_id` is
  `on delete set null`, and a bare cascade would leave a former `community_only`
  post with a null community, which the 0033 policy reads as a standalone post —
  a permalink anyone could open. The settings page names posts in the
  confirmation before anything is removed.
* **Events.** `cowork_sessions.community_id` is `on delete set null`, so a
  scheduled or past event keeps its own identity.

Notifications are another subject with no foreign key (0010 stores a polymorphic
`subject_id`), so the function deletes the rows that name the community. Storage
is not SQL: the Server Action removes the recorded cover, avatar and gallery
objects through the Storage API *before* calling the function, while the storage
policies can still see a live community and an owner. A Storage failure is
logged and does not block the deletion. Post pictures live under their uploader's
folder in a private bucket and are unreachable once their rows are gone.

### Responsive behaviour

| Width | Layout |
| --- | --- |
| < 768px | No sidebar; mobile bottom navigation; compact top bar |
| 768–1023px | Icon rail sidebar; bottom navigation retired; the rail cannot expand |
| ≥ 1024px | Full sidebar, collapsible from the band at the top of the rail itself |

Every size comes from the `--shell-*` custom properties in `src/app/globals.css`,
so the three views cannot drift apart. Below 768px the content column reserves the
bottom bar's height plus the device safe-area inset, so the bar never covers the
last post or a comment form.

The sidebar's brand band is exactly `--shell-topbar-height` tall, so the rail and
the top bar share one vertical centre across the seam and the rail's first
destination starts level with the page beside it. It holds the fold control and
not the brand mark: the mark stays on the green chrome at every width, and the page title
is added beside it from `md` up, so the brand is drawn by exactly one component
instead of being handed across at a breakpoint. Below `lg` the band is empty on
purpose — the rail has nothing to expand into, so it offers no control that would
do nothing.

The collapsed state lives in `<SidebarProvider>` and survives client-side
navigation because the layout stays mounted. It is deliberately not persisted to
`localStorage`: that keeps server-rendered markup free of a browser-only value,
and therefore free of hydration mismatches.

Spacing uses logical properties (`ps-*`, `start-*`, `-ms-*`) throughout —
the Phase 1 RTL sweep converted the remaining physical utilities
(`ml-`/`mr-`/`pl-`/`pr-`/`text-left`/`border-l`/`rounded-tl`/`left-`/`right-`
→ `ms-`/`me-`/`ps-`/`pe-`/`text-start`/`border-s`/`rounded-ss`/`start-`/`end-`),
and the avatar overlap stacks use `[&>*+*]:-ms-*` so the overlap follows the
direction. Arabic/RTL itself is live: `src/lib/i18n/` owns the catalogs,
`src/features/i18n/server.ts` resolves profile → cookie → English, and
`locale-boot.tsx` sets `<html lang dir>` before first paint (see §10).

### Accessibility notes

The bottom bar and the sidebar are `<nav aria-label="Primary">` regions; the
sidebar's communities section is labelled by its own heading, and the Feedback
link follows it in the same scrollable list. The account menu is a disclosure (not
an ARIA menu) with `aria-expanded`, `aria-controls`, Escape-to-close and
click-outside-to-close, and Escape returns focus to its trigger. Icon-only links
keep their accessible name from visually hidden text, and the site-wide
`:focus-visible` ring is left in place.

Two details of that ring are deliberate. Its **colour follows the surface**: on
the green chrome bar it is drawn in `chrome-ink` (`.app-topbar` in `globals.css`)
rather than the brand green, because a green outline on green is a mid-tone
against a mid-tone. And it **follows the element's own corner radius**: the global rule
does not set one, because setting it changed the *element's* shape while the
keyboard was on it — an 8px pill snapped to a 4px box for as long as it held
focus — rather than rounding the ring.

Contrast in the chrome is not colour-only: the active destination carries
`aria-current`, a heavier label and a tile whose surface changes from white to
`slate-100` with the label and its icon in `brand-700`, and the section heading
uses `slate-500` (4.8:1 on white) rather than the lighter grey that measured
2.6:1. Both greens in the rail were measured rather than eyeballed: the
reference's brighter green on `slate-100` is 3.5:1, under the 4.5:1 small text
needs, so the tile uses the darker step (5.2:1) and the icon takes the label's
colour rather than a second green beside it. A community's initial sits in a
`brand-50` tile with `brand-800` text and a `brand-100` ring, and the avatar's ring
is the only other brand accent. A tile is also a bigger target than the 18px glyph
it holds, which is the other reason the reference's rail is built from them.

### Adding a destination

The rail is the reference's full list; the **mobile bottom bar stays at exactly
five**, and adding a sixth there is a product decision, not a routine edit. A
secondary surface (settings, help, a directory) belongs in the account menu or
behind a destination that already exists.

For a genuine new **desktop** destination:

1. Make sure the route exists under `src/app/(platform)/`.
2. Add one entry to `navigationItems()` with an id, label, href, icon, group and
   match mode, and add the id to the `NavItemId` union.
3. Add it to the rail's `mainItems` only if it belongs above the Account row;
   otherwise place it in the communities section or the footer.
4. Add the id to `MOBILE_NAV_IDS` only if the phone bar should show it too, and
   check that five labels still fit at the narrowest supported width.
5. Add a route title to `PAGE_TITLES` if the top bar should name it.
6. Update the fixed-list guards and active-state cases in
   `tests/unit/navigation.test.ts`.

The `NavItemId` union and the `LucideIcon` type on `icon` turn a typo into a
typecheck failure instead of a dead link. Icons come from `lucide-react` only —
note that this version ships no brand icons and no `Home` icon.

### Session handling

`components/layout/shell-user.ts` is `server-only` and exposes only the display
name, the username and the published role label. It goes through the
request-cached `getViewer()`, so the sidebar, the top bar, the bottom bar *and*
the page share one session lookup per request. Client navigation components never
import it; they receive the member as a prop.

---

## 9. Testing

| Layer | Tool | Location | What it covers |
| --- | --- | --- | --- |
| SQL syntax | `libpg-query` (real Postgres grammar) | `scripts/validate-sql.mjs` | every `supabase/**/*.sql` file, including plpgsql function bodies |
| View column order | the same script, parsing only | `scripts/validate-sql.mjs` | that every `create or replace view` keeps the columns of the definition it replaces and only appends at the end (`42P16` otherwise) |
| Unit | Vitest | `tests/unit/` | schemas, rules (including the username policy and its wording), filters, error/notice wording, datetime, utils |
| Integration | Vitest | `tests/integration/` | membership lifecycle, session lifecycle and feed lifecycle across the feature modules, with a stubbed Supabase client |
| Live schema | `verify-live-readonly.mjs` (ad-hoc, not committed) | — | that the deployed project really exposes every table, view and function the app calls, and that the anonymous role is denied |
| E2E | *not written* | — | Playwright is not installed and no specs exist |

`npm run verify` runs db:validate → lint → typecheck → test.

The integration tests use a hand-built fake for the Supabase client rather than a
running database, so they verify **our logic**, not Postgres. RLS itself is
verified by reading the policies in the migration, by the SQL grammar validator,
and by probing the live project. That distinction matters and is why
[SECURITY.md](./SECURITY.md#8-reviewer-checklist) ends with a manual walkthrough:
until end-to-end tests exist, RLS has no automated regression test.

One branch is worth naming because it is only reachable on a project that has not
been migrated: the username check tells "the database has not received 0006" apart
from "the question failed" by the PostgREST error code. That assumption was
checked against the deployed project rather than assumed — `POST
/rest/v1/rpc/username_available` as `anon` answers `404 PGRST202`, and `GET
/rest/v1/profiles?select=username` as `anon` answers `401 42501`, which is also
the reason the question is a `security definer` function at all.

A second branch of the same kind is **not** verified: the notification action
tells "this database has not had `0010_notifications.sql` applied" from "the read
failed" by the PostgREST codes `42P01` (the relation does not exist) and
`PGRST205` (not in the schema cache). Unlike `0006`'s, that assumption could not
be checked against the deployed project, because there is nothing there to check
it against until the migration is applied — and once it is, the branch stops being
reachable on that project. So the wording is right on paper and unproven in
practice: expect to confirm the message the first time the bell is opened on a
project that has not been migrated.

---

## 10. Deliberate scope decisions

The MVP is scoped. These are **not built**, and are documented rather than
half-implemented:

| Deferred | Why |
| --- | --- |
| ~~Arabic / RTL~~ **Shipped (Phase 1)** | English + Arabic ship together: `profiles.locale` + the `tribly_locale` cookie resolve through `src/features/i18n/server.ts`, strings live in `src/lib/i18n/messages.ts` (both locales required for new copy), `<html lang dir>` is set pre-paint by `locale-boot.tsx`, Noto Kufi Arabic covers `[dir="rtl"]`, and the layout is fully logical-property. What remains is coverage, not infrastructure: strings migrate surface by surface. |
| Direct messages between members | The tribe chat is scoped to a tribe, where the members are known to each other and a moderator can remove a message. A private inbox needs a moderation and abuse surface the MVP cannot support. The rail's **Messages** destination is the community-chat inbox, not a private inbox, and it says so. |
| A dark theme, and the control that would switch it | The product is light-only — `color-scheme: light` in `globals.css`, one palette, no theme state. The Feed design reference draws a moon control in the top bar; it is not drawn here, because there is nothing for it to switch. A dark palette is a second pass over every surface, not a flag. |
| A live presence counter ("N people on Tribly") | The reference's pill counts *presence* — who is here now — which needs a presence model of its own (heartbeats, a table to hold them, a story for the tab that closes). Counting `profiles` would be a different and much less interesting number wearing the same sentence, and the chrome does not draw a number it cannot stand behind. |
| Editing a chat message | Messages are append-only: there is no `updated_at` on `tribe_messages`, no `update` privilege and no update policy. Saying something and then changing it silently is worse than saying it again, and an append-only log is what makes a delete auditable. Deleting is offered instead. |
| Chat replies, reactions, threads, attachments | Each needs its own table, its own policy and its own moderation story. Flat chronological messages are what the MVP can keep honest. |
| Task dependencies, estimates, sprints | The board is three statuses and one assignee, which is what a small tribe can keep up to date without a project-management ritual. |
| Payments / subscriptions | No billing model decided. |
| AI member matching | The MVP ranks by transparent, explainable signals (shared interests, shared goals) instead. |
| E-mail and push notifications | In-app notifications shipped in `0010`, `0011`, `0022` and `0035` — the bell, nine kinds, the unread count. Nothing leaves the product: e-mail needs a provider, a per-member preference model and an unsubscribe story. |
| Realtime notification delivery | Shipped in `0036_notifications_realtime.sql`: `public.notifications` is in the `supabase_realtime` publication with `replica identity full`, and the bell subscribes to `recipient_id = the signed-in member`. RLS is the authorization; the filter is a narrowing hint. A count is re-read on reconnect, on visibility and on navigation, so a dropped socket degrades rather than silently losing news. |
| A notifications page | The bell is a disclosure in the top bar, not a route: it loads the newest 20 and says how many more there are. Filters, paging and an archive are deferred until an inbox is large enough to need them. |
| A notification for a join request, a decline or a removal | A request waiting on a moderator is already the pending count on the tribe page and in the directory; declining deliberately records nothing (see `0001_initial_schema.sql`); and a removed member learns by opening a tribe they can no longer enter. Each would be a second copy of something the product already says. (A **friend** request and a friend acceptance do notify — `0011` — because a request addressed to one member is not visible anywhere else, and there is no page that would otherwise show it.) |
| Post images / media | Shipped in `0028_post_images.sql`: a post may carry up to four pictures, stored in a private `post-images` bucket and read through short-lived signed URLs. A picture is visible exactly when its post is, and the set of pictures on a post is changed by one `security definer` call. **Video, audio and documents are still deferred**: they need a player, a transcoder and a moderation story that a picture does not. |
| Favourite cover art, and an upload for it | The design reference draws book covers, channel pictures and film posters; the profile draws typographic tiles instead. A favourite is a title a member typed, not a catalogue identifier, so there is nothing to look up — and an upload would need a bucket, per-object policies and a moderation story on top of the avatar bucket `0005` already has. The tile is decoration, and the caption underneath carries everything the member wrote. |
| Importing favourites from another service | Reading a Goodreads shelf, a Letterboxd watchlist or a list of subscribed channels needs a provider, an OAuth scope, a catalogue match and a sync story. The four lists are written by hand, which is what a profile about the member — rather than their accounts elsewhere — can honestly show. |
| Ratings and reviews for a favourite | A star rating is a second number per entry and a review is a second body of text; neither is in the reference, and both invite aggregation ("4.2 average") the product has no honest source for. The list says *what* the member likes, not how much. |
| A "Following" feed view | Shipped in `0009_follows.sql`: the follow relationship exists now, so the view is built from data that really exists. |
| A list of followers, or of who somebody follows | The counts are public; the lists are not. Publishing a relationship graph for every member is a privacy decision nobody has made, so the read surface of `follows` is two counts and one yes/no answer. (The member's **own** friend list is a different thing and shipped in `0011`: `v_friend_list` returns only rows the caller is part of. Publishing *somebody else's* friend list is still not built, and the profile shows a friend count instead.) |
| Friends (a mutual relationship with a request and an answer) | Shipped in `0011_friendship.sql`: one row per pair, four functions for the life cycle, one derived status, and `/friends` for the member's own list and requests. |
| Nested comment threads | Replies stay flat, which is what keeps a thread readable at MVP scale. |
| A saved-posts page | Bookmarks are stored privately and reflected on the post they belong to, but there is no list view of them yet. |
| Calendar sync (.ics, Google) | Needs OAuth scopes and a persistence model. |
| Mobile app | Responsive web only. |
| Full-text search ranking | Discovery uses free-text search with trigram indexes today. |

Each deferred item is a candidate for the next iteration; none of them has a
placeholder button in the UI.

---

## 11. Known gaps

1. `supabase/config.toml` is not committed, so `npm run db:start` requires a
   one-time `npx supabase init` first (see [SETUP.md](./SETUP.md#4-database)).
2. Migrations are applied by hand, and the hosted project is behind. Until
   `0003_table_privileges.sql` is applied on a project without Supabase's default
   table grants, a signed-in member cannot read any table (`permission denied`,
   42501); until `0002` is applied the blocked-members list shows a "needs a
   database update" warning; until `0004_post_feed.sql` is applied, `/feed`
   renders its normal shell but reports that it could not load the posts rather
   than showing an empty feed. `0005_profile_avatars.sql` adds the `avatars`
   bucket, the `profiles.avatar_path` column and the picture columns on the read
   models: until it is applied, `/settings/profile` shows a "needs a database
   update" warning where the picture editor would be, and every avatar is
   initials. The page detects it from the read model rather than guessing, so the
   warning is never shown on a database that has the migration.
   Migration `0007_tribe_workspace.sql` is authored and unapplied: until it is
   applied, the workspace tabs (chat, projects, tasks, members' invitations) are
   unavailable, because the code asks the database for tables that do not exist
   yet. `0009_follows.sql` is authored and unapplied too, and it degrades without
   guessing: the profile read notices that `v_profile_detail` has no follow
   columns and returns `followState: null`, so `/<username>` says the
   database needs the update instead of drawing a control whose counts would be
   invented, and the feed no longer reads a follow column, so it keeps loading.
   `0010_notifications.sql` is authored and unapplied too:
   its read model is a view that does not exist yet, so the navbar draws no badge
   (rather than a zero it cannot back up) and opening the bell reports that the
   database needs the update. `0013_profile_favorites.sql` is authored and
   unapplied as well: a profile says its favourite lists need a database update
   instead of drawing five empty shelves, because the read maps `42P01`/`PGRST205`
   to that notice. `0022_circles_workspace.sql` and
   `0023_irl_meetup_categories.sql` are authored and unapplied too; the circle
   workspace needs 0022, and the sessions list, detail and create screens need
   0023's category/city columns. `0028_post_images.sql` is authored and unapplied
   as well: the feed draws no pictures until it is applied, and a publish that
   carries a picture is refused with a message naming the migration rather than
   quietly dropping the picture. Neither migration is applied automatically. See
   [SETUP.md](./SETUP.md#4-database).
3. No E2E suite (see §9).
4. No operator interface for reviewing reports; it is SQL-only.
5. `npm audit` reports 5 high-severity transitive advisories, untriaged.
6. Locally generated types: `src/types/database.types.ts` is kept in step with the
   SQL schema by hand, or regenerated against a local database with
   `npm run db:types`. Nothing in `npm run verify` checks that it still matches.
7. The three buckets (`avatars`, `circle-album`, `post-images`) and their
   `storage.objects` policies have no automated test. `npm run db:validate` parses
   them and the unit suite covers the object-key rule they depend on, but nothing
   signs in as one member and attempts to write into another member's folder.
8. `0007_tribe_workspace.sql` has been parsed, not executed. No local Supabase
   stack is available in this environment, so the chat, the invitation flow, the
   project board and the task board have **no** database-level verification: the
   unit suite covers the pure rules that decide what to offer, and the RLS
   behaviour is only read from the SQL. The Realtime path in particular cannot be
   exercised here at all — the subscription is never opened in a test.
9. `0009_follows.sql` has been parsed, not executed, for the same reason: nothing
   has signed in as two members and followed anybody. The unit suite covers
   `features/follows/rules.ts` (the wording and whether the button is drawn at
   all) and the feed's tab parsing; the two policies and three definer helpers have
   only been read. The manual checks are listed in
   [SECURITY.md](./SECURITY.md#8-reviewer-checklist) item 9.
10. `0010_notifications.sql` is in the same position, and slightly further from
    proof: its helper, five triggers and read model have been read line by line
    and parsed, but **no trigger has ever fired** here, so whether a like really
    writes a row, whether the partial unique index deduplicates a repeated like,
    and whether the view hides a blocked actor are unverified. The unit suite
    covers `features/notifications/rules.ts` (the wording, the destinations and
    the badge), which is all it can cover. `0035` and `0036` are in the same
    position: the direct-message trigger, its read-state trigger, the Realtime
    publication and the live subscription have only been parsed and statically
    checked. The manual checks are
    [SECURITY.md](./SECURITY.md#8-reviewer-checklist) item 10.
11. `0011_friendship.sql` has been parsed, not executed. Nothing here has ever
    sent, accepted, declined, withdrawn or removed a friendship, and no
    friendship trigger has fired. The four life-cycle functions, the derived
    status helper, the two new clauses on `profile_is_readable` and the rebuilt
    `v_notification_list` have only been read (and checked by `npm run db:validate`
    for grammar and for the append-only view rule). `tests/unit/friend-rules.test.ts`
    covers the labels, the four states, the summaries and the tab parsing — the
    wording rules only, never the database. The manual checks are
    [SECURITY.md](./SECURITY.md#8-reviewer-checklist) item 11.
12. **Google sign-in has never been exercised end to end.** There is no Google
    OAuth client and no configured provider in this environment, so the flow from
    the button to Google and back has not been run — not once, not with a test
    account. What *is* verified: the production build compiles both auth screens
    with the button, and `tests/unit/auth-oauth.test.ts` covers the decisions that
    need no network — the two labels, the failure wording for a disabled provider
    and a refused redirect URL, the cancellation notice, and `authDestination`'s
    refusal of off-site paths and its onboarding decision. Everything past the
    redirect is unverified: that Supabase writes and reads the PKCE verifier cookie
    through the SSR client in a Server Action, that `exchangeCodeForSession` returns
    a session this app's cookies carry, that the callback's cookie copy survives the
    redirect, and that a first-time Google member gets exactly one profile row.
    `0012_oauth_profile_names.sql` is in the same position: parsed by
    `npm run db:validate`, never executed against a real `auth.users` insert. The
    manual checks are [SECURITY.md](./SECURITY.md#8-reviewer-checklist) item 12.
13. `0013_profile_favorites.sql` has been parsed, not executed. Nothing here has
    ever written a favourite list, so `set_profile_favorites()` — its caller
    derivation, its cap, its delete-and-insert in one transaction — and the
    `profile_favorites_shape_valid` constraint have only been read, and the RLS
    path is the existing `profile_is_readable` policy rather than a new one.
    `tests/unit/favorites-rules.test.ts` covers the per-kind vocabulary, the year
    formatting, the preview/fold arithmetic and the draft-to-payload mapping: the
    wording and the shapes, never the database. The manual checks are
    [SECURITY.md](./SECURITY.md#8-reviewer-checklist) item 13.
14. `0014_profile_identity.sql` has been parsed, not executed. Nothing here has
    ever written an occupation, a birth date, a gender or a country, so its three
    check constraints (occupation length, the gender vocabulary, the alpha-2 shape
    of a country) have only been read, and the replaced `v_profile_detail` has not
    been compared against a live view. `tests/unit/account-profile.test.ts` covers
    the zodiac boundaries, the row-to-defaults mapping and the submission schema —
    the wording and the shapes, never the database. The manual checks are
    [SECURITY.md](./SECURITY.md#8-reviewer-checklist) item 14.
