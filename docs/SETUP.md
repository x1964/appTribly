# Tribly — Setup

Everything a new contributor needs to run Tribly locally, plus how to point it at
a real Supabase project.

---

## 1. Requirements

| Tool | Version used | Notes |
| --- | --- | --- |
| Node.js | 24.21.0 | Any active LTS should work; `node --version` to check |
| npm | 11.19.0 | The repo uses npm only — no monorepo, no workspace tooling |
| Supabase CLI | any recent | Only needed for a **local** database (see §4) |
| Docker | any recent | Required by the Supabase CLI for a local stack |

The application itself has no other runtime dependencies. There is no build step
for the database, no ORM and no code generation that must run before `npm run dev`.

---

## 2. Install and run

```bash
npm install
cp .env.example .env.local     # PowerShell: Copy-Item .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. Without credentials the app still starts: the
marketing landing page renders and every product page shows a "not connected to
Supabase yet" notice instead of crashing (see §3).

---

## 3. Environment variables

Tribly needs **two Supabase variables**, which are public by design:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Find them in the Supabase dashboard under **Project Settings → API**. Older
projects show the legacy `anon` JWT in the same place; either value is accepted.

The favourite editor also reads up to three **server-only** catalogue
credentials. None is required: without them the editor still accepts
hand-written entries and each catalogue says it is not configured.

```dotenv
# Optional. Raises the Google Books quota; search works without it.
GOOGLE_BOOKS_API_KEY=
# Required for YouTube channel search (YouTube Data API v3).
YOUTUBE_DATA_API_KEY=
# Required for film and show search. The v4 "API Read Access Token", not the v3 key.
TMDB_READ_ACCESS_TOKEN=
```

> These are deliberately **not** `NEXT_PUBLIC_`. The browser never calls a
> catalogue: the editor asks `/api/favorites/search`, and that Route Handler
> reads the credential on the server.

> **There is deliberately no service-role key.** Authorization is enforced by
> Supabase Auth and Row Level Security, never by a privileged key held by the
> Next.js server. Adding a service-role key would silently bypass every policy in
> `supabase/migrations/` — see [SECURITY.md](./SECURITY.md).

Values are read lazily at request time (`src/lib/supabase/env.ts`), not at module
scope, so `next build` succeeds on a machine with no `.env.local`.

---

## 4. Database

The schema lives in `supabase/migrations/` as plain SQL. There is no
`supabase/config.toml` in the repository yet, so a first-time local database needs
the CLI to create one:

```bash
npx supabase init          # creates supabase/config.toml (keeps existing migrations)
npm run db:start           # boots the local Postgres/Auth/Studio stack in Docker
npm run db:reset           # applies migrations/*.sql in order, then seed.sql
```

`npm run db:reset` loads `supabase/seed.sql`, which is intentionally **empty**:
the curated skill catalogue it used to seed was removed with the technology
surface in `0031_remove_tech_catalogue.sql`. It seeds no users, no metrics and no
testimonials.

Optional demo content (a few tribes and sessions to click through) lives in
`supabase/seed.demo.sql`. It is never run automatically, it refuses to run
without at least two real profiles, and it must only be used against a **local**
database. See the header of that file for the exact command.

Useful scripts:

| Command | What it does |
| --- | --- |
| `npm run db:start` | Start the local Supabase stack |
| `npm run db:reset` | Recreate the local database from migrations + `seed.sql` |
| `npm run db:types` | Regenerate `src/types/database.types.ts` from the local database |
| `npm run db:validate` | Parse every SQL file with the real Postgres grammar (syntax only), plus one rule that needs no database: a replaced view may only append columns |

### Applying migrations to a hosted project

The live project's schema is managed by the same files:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push            # applies supabase/migrations/*.sql in order
```

Or paste the files into **SQL Studio** in the dashboard, in filename order — but
then `db push` no longer knows they ran, and the next push will try to apply them
again. See "When `db push` says a table already exists" below.

> **Migrations 0002, 0003, 0004, 0005 and 0006 are not optional.**
>
> `0002_safety_read_models.sql` adds `blocked_member_summaries()` and
> `blocked_member_username()`, which the `Settings → Trust & safety` page needs
> in order to list the members you have blocked. Until it is applied the project
> is fully usable — blocking, reporting and every other feature keep working —
> but that one page shows an honest "needs a database update" warning. This is by
> design; the page never pretends the list is empty.
>
> `0003_table_privileges.sql` grants `authenticated` the table privileges that
> migration 0001 assumed Supabase would supply as a project default. On a project
> without those defaults, **a signed-in member cannot read a single table** and
> every product page fails with `permission denied for table …` (SQLSTATE 42501)
> in the server logs. If that error appears, apply 0003 — see the troubleshooting
> table in §7.
>
> `0004_post_feed.sql` adds the community feed: the `posts`, `post_likes`,
> `post_comments` and `post_bookmarks` tables with their policies, privileges,
> indexes and rate-limit triggers, the `v_post_feed` and `v_post_comments` read
> models, and the `'post'` value for
> `user_reports.subject_type`. (`v_post_topic_counts` was added here too and was
> dropped again by 0031.) It is **additive** — nothing in 0001–0003 is
> changed or dropped — so it can be applied to a live project without downtime.
> Until it is applied, `/feed` still renders as a page (the composer, the views,
> the filter row and the meetup strip) but reports that it could not load the
> posts instead of showing a fake empty feed. `alter table … add constraint` on
> `user_reports` requires no table rewrite, so the migration is quick even on a
> busy project.
>
> `0005_profile_avatars.sql` adds profile pictures: the `avatars` Storage bucket
> (public-read, 2 MiB, JPEG/PNG/WebP), the three `storage.objects` policies that
> confine writes to the member's own folder, the `profiles.avatar_path` column and
> its `check` constraint, and the picture column on every read model that carries a
> member's identity. It is **additive** — `create or replace view` keeps each
> view's grants — so it can be applied to a live project without downtime. Until it
> is applied, `/settings/profile` shows a "needs a database update" warning where
> the picture editor would be — it reads its own read model to tell, and every
> avatar stays initials. It requires the `storage` schema, which every Supabase
> project provides.
>
> `0006_username_registration.sql` makes the username the member's own choice:
> `public.username_available(candidate)` (the boolean question the sign-up form
> asks before an account exists — granted to `anon`, because the caller is not
> signed in yet) and a replacement `handle_new_user()` that uses the username the
> member chose instead of deriving one from their email address, refusing the
> registration when that name has just been taken. It changes **no table and no
> row** — one function is replaced, one is added — so it is safe on a live
> project. Until it is applied, the sign-up field cannot check anything and says
> so: registration is refused with "apply
> supabase/migrations/0006_username_registration.sql" rather than silently
> assigning a different username. Accounts registered before it keep the username
> they already have.
>
> **`0007_tribe_workspace.sql` turns a tribe into a workspace, and it is the one
> migration that changes how an existing table behaves.** It adds the third
> visibility `invite_only`, the `invited` membership status with its
> `invited_by`, the `tribe_messages` chat, the `tribe_projects` and `tribe_tasks`
> tables, four read models, and a replacement `tribe_memberships_insert_self`
> policy that routes every self-service join through a new helper. It is
> **additive for data** — no table or row is dropped, no existing membership or
> tribe is rewritten — but it is not a no-op: until it is applied, `/tribes`
> works exactly as it does today (no chat tab, no projects, no tasks, no
> invitations) because the code asks the database for those and gets a "relation
> does not exist" error back. Two things to expect when applying it:
>
> * **`alter publication supabase_realtime add table public.tribe_messages` is
>   wrapped in a guarded block.** It runs only if the publication exists, so the
>   file applies cleanly to a plain PostgreSQL server too. On a hosted project it
>   is what turns the chat's live updates on; without it the chat still works and
>   simply reloads.
> * **It rewrites one policy** (`tribe_memberships_insert_self`) and replaces
>   `v_tribe_listing` by appending two columns. `create or replace view` keeps the
>   existing grants and the appended columns sit after the old ones, so no reader
>   breaks.
>
> Afterwards, `select pg_get_publication_tables('supabase_realtime');` should
> list `public.tribe_messages`. If the chat says "Live updates unavailable" while
> messages still send, that is the line to check first — the composer never needs
> Realtime, so the feature degrades rather than failing.
>
> `0009_follows.sql` adds following. `public.follows` holds one edge per follow
> (`follower_id`, `following_id`) with a `check` constraint that refuses a
> self-follow and **no** `select` policy at all: the entire read surface is
> `public.is_following()`, `public.follower_count()` and
> `public.following_count()`, so there is no "who follows whom" list to leak. It
> appends a follow column to `v_profile_detail` and `v_post_feed` and adds nothing
> else, so it is **additive** and safe on a live project — `create or replace view`
> keeps each view's grants. Until it is applied, `/<username>` says the
> database needs the update instead of drawing a follow control (the profile read
> reports no follow columns, so nothing renders a zeroed count), and the feed no
> longer reads a follow column, so it keeps loading.
>
> `0010_notifications.sql` adds the notification bell. `public.notifications`
> holds one fact per row (recipient, actor, kind, and a post or tribe subject),
> and **nobody writes it from the application**: the table has no `insert` policy
> at all, and the only writer is `public.create_notification()`, which the five
> triggers in this migration call. The only column a member may change is
> `read_at`. Applying it changes no existing table, policy or view — it only adds
> one table, one index pair, one read model (`v_notification_list`) and five
> triggers — so it is **additive** and safe on a live project. Until it is
> applied, the navbar draws its bell but no badge (rather than a zero it cannot
> back up) and opening the bell says the database needs the update.
>
> `0011_friendship.sql` adds the mutual relationship: `public.friendships` holds
> one row per pair (`pending` or `accepted`) with a canonical unique index that
> makes a duplicate impossible in either direction, and — like
> `notifications` — **nobody writes it from the application**. That is stronger
> here than anywhere else in the schema: the table has no `insert`, `update` or
> `delete` policy *and* no write privilege at all, because a direct write could
> set `status = 'accepted'` and forge one member's consent. The four functions
> (`send_friend_request`, `respond_friend_request`, `cancel_friend_request`,
> `remove_friend`) re-derive the caller from `auth.uid()`, and the status is read
> back from one derived helper (`friendship_status`) on every surface.
>
> It is **strictly additive in schema** — one table, three indexes, one policy, two
> functions, two notification triggers, one new view (`v_friend_list`) and new
> columns appended to four existing views — but **not purely additive in
> behaviour**, and that is worth knowing before applying it: it *replaces*
> `public.profile_is_readable` (adding two clauses: an accepted friend's private
> profile is readable, and a pending requester is readable by the addressee only)
> and it *replaces* `v_notification_list` (adding a staleness test for the two
> friendship kinds). It also widens `notifications_kind_valid` to two more kinds.
> A block still wins over all of it. Until it is applied, `/friends` says the
> database needs the update, and `/<username>` draws the follow control
> but no friend control and no friend count — the profile read reports `null`
> rather than `none`, so nothing claims "not friends" on an absent migration.
>
> `0012_oauth_profile_names.sql` is the smallest one: it replaces
> `public.handle_new_user()` and nothing else. A member who arrives through Google
> sends no chosen username and no typed display name, so the trigger derives a
> username from the address prefix and — before this file — a display name from
> the same prefix (`dili@example.org` → "Dili"). Google does send the member's
> real name, under the keys OAuth uses rather than the one the sign-up form uses,
> so the replacement reads `full_name` and `name` as well and clamps the result to
> the column's own 2-to-60-character range (a provider name outside it would
> otherwise abort the registration with a check violation). It changes no table,
> column, policy, view or privilege, and no existing profile: the trigger only runs
> for a new `auth.users` row. Until it is applied, Google sign-up still works — the
> new member's display name is just derived from their address and they change it
> in settings. Google's profile picture is deliberately **not** imported: the
> column stores a relative object key in the member's own folder, never a URL.
>
> `0013_profile_favorites.sql` adds the four favourite lists a member writes on
> their own profile (books, channels, films, shows). One table
> (`public.profile_favorites`) holds all four: `kind` says which shelf a row is
> on, `position` orders it, and a check constraint enforces the shape each kind
> is allowed (a book has no year, a show has a first year and an optional last
> year, and a channel has no year). Like `friendships`, **nobody writes it from the
> application**: there are no `insert`, `update` or `delete` policies, and the
> only writer is `public.set_profile_favorites(p_kind, p_items)`, a
> `security definer` function that re-derives the caller from `auth.uid()` and
> replaces one shelf in a single transaction (delete + insert). Reads go through
> the existing `public.profile_is_readable` policy, so a private profile's lists
> and a blocked viewer's are covered without restating visibility. It is
> **strictly additive** — one table, one index, one policy, one function, one
> `grant` — and creates no view. Until it is applied, a profile says its
> favourite lists need a database update (PostgREST reports `42P01`/`PGRST205`,
> which the read maps to that notice) instead of drawing five empty shelves.
>
> Apply `0038_profile_favorite_providers.sql` after it to enable real catalogue
> identity, cover/poster URLs and public links. Google Books results are searched
> server-side and remain real after reload; a member can still enter a title by
> hand when a catalogue has no match. Apply `0039_profile_favorite_provider_shape.sql`
> after `0038` to make the database reject provider metadata attached to a manual
> row, including direct RPC calls. The application does not apply these migrations
> automatically.
>
> `0014_profile_identity.sql` adds the four identity fields the account editor
> (`/account/edit`) collects: `profiles.occupation`, `birth_date`, `gender` and
> `country`. It is **strictly additive** — four nullable columns, three check
> constraints (occupation length, the three gender values, and the ISO
> 3166-1 alpha-2 shape of a country) and one replaced view
> (`v_profile_detail`, with the three new columns appended to the end). It changes
> no policy and no privilege: a member already has `select, insert, update` on
> their own `profiles` row, and RLS already scopes it, so a new column needs no new
> rule. There is deliberately no range constraint on `birth_date`: `current_date`
> is not immutable, so a check cannot express "not in the future" — the editor's
> Zod rule does, and a hand-written request could only set the member's own row.
> The raw birth date is never drawn on a profile; the card reduces it to a zodiac
> sign. Until 0014 is applied, `/account/edit` says the account editor needs a
> database update instead of drawing a form whose Save could not land, and every
> other page keeps working.
>
> `0015_interest_communities.sql` is the interest-first transformation. It
> **widens** two existing `check` constraints — `profiles_interests_valid` now
> spans the general catalogue (technology is one group of seventeen) and
> `tribes_category_valid` gains the interest categories a community can be
> created in — keeping every value they already accepted, so no stored row is
> invalidated and no `update` is run. It adds two `security definer` helpers,
> `public.shared_interest_count(viewer, other)` and
> `public.shared_interest_list(viewer, other)`, shaped like the existing
> `shared_skill_count` / `shared_goal_count`, and **appends** columns to two
> views: `v_profile_discovery` (`shared_interests`, `shared_interest_values`) and
> `v_post_feed` (`author_shared_interests`). Appending is required — a view may
> not reorder its columns (42P16) — and it preserves the grants from 0001/0003.
> There is no new table, no new policy and no privilege change. Until it is
> applied, the app still runs: discovery falls back to the shared-goal signal it
> had, and the shared-interest line is simply absent, but **any write of a new
> interest value or a new community category is rejected by the database**, so
> apply 0015 before the new catalogue is used in production.
>
> `0016_interest_catalog.sql` makes the final general catalogue authoritative: 125
> interests across 17 groups, with technology as one group among many. (`0031`
> later removed that group, leaving 107 interests across 16.) It again
> **widens** the same two `check` constraints to the new values **plus every value
> they already accepted**, so no row is invalidated and nothing is deleted: a
> member who picked a value from an earlier catalogue keeps it, and the UI renders
> it through `LEGACY_INTEREST_LABELS`. It is self-contained — it re-creates the
> `shared_interest_*` helpers and the two views exactly as 0015 defined them, so it
> is safe to apply whether or not 0015 was applied first. Until 0016 is applied,
> new-catalogue values are rejected; apply it before the new catalogue is used in
> production.
>
> `0017_general_collaboration_goals.sql` **widens** `profiles_goals_valid` so the
> "what you would like to do with others" list is no longer programming-only: the
> eight original technical goals stay valid and twelve general ones are added
> (networking, swap recommendations, study together, and so on). (The four
> developer-only goals were removed again by 0031.) It is
> widen-only — it never removes a value — and re-runnable. Until it is applied,
> the new goals are rejected by the database and the profile editor shows the
> existing ones.
>
> `0018_feed_author_country.sql` **appends** `author_country` (from
> `profiles.country`, added by 0014) to `v_post_feed`, keeping every existing
> column in place. It is what lets the **Country** view narrow the feed to the
> viewer's own saved country; **Global** stays every post and the other views do
> not read the new column. Replacing the view keeps its grants, so it is safe on
> a live project and safe to re-run. Apply it after 0014 and 0016; until it is
> applied, the Country view reports that it could not load its posts rather than
> showing an empty list. The City view reads `author_city`, which the view has
> carried since 0001.
>
> `0019_product_feedback.sql` **adds** `public.product_feedback`, the table behind
> the rail's private Feedback page. It is a new table only: no existing column,
> policy or row is touched. RLS lets a member insert and read only their own
> feedback (`author_id = auth.uid()`); there is no update or delete grant, and the
> operator reads the table with the service role or the SQL editor. Until it is
> applied, the Feedback form cannot insert and reports that the note did not send.
>
> `0028_post_images.sql` adds pictures to the feed. It creates the
> `public.post_images` table, the **private** `post-images` Storage bucket (2 MiB,
> JPEG/PNG/WebP) with the three `storage.objects` policies that confine writes
> to the uploader's own folder, and the `security definer` function
> `replace_post_images` that changes the set of pictures on a post in one call.
> It also **appends** `image_ids` and `image_paths` to `v_post_feed`, so the
> feed read model keeps its column order. It is additive and can be applied to a
> live project without downtime. Until it is applied, the feed draws no pictures,
> and a publish that carries a picture is refused with a message naming the
> migration — the composer never pretends a picture can be uploaded.
>
> `0031_remove_tech_catalogue.sql` removes the technology-only surface the
> product started with. It drops the tag columns (`tribes.tags`,
> `cowork_sessions.topic_tags`, `posts.topic_tags`, `tribe_projects.tech_tags`
> and `repo_url`), the professional profile columns (`primary_role`,
> `experience_level`, `github_url`, `portfolio_url`), the `skills` and
> `profile_skills` tables with the functions and triggers that served them, and
> the `v_post_topic_counts` view. It strips the retired interest and
> collaboration-goal values from stored rows before narrowing the two
> constraints, and re-declares `tribes_category_valid` unchanged so an older
> community keeps its stored category. Every read model that named a removed
> column is rebuilt `security_invoker` and re-granted to `authenticated` only —
> **no policy, privilege or grant is loosened**. Community categories are not
> rewritten. Apply it after `0030`; it drops before it creates, so run it once.
> Until it is applied, the application code expects columns the database still
> does not have and the affected screens report a read failure instead of
> inventing data.
>
> `0032_short_profile_address.sql` makes the username the profile address
> (`/<username>`) safe. It adds `public.is_reserved_username(text)` as the single
> database copy of the app's reserved route names, makes
> `public.username_available()` answer `false` for one, and re-declares
> `public.handle_new_user()` so a chosen name is refused and a derived OAuth name
> steps around the app's routes. It renames nobody: an account created before the
> wider list keeps its username and stays reachable at `/members/<username>`,
> which is still a real page. Apply it after `0031`; it only replaces two
> functions and adds one.

### Checking the grants landed

Run this once after `db push` to confirm the schema is correct end to end:

```sql
select
  table_name,
  grantee,
  string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
group by table_name, grantee
order by table_name, grantee;
```

Every table must be listed for `authenticated`, and **no** table may be listed
for `anon`. If `authenticated` is missing, apply
`supabase/migrations/0003_table_privileges.sql`.

To confirm `0006` landed as well, run this — it must answer `true` or `false`,
never an error:

```sql
select public.username_available('kareem_dev');
```

### When `db push` says a table already exists

`supabase db push` applies the migrations that are **not** in its ledger
(`supabase_migrations.schema_migrations`) and stops at the first failure. A
migration whose objects are already in the project — because it was pasted into
the SQL editor, or applied by an earlier attempt — therefore fails the push with
`42P07: relation "…" already exists` (or `42710` for an existing policy, `42P07`
for a view), and **every migration after it is skipped**.

Before recording anything, confirm the migration actually completed. For `0009`:

```sql
select
  to_regclass('public.follows') is not null as follows_table,
  (select count(*) from pg_policies
     where schemaname = 'public' and tablename = 'follows') as follows_policies,
  (select string_agg(privilege_type, ', ' order by privilege_type)
     from information_schema.role_table_grants
     where table_schema = 'public' and table_name = 'follows'
       and grantee = 'authenticated') as follows_authenticated_grants,
  to_regprocedure('public.is_following(uuid, uuid)') is not null as is_following_fn,
  to_regprocedure('public.follower_count(uuid)') is not null as follower_count_fn,
  to_regprocedure('public.following_count(uuid)') is not null as following_count_fn,
  (select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'v_profile_detail'
       and column_name in ('is_followed_by_viewer', 'follower_count', 'following_count'))
       as profile_follow_columns,
  (select count(*) from information_schema.columns
     where table_schema = 'public' and table_name = 'v_post_feed'
       and column_name = 'is_followed_author') as feed_follow_column;
```

`follows_table` true, `follows_policies` 2, `follows_authenticated_grants` exactly
`delete, insert` — **not null, and not just one of the two** — the three functions
true, `profile_follow_columns` 3 and `feed_follow_column` 1 means the whole file
landed — record it and push again (these need the `supabase link` from above):

```bash
npx supabase migration list --linked                          # Local vs Remote
npx supabase migration repair --status applied 0009 --linked  # record it, run nothing
npx supabase db push                                          # now starts at 0010
```

`migration list` shows a `Remote` column with an empty neighbour where the ledger
is behind — exactly the entry the push will try to run. `repair` only edits that
history; it never executes the file, which is the point: the objects are already
there. (`insert into supabase_migrations.schema_migrations (version, name) values
('0009', 'follows') on conflict (version) do nothing;` is what it does, and
`select version, name from supabase_migrations.schema_migrations order by version;`
lists the result, if the CLI is unavailable.)

If any of the eight answers is wrong, the file was interrupted partway. `0009` is
not idempotent — `create table`, `create policy` and `create index` all fail on a
second run — so the recovery depends on how far it got.

**The table exists and the policies are there, but the grants are not** (this is
the case that produces *You do not have permission to do that.* when a member
unfollows: the table, its policies and its helpers all landed, and the push
stopped before §8, so `authenticated` was never given `delete`). Only the guard
statements need to run, and they are safe to re-run:

```sql
alter table public.follows enable row level security;

drop policy if exists follows_insert_own on public.follows;
create policy follows_insert_own on public.follows
  for insert to authenticated
  with check (follower_id = auth.uid() and public.profile_is_readable(following_id));

drop policy if exists follows_delete_own on public.follows;
create policy follows_delete_own on public.follows
  for delete to authenticated
  using (follower_id = auth.uid());

grant insert, delete on public.follows to authenticated;
-- A DELETE filter reads the columns it compares, so `delete` alone is not
-- enough: without these, unfollowing fails with 42501 (0052).
grant select (follower_id, following_id) on public.follows to authenticated;
revoke all on public.follows from anon;
grant execute on function public.is_following(uuid, uuid) to authenticated;
grant execute on function public.follower_count(uuid) to authenticated;
grant execute on function public.following_count(uuid) to authenticated;
```

**Anything else missing** — the table, a policy, a function or a view column: a
follow edge is a relationship rather than authored content, and following has
never been live, so the cheapest recovery is to remove what the interrupted
attempt created and run the file again:

```sql
drop table if exists public.follows cascade;
```

`0009_follows.sql` then re-creates the table, its two policies, the three helpers
and both read models. Do not record it as applied until the query above is all
green. The same applies to `0010_notifications.sql` if it is ever applied by hand
— the ledger and the database have to agree, or the next push will try again.

The lesson generalises: **every table-privilege statement in these migrations sits
in the file's last section**, so a migration that stopped early is most likely
missing exactly its grants, and a missing grant is invisible to every check that
only asks whether a table, a policy or a function exists.

### When the Supabase check fails on `relation "profiles" already exists`

The Supabase GitHub integration reports a check named **Supabase Preview** on
every push. When it fails like this

```
ERROR: relation "profiles" already exists (SQLSTATE 42P07)
At statement: 5
```

the cause is **not** a broken migration. It is the integration's `migrate` step
starting at the beginning of `supabase/migrations/` against a database that
already has the schema.

`At statement: 5` is the fifth statement of `0001_initial_schema.sql`:

```sql
create extension if not exists pg_trgm with schema extensions;      -- 1
create or replace function public.set_updated_at() ... $$;         -- 2
comment on function public.set_updated_at() is '...';               -- 3
create or replace function public.slugify_username(raw text) ...;  -- 4
create table public.profiles ( ... );                               -- 5  <- fails
```

**Why it replays the whole history.** The `migrate` step applies every file in
`supabase/migrations/` that has **no row in
`supabase_migrations.schema_migrations`**, in filename order. That table is the
CLI's ledger of what has already been applied. Building the schema by pasting
the files into **SQL Studio** — the alternative to `db push` described above —
does not write to it, so the ledger can say "nothing has been applied" while
the database says "everything has been applied". The integration then believes
it is starting from an empty database, and the first `create table` it meets is
already there.

The failure is harmless to the database. The statements before it are all
idempotent — `create extension if not exists`, `create or replace function`,
`comment on function` — and the integration applies each migration file inside
a single transaction, so a failure rolls that file back. Nothing is written,
nothing is dropped and no row changes. The same is true of a `db push` that
stops there, because the four statements it already ran are the idempotent
ones.

**Confirm it before changing anything.** Run this in **SQL Editor**:

```sql
select version, name
  from supabase_migrations.schema_migrations
 order by version;

select to_regclass('public.profiles')       is not null as profiles_table,
       to_regclass('public.posts')          is not null as posts_table,
       to_regclass('public.tribes')         is not null as tribes_table,
       to_regclass('public.direct_messages') is not null as direct_messages_table;
```

The first query is the ledger, the second is the schema. If they disagree —
the ledger empty or missing the early versions while the tables are there —
that is the whole fault.

**Then reconcile the ledger.** Record the migrations that are already applied.
`repair` only edits the history table; it never executes a file:

```bash
npx supabase link --project-ref <project-ref>
npx supabase migration list --linked        # shows the gap
npx supabase migration repair --status applied 0001 --linked
# ...and once for each version whose objects are already in the database
```

The SQL equivalent, when the CLI is not available:

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('0001', 'initial_schema')
on conflict (version) do nothing;
```

Record only the versions whose objects are actually present. A version that is
recorded but was never applied is worse than one that is missing: the
integration will skip the file and the schema will stay behind.

Once the ledger agrees with the schema, the only genuinely pending file is the
one that has not been applied yet. Apply it deliberately, with the same
authorisation as any other change to the hosted project, and the check has
nothing left to do.

**Turn the integration off while you do this.** The Supabase GitHub App's
**Deploy to production** option applies new migrations to the production
database on every push to `main`. That contradicts the rule in `AGENTS.md` that
a migration is applied to a hosted project only with explicit authorisation.
Until the ledger is reconciled, turn it off in **Project Settings →
Integrations → GitHub Integration**, and turn it back on only if the project
wants the integration — rather than a person — to apply migrations to
production.

To make the check meaningful again without touching production, open a branch
and a pull request instead. The integration gives a pull request its own
preview branch, and a preview branch starts with **no schema at all**: Supabase
builds it from the migrations in this repository. The whole chain then applies
from `0001` upwards on an empty database, which is what the check is actually
for.

### Generating types

`src/types/database.types.ts` is committed and hand-maintained. Regenerate it with
`npm run db:types` after a schema change, then re-run `npm run verify`.

---

## 5. Auth configuration

In the Supabase dashboard, **Authentication → Providers → Email**:

* **Confirm email** — if you turn it on (the safer default), a new member must
  click the link in the confirmation e-mail before they can sign in. This requires
  working e-mail delivery.
* **E-mail rate limit** — the built-in Supabase mailer sends only a couple of
  messages per hour and is intended for testing. Configure custom SMTP before you
  invite real people; otherwise signups will fail with
  `over_email_send_rate_limit` once the hourly quota is used.
* **Redirect URLs** — add `http://localhost:3000/auth/callback` (and your
  production equivalent) to the allowed redirect list so password recovery and
  e-mail confirmation can return to the app. Google sign-in returns through the
  same route, so the same list covers it.

For local work the cheapest arrangement is **Confirm email off**: sign-up then
returns an active session immediately, the app sends the new member straight to
`/onboarding`, and no e-mail is spent at all. That matters while the built-in
mailer's couple of messages an hour are the only ones available — with
confirmation on, two test registrations exhaust the hour. Turn it back on (with
custom SMTP connected) before real people register.

To get into the app once, without changing any setting and without waiting for
the window: **Authentication → Users → Add user**, tick *Auto Confirm User*, then
sign in at `/login`. That account carries no chosen username, so the trigger
derives one from the e-mail prefix (`dili@example.org` → `dili`); the member can
change it afterwards in settings.

**Google sign-in is optional and off until you switch it on.** It needs
credentials that only the project owner has, so the app cannot do it for you and
nothing about it is stored in the repository (there is no client secret anywhere in
`NEXT_PUBLIC_*`; the whole exchange happens between Supabase and this app's
`/auth/callback` route). Three steps, in this order:

1. **Google Cloud Console → APIs & Services → OAuth consent screen.** Create an
   *External* consent screen, name the app and give it a support e-mail address.
   Add the `userinfo.email` and `userinfo.profile` scopes — they are what Supabase
   asks Google for. While the consent screen is still in *Testing*, add the Google
   accounts you will test with under *Test users*, or Google will refuse them.
2. **Credentials → Create credentials → OAuth client ID → Web application.** Under
   *Authorised redirect URIs* add Supabase's callback address — **not** this app's:

   ```
   https://<project-ref>.supabase.co/auth/v1/callback
   ```

   `<project-ref>` is the first label of `NEXT_PUBLIC_SUPABASE_URL`. Google hands
   the authorization code to that address; Supabase verifies it and then sends the
   member on to this app's `/auth/callback`. A mismatch here is what surfaces as
   *redirect_uri_mismatch* on Google's own error page.
3. Copy the **Client ID** and **Client secret** into the Supabase dashboard:
   **Authentication → Providers → Google**, then turn the provider on. Also make
   sure **Authentication → URL Configuration → Redirect URLs** contains this app's
   `/auth/callback` address (step 0 above): Supabase refuses to send a member to an
   address that is not on that list, and the app reports it as
   "the address it is asked to come back to is not on this project's allowed list".

The two lists are different on purpose and both must be right: Google allows
Supabase's address, Supabase allows this app's. If Google sign-in is used before
step 3, the sign-in page says the provider is not switched on rather than
pretending the click did something.

The auth flow implemented in the app:

| Flow | Route / action |
| --- | --- |
| Sign up | `/sign-up` → `signUpAction` |
| Sign in | `/login` → `signInAction` |
| Sign up / sign in with Google | `/sign-up`, `/login` → `signInWithGoogleAction` |
| Sign out | `signOutAction` (header menu) |
| Forgot password | `/forgot-password` → `forgotPasswordAction` |
| Set new password | `/reset-password` → `resetPasswordAction` |
| Code / link exchange | `GET /auth/callback` (email links **and** the Google return) |

---

## 6. Verifying a checkout

```bash
npm run verify       # db:validate -> lint -> typecheck -> test
```

`verify` runs, in order:

1. `npm run db:validate` — parse every SQL file with `libpg-query` (real Postgres
   grammar). Catches syntax errors in migrations. It also replays every
   `create or replace view` in file order and fails when a replacement reorders,
   renames or drops a column instead of only appending to the end: Postgres
   rejects that at apply time with `42P16`, halfway through the migration.
2. `npm run lint` — ESLint (`eslint .`; Next 16 removed `next lint`).
3. `npm run typecheck` — `next typegen && tsc --noEmit`, strict TypeScript.
4. `npm run test` — the Vitest unit and integration suites.

Optional quality passes:

```bash
npm run build        # production build (also catches Server/Client boundary mistakes)
npm run test:watch   # watch mode
npm run lint:fix     # autofix
```

`npm run e2e` is declared but the end-to-end specs are not written yet, and
Playwright is not installed — see [ARCHITECTURE.md](./ARCHITECTURE.md#testing).

---

## 7. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Every product page shows a "not connected to Supabase yet" notice | `.env.local` is missing or one of the two variables is empty. Restart `npm run dev` after editing it. |
| Sign-up is refused with the project's e-mail limit for the hour is used up (`over_email_send_rate_limit`) | The built-in Supabase mailer sends only a couple of messages per hour, and every confirmation or reset e-mail spends one. Wait for the window, configure custom SMTP (§5), or — for local work — turn **Confirm email** off in **Authentication → Providers → Email**, which makes sign-up return a session immediately and spend no e-mail. To get in *now* without changing anything: **Authentication → Users → Add user** with *Auto Confirm User* ticked, then sign in at `/login`. |
| `email_address_invalid` on signup | Supabase rejects some domains (for example `example.com`). Use a real, deliverable address. |
| `Blocked list needs a database update` | Migration `0002_safety_read_models.sql` has not been applied to that project. See §4. |
| The sign-up username field says "Usernames are not switched on for this database yet", or sign-up is refused with the same wording | Migration `0006_username_registration.sql` has not been applied, so `public.username_available()` does not exist (PostgREST reports `PGRST202`). Apply 0006. See §4. |
| `/feed` says "We could not load the feed" while everything else works | Migration `0004_post_feed.sql` has not been applied to that project, so `posts` and `v_post_feed` do not exist (PostgREST reports `PGRST205`/`PGRST202`). Apply 0004. See §4. |
| The tribe workspace tabs are missing, or the chat/projects/board report that they could not load | Migration `0007_tribe_workspace.sql` has not been applied, so `tribe_messages`, `tribe_projects`, `tribe_tasks` and their views do not exist (PostgREST reports `PGRST205`/`PGRST202`). The tribe page, the directory and the dashboard keep working. Apply 0007. See §4. |
| A profile shows `Following needs a database update`, or the Following feed view reports that it could not load | Migration `0009_follows.sql` has not been applied, so `public.follows` and the follow columns on `v_profile_detail`/`v_post_feed` do not exist (PostgREST reports `PGRST205`/`42703`). Every other page keeps working, and the profile deliberately renders no counts rather than zeroes. Apply 0009. See §4. |
| The bell shows no badge, and opening it says `Notifications need a database update` | Migration `0010_notifications.sql` has not been applied, so `public.notifications` and `v_notification_list` do not exist (PostgREST reports `PGRST205`/`42P01`). Every page keeps working, and the bell deliberately shows no count rather than a zero it cannot back up. Apply 0010. See §4. |
| `/friends` says it needs a database update, and a profile draws a follow button but no friend control | Migration `0011_friendship.sql` has not been applied, so `public.friendships` and `v_friend_list` do not exist and the friendship columns are missing from `v_profile_detail`/`v_post_feed`/`v_profile_discovery` (PostgREST reports `PGRST205`/`42P01`, and the read model reports no friendship column). Every other page keeps working: the profile draws no friend count rather than a zero, and no *Add friend* button that could only fail. Apply 0011. See §4. |
| A profile says `Favorite lists need a database update` instead of drawing its shelves | Migration `0013_profile_favorites.sql` has not been applied, so `public.profile_favorites` and `set_profile_favorites()` do not exist (PostgREST reports `PGRST205`/`42P01`, which the read maps to that notice). Every other page keeps working, and the interests shelf above it is unaffected. Apply 0013. See §4. |
| `/account/edit` says `The account editor needs a database update` | Migration `0014_profile_identity.sql` has not been applied, so `profiles` has no `occupation`, `birth_date`, `gender` or `country` column and the account editor's Save could not land. Every other page keeps working. Apply 0014. See §4. |
| A profile has no verification badge after admin approval | Apply migration `0037_profile_verification.sql`. Only an existing platform admin can call `admin_set_profile_verification(profile_id, true)`; members cannot edit the approval timestamp themselves. Platform-admin accounts are granted by a database operator as described in migration `0026`. |
| Saving interests fails with a `profiles_interests_valid` check violation, or creating a community fails with `tribes_category_valid` | Migration `0031_remove_tech_catalogue.sql` has not been applied, so the database still knows the older values (or still knows the technology group). Discovery keeps working (it falls back to the shared-goal signal and simply omits the shared-interest line), but the current catalogue cannot be stored. Apply the migrations through 0031. See §4. |
| **Google** sign-in is refused with *Google sign-in is not switched on for this project yet* | The Google provider is off in the Supabase project (or the client ID/secret are missing), so `signInWithOAuth` returns `Unsupported provider: provider is not enabled`. Section 5 has the three steps; the e-mail form keeps working meanwhile. |
| Google sends the member back to *Google would not return to this site: … not on this project's allowed list* | Two different lists have to agree, and one of them is not. Google's **Authorised redirect URIs** must contain `https://<project-ref>.supabase.co/auth/v1/callback` (Supabase's address, not this app's), and Supabase's **Authentication → URL Configuration → Redirect URLs** must contain this app's `/auth/callback` address for every origin (localhost, preview, production). See section 5. |
| Google's own screen says `redirect_uri_mismatch` | Same cause as the row above, but caught by Google before Supabase sees it: the address in the Google Cloud OAuth client does not match the project's Supabase callback exactly (scheme, host and `/auth/v1/callback` path all count). |
| A cancelled Google prompt shows an information notice, not an error | That is deliberate: `access_denied` means the member closed or refused the prompt, nothing was created and nothing was changed. They can retry or use the e-mail form. |
| A member who signed up with Google has a username like `dili` or `member-1a2b3c` | Google has no username to ask for, so `handle_new_user()` derives one from the address prefix (and appends a short suffix if it is taken). They can change it in **Settings → Profile**. Apply `0012_oauth_profile_names.sql` to get their real name as the display name; without it the display name is derived from the address too. |
| The chat says "Live updates unavailable — messages still send" | The Realtime publication does not include `tribe_messages`, or the browser client could not be created. Check `select pg_get_publication_tables('supabase_realtime');` — `0007` adds the table to that publication, guarded, so a project that renamed it keeps applying the file but never receives live inserts. Messages still send and the manual refresh still works. |
| `permission denied for table profiles` (or any table) in the server logs, while signed in | Migration `0003_table_privileges.sql` has not been applied, and the project does not have Supabase's default table grants. Apply 0003. See §4. |
| **Following** a member works but **unfollowing** is refused with *You do not have permission to do that.* | Two causes share the message. (1) `0009_follows.sql` stopped before its privilege block, so `authenticated` has no `delete`; or (2) `delete` is present but the role has no `select` on the columns the delete filters on. PostgreSQL requires SELECT on every column named in a `DELETE ... WHERE` (or `UPDATE ... WHERE`), so `grant insert, delete` alone leaves the filter unprivileged. Postgres reports `42501` and the app logs `[follows] delete failed: 42501`. Check both with `has_table_privilege('authenticated','public.follows','delete')` and `has_column_privilege('authenticated','public.follows','follower_id','select')`, then run the guard statements in §4 or apply `0052_engagement_delete_privileges.sql`. The same shape applies to any migration — the privilege block is always last — so check the grants in the §4 query before recording anything as applied. |
| **Unliking** a post or **removing a bookmark** is refused with *You do not have permission to do that.*, while liking works | `post_likes` / `post_bookmarks` have `insert, delete` for `authenticated` but no `select` on `post_id`/`user_id`; a delete filters on those columns, so PostgreSQL refuses the statement with `42501` before RLS even runs. Liking needs no filter and keeps working. Apply `0052_engagement_delete_privileges.sql` (three column-level grants; RLS still returns zero rows to any read because neither table has a SELECT policy). The server logs `[feed] like delete failed: 42501` or `[feed] bookmark delete failed: 42501`. |
| `supabase db push` fails with `42P07: relation "follows" already exists` (or the same for another object), and the migrations after it never ran | That migration's objects are already in the project — it was pasted into SQL Studio, or an earlier attempt committed part of it — but it is not in the CLI's ledger, so the push starts it again and stops. Confirm it completed, then `npx supabase migration repair --status applied 0009` and push again; see "When `db push` says a table already exists" in §4. |
| The **Supabase Preview** check on GitHub fails with `42P07: relation "profiles" already exists` at statement 5 | Not a broken migration: the integration's `migrate` step is replaying `0001_initial_schema.sql` from the start because the database already has the schema while `supabase_migrations.schema_migrations` does not record it. See "When the Supabase check fails on `relation "profiles" already exists`" in §4 for the read-only query that shows the disagreement and the `migration repair` that reconciles it. |
| The **Supabase Preview** check on GitHub fails on a migration that is not the first one | The same cause as the row above, one file further along: the ledger is missing that version and the objects are already in the database. Repair that version specifically — see the same §4 section. |
| `supabase start` asks for `config.toml` | Run `npx supabase init` once, as shown in §4. |
| Type errors after a schema change | Run `npm run db:types`, then `npm run typecheck`. |
