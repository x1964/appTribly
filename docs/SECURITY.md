# Tribly — Security model

This document describes how Tribly decides **who may do what**, why the design is
shaped this way, and what a reviewer should check before trusting it. It is meant
to be readable by someone who is not a Postgres expert.

---

## 1. The one rule

> The browser is never trusted. Every read and every write is authorized again by
> the database, using the identity in the caller's verified JWT.
>
> There is **no service-role key anywhere in the application.**

That single constraint drives the rest of this document.

---

## 2. Layers of enforcement

A request to a product page passes through four independent layers. Each one
repeats the decision the previous layer made, because each one can be reached
without the others.

| # | Layer | Location | Purpose |
| --- | --- | --- | --- |
| 1 | Routing boundary | `src/proxy.ts` | Optimistic bounce: unsigned visitors are sent to `/login`, signed-in members away from the auth pages. Convenience only. |
| 2 | Page boundary | `requireViewer()` in `src/features/auth/queries.ts` | Verifies the session on every protected page and returns `setup-required` / `unauthenticated` / `ready`. |
| 3 | Action boundary | Server Actions (`src/features/*/actions.ts`) | Re-verifies the viewer, validates input with Zod, and rejects anything the member may not do. |
| 4 | Database boundary | Row Level Security + `security definer` functions | The authority. Even a hand-crafted HTTP request using the publishable key is refused here. |

`src/proxy.ts` is explicitly **not** the authorization boundary. It runs on every
request and must stay cheap, so it only decides where to send someone. Claims from
a cookie are used for routing, never for access control. This is documented in the
file itself so nobody "optimizes" an authorization check into it.

---

## 3. Row Level Security

RLS is enabled on **every product table**. There are no permissive "allow
everything" policies, and no table is readable by the `anon` role.

```sql
alter table public.profiles          enable row level security;
alter table public.tribes            enable row level security;
alter table public.tribe_memberships enable row level security;
alter table public.cowork_sessions   enable row level security;
alter table public.session_participants  enable row level security;
alter table public.session_meeting_links enable row level security;
alter table public.user_blocks       enable row level security;
alter table public.user_reports      enable row level security;
alter table public.posts             enable row level security;
alter table public.post_likes        enable row level security;
alter table public.post_comments     enable row level security;
alter table public.post_bookmarks    enable row level security;
-- 0007, the tribe workspace
alter table public.tribe_messages    enable row level security;
alter table public.tribe_projects    enable row level security;
alter table public.tribe_tasks       enable row level security;
-- 0009, following
alter table public.follows           enable row level security;
-- 0010, notifications
alter table public.notifications     enable row level security;
-- 0011, friendship
alter table public.friendships       enable row level security;
-- 0024, the IRL line
alter table public.irl_queue_entries enable row level security;
-- 0034, the personality & interests assessment
alter table public.assessment_attempts enable row level security;
alter table public.assessment_responses enable row level security;
```

### Policy summary

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `profiles` | own row + non-private rows of people who have not blocked you (either way) | own row only; verification starts unset | own row only; `verified_at` changes are blocked except through the admin verification function | — (no policy) |
| `tribes` | public, or your own, or you are an active member, **or you have been invited** (so an invitee can open the page to answer) | `owner_id = auth.uid()` | owner only | owner only |
| `tribe_memberships` | own row, all rows if you moderate, or active rows of a public tribe | self-join a public tribe (`role = 'member'`, `status = 'active'`) or request a private one (`status = 'pending'`) — **invite-only tribes have no self-service path at all** | — (no policy) | own row, and never the owner's |
| `cowork_sessions` | scheduled/cancelled events per community visibility; `pending` rows only to their host, platform admins and the owning community's managers (0072) | `host_id = auth.uid()`; `status` is not insertable and only a trigger-guarded `-> 'cancelled'` update is allowed — publishing is `admin_review_session()` only | host only, minus `host_id`/`status` transitions the trigger refuses | host only |
| `session_participants` | yourself, the host, or a fellow participant | — (revoked) | — (revoked) | — (revoked) |
| `session_meeting_links` | host or joined participant | host only | host only | host only |
| `posts` | the author's profile is readable (which already excludes private profiles and either direction of a block) and, when attributed to a tribe, the viewer can see that tribe | `author_id = auth.uid()`, and the tribe is one the author belongs to | author only | author only |
| `post_likes` | — (no policy) | own row, and only on a visible post | — | own row |
| `post_comments` | the parent post is visible | own row, and only on a visible post | — (no policy) | own row |
| `post_bookmarks` | — (no policy) | own row, and only on a visible post | — | own row |
| `follows` | — (no policy) | own edge, and only towards a member whose profile is readable — which already excludes a private profile and either direction of a block | — (no policy) | own edge |
| `notifications` | your own inbox (`recipient_id = auth.uid()`) | — (no policy: the only writer is the `security definer` helper the 0010 triggers call) | your own rows, and through a **column-level grant `read_at` only**, so the kind, actor, subject and recipient cannot be rewritten | — (no policy) |
| `friendships` | the rows you are part of (`requester_id = auth.uid() or addressee_id = auth.uid()`) — so "are those two friends?" is not a question anybody can ask about somebody else | — (no policy: the four `security definer` functions in 0011 are the only writers) | — (no policy: `pending` → `accepted` happens inside `respond_friend_request` / `send_friend_request`, so a member cannot write consent for the other one) | — (no policy: deleting a request or a friendship is `respond_friend_request`, `cancel_friend_request` or `remove_friend`) |
| `irl_queue_entries` | **own row only** (`user_id = auth.uid()`) | own row only | own row only, and the policy re-checks `user_id = auth.uid()`, so a row cannot be reassigned | own row only |
| `user_blocks` | rows you are part of | `blocker_id = auth.uid()` | — | your own blocks |
| `user_reports` | your own reports | `reporter_id = auth.uid()` | — (revoked) | — (revoked) |
| `tribe_messages` | active members of the tribe | own row, and only as an active member | — (revoked; append-only) | own message, or any message if you moderate |
| `tribe_projects` | active members of the tribe | own row (`created_by = auth.uid()`), only as an active member, and only with an owner who is one | the project's owner, the member who added it, or a moderator — through **column-level grants**, so `tribe_id`/`created_by` cannot be rewritten | the same three |
| `tribe_tasks` | active members of the tribe | own row (`created_by = auth.uid()`), only as an active member | any active member (a shared board, so moving somebody's task is the point) — `tribe_id`/`created_by` are not writable | the member who added it, or a moderator |
| `assessment_attempts` | **own rows only** (`user_id = auth.uid()`) | — (no policy, no grant: the five definer functions are the write path) | — (no policy, no grant) | — (no policy, no grant) |
| `assessment_responses` | only rows belonging to one of the caller's own attempts | — (no policy, no grant) | — (no policy, no grant) | — (no policy, no grant) |

Four deliberate omissions are worth calling out:

* **Profile verification is administrator-owned.** Migration `0037` adds
  `profiles.verified_at`, initially null, and a trigger rejects member inserts
  or updates that try to change it. `admin_search_profiles()` and
  `admin_set_profile_verification()` both require an existing platform admin;
  the write function refuses self-verification and supports revocation. The
  profile view exposes only a boolean derived from that timestamp; the
  timestamp is not editable profile data. Platform-admin membership itself
  remains operator-granted by `0026`.
* **The admin audit trail is write-once.** Migration `0041` adds
  `admin_actions`, enabled with RLS and with every privilege revoked from `anon`
  and `authenticated`: there is no member policy at all, so only the definer
  functions (`admin_set_report_status`, `admin_issue_member_warning`,
  `admin_set_profile_verification`, `admin_set_feedback_reviewed`) can append an
  entry, and only `admin_action_log()` can read one back. There is no update or
  delete path in the application, so history cannot be edited from the console.
* **A missing migration never becomes a permission error.** `classifyAdminRpcError()`
  separates four outcomes of an admin read: `42501`/`NOT_AUTHORIZED` (the caller
  is not an admin), `PGRST202` (the function is absent), `42P01`/`42703`/`42883`
  (the function exists, but a table, column or helper it reads does not) and a
  genuine failure. The last two only ever fall back to the 0026 read models and
  log the real cause; neither widens access. `0043` repairs the one gap that
  produced `42P01` in the field (`public.member_warnings`, created by 0027, which
  a hosted database can skip) and is idempotent. The console's fallback keeps
  unavailable numbers `null` rather than printing zero, and the notice names the
  cause instead of blaming a migration that is already applied.
* **No UPDATE policy on `tribe_memberships`.** Role and status changes cannot be
  written directly, so a member can never promote themselves to moderator. They go
  through `set_tribe_member_role()` / `approve_tribe_membership()` /
  `transfer_tribe_ownership()`, each of which re-derives the caller and re-checks
  the caller's role.
* **No DELETE policy on `profiles`.** Accounts are removed by the operator, so
  content ownership can be handled deliberately instead of cascading by accident.
* **No SELECT policy on `post_likes`.** A like is only ever read through
  `post_is_liked_by()` (one row, for the caller) or `post_like_count()` (a count),
  so the table is never exposed in bulk and no "who liked what" list can leak.
  `follows` (0009) follows the same rule for the same reason: its whole read
  surface is `is_following()`, `follower_count()` and `following_count()`, so
  there is no "who follows whom" list to leak either.
* **No SELECT policy on `post_bookmarks`, and no UPDATE policy on
  `post_comments`.** A bookmark is private to its owner by construction, and a
  comment can be deleted by its author but not rewritten. There is also no
  moderation override anywhere in the feed: a tribe moderator cannot delete
  another member's post, because no policy grants it.
* **No UPDATE privilege on `tribe_messages`.** The chat is append-only, so there is
  no way to rewrite what somebody said — not by the author and not by a moderator.
  Deleting is allowed instead, and a deleted message is gone rather than edited.

### Personality & interests assessment (migration 0034)

The assessment is private by construction. Both tables are readable only by the
member they belong to, and there is no public summary or profile field to publish.
`assessment_attempts.user_id` is never accepted from a request: the five
`security definer` functions take an attempt id and the answer payload, call
`auth.uid()`, and refuse an attempt owned by somebody else (`ASSESSMENT_NOT_FOUND`).

* **No direct write path.** The tables have no INSERT/UPDATE/DELETE policy and
  `authenticated` has no write grant; only `SELECT` is granted. The internal
  replace helper is revoked from `public`, `anon` and `authenticated`.
* **Completion is transactional and idempotent.** `complete_assessment_attempt`
  locks the attempt, stores the submitted payload, checks the seven required
  answers, then supersedes the previous completed attempt and marks this one
  complete. A repeated call raises `ASSESSMENT_ALREADY_COMPLETED`, and the partial
  unique indexes make a second open or second current result impossible.
* **Answers never become profile data.** `profiles.interests` is still written
  only by `saveInterestsAction`; the assessment reads those interests as a
  convenience prefill, and nothing from the assessment is copied back.
* **Server-side validation.** The Zod schema rejects unknown question ids,
  unknown or over-limit options, duplicate answers, free text outside the note
  and an incomplete final payload. The migration repeats the security-relevant
  minima for a direct RPC call.
* **Recommendations are not an authorization boundary.** Community suggestions
  rank only rows the viewer can already read through `v_tribe_listing`; the
  matcher cannot reveal a private community.

RLS has no automated regression test. The static test in
`tests/unit/assessment-db.test.ts` reads the migration to prove the policies,
grants and required ids have not drifted, but only a real Postgres instance can
prove the policies behave as written.

### The tribe workspace (migration 0007)

The workspace is the part of the product where members act on each other's rows, so
it is worth reading the rules in order.

**Invitations are rows, and the only way in to an invite-only tribe.** A moderator
calls `invite_tribe_member(p_tribe_id, p_username)`; the function re-derives the
caller, checks they moderate, resolves the username itself, refuses anybody who is
already a member (or is the owner), and inserts a `status = 'invited'` row with
`invited_by = auth.uid()`. Nothing about the invitee is taken from the request
beyond the name they typed. The invitee answers with
`respond_tribe_invitation(p_tribe_id, p_accept)`, which only ever touches
`auth.uid()`'s own row — so a tampered form cannot accept somebody else's
invitation. Declining deletes the row and records nothing about why.

`tribe_memberships_insert_self` asks `tribe_visibility(tribe)` first: `public`
self-joins, `private` files a request, and `invite_only` has **no** self-service
branch at all. A crafted `INSERT` into an invite-only tribe fails the policy, not
the form.

`tribes_select_visible` additionally admits a member who has an invitation to the
tribe — that is what lets them open the page and answer it. It grants sight of the
*tribe row*, and nothing else: every content policy (`tribe_messages_select_member`
and friends) still requires an **active** membership, so an invitee sees the name,
the description and the category, and no message, project, task or member list.

**Removing a member takes effect immediately.** There is no token, cache or
session copy of a membership: every read re-evaluates `is_active_tribe_member()`
against `tribe_memberships` at query time. A removed member's next query returns
nothing, including the chat backlog — the page they already have open keeps what
was rendered, and Realtime stops delivering because the policy stops matching.

**The chat is one write path in, one delete path out.** `tribe_messages` has an
`INSERT` policy (an active member, as themselves) and two `DELETE` policies (your
own message, or any message if you moderate). `UPDATE` is not only policyless but
**privilege-less**: `revoke update on public.tribe_messages from authenticated`, so
even a future policy could not enable editing by accident. A per-member rate-limit
trigger (`tribe_messages_enforce_rate_limit`) caps how fast a member can post.

**Projects and tasks use column-level grants, not just policies.** Both tables
revoke blanket `UPDATE` and grant it per column:

```sql
grant update (title, summary, status, repo_url, tech_tags, owner_id)
  on public.tribe_projects to authenticated;
grant update (title, details, status, assignee_id, project_id, due_on)
  on public.tribe_tasks to authenticated;
```

`tribe_id` and `created_by` are simply not updateable, so no `PATCH` can move a
row into another tribe or rewrite who created it — which is what makes it safe for
`tribe_tasks_update_member` to let *any* active member move a task: they can change
what the task says and who owns it, never whose tribe it is in.

Two invariants cannot be expressed as a policy or a foreign key, so they are
`security definer` triggers that raise a named exception:

| Invariant | Trigger | Exception |
| --- | --- | --- |
| A project's owner must be an active member of the project's tribe | `tribe_projects_validate_owner` | `PROJECT_OWNER_NOT_MEMBER` |
| A task's project must belong to the task's tribe, and its assignee must be an active member of it | `tribe_tasks_validate_references` | `TASK_PROJECT_MISMATCH`, `TASK_ASSIGNEE_NOT_MEMBER` |

The names are what the application switches on (`matchNamedError()` in
`src/lib/errors.ts`), never the English text, so the message can be reworded
without breaking a check.

**Realtime is a read path.** The subscription in `src/lib/supabase/browser.ts`
carries the member's own JWT, so Postgres decides what to broadcast exactly as it
decides what a `SELECT` returns. A member who is removed stops receiving rows.
There is no topic or channel to authorize separately, and no service-role key
anywhere in the flow.

### Circles (migrations 0020 and 0022)

A circle began as a private grouping only its owner could read. `0022` makes it a
shared space for its members: they can read the circle, its roster, its chat and
its album. The membership row is still the only permission, and it is still not
writable directly — `public.circles` and `public.circle_members` have **no**
INSERT, UPDATE or DELETE policy and no write privilege. Every membership move is
one `security definer` function that starts from `auth.uid()` and takes no actor
argument:

| Move | Function | What the database re-checks |
| --- | --- | --- |
| Create | `create_circle(p_name, p_description, p_color, p_icon, p_member_ids)` | The caller exists; the name/colour/symbol are valid; every other member is an **accepted friend at this moment**; the owner is inserted first and counts towards the 24-member cap. |
| Edit | `update_circle(p_circle, p_name, p_description, p_color, p_icon)` | The caller owns the circle. A member who crafts the owner's form matches no row. |
| Remove somebody | `remove_circle_member(p_circle, p_member)` | The caller owns the circle, and the target is a member who is not the owner. |
| Leave | `leave_circle(p_circle)` | The caller is a member and is **not** the owner (`CIRCLE_OWNER_CANNOT_LEAVE`). |
| Delete | `delete_circle(p_circle)` | `where id = p_circle and owner_id = auth.uid()` — somebody else's id matches no row. |

**The invite link is a bearer token, and it is treated as one.** `0022` adds
`circle_share_links`, one row per circle, with a 32-hex token and a format
`check`. Only the owner can select it — `0048` enabled RLS on the table, without
which the owner-only policy existed but was inert and the `SELECT` grant exposed
every token; minting (`circle_share_token`) and
replacing (`rotate_circle_share_token`) are definer functions that re-check
ownership. The join itself never goes through a policy:

* `circle_preview_by_token(token)` is `stable` and `security definer`, and returns
  only the name, line, colour, symbol and a readable member count. It deliberately
  returns **no owner identity and no roster**, so possessing a link is not a way to
  enumerate a circle's members.
* `join_circle_by_token(token)` derives the joiner from `auth.uid()`, refuses an
  unknown or retired token (`CIRCLE_LINK_INVALID`), refuses a circle already at
  24 members (`CIRCLE_MEMBERS_LIMIT`), and inserts idempotently (`on conflict do
  nothing`). There is no member argument anywhere in the function, so nobody can
  add somebody else by proxy.
* Rotating the token updates the row, so the previously shared link stops
  resolving immediately. A link that has leaked is handled by rotation, not by a
  delete-and-recreate.
* Only a signed-in member can redeem it: the proxy sends an unsigned visitor to
  `/login?next=…`, and the function itself refuses a null `auth.uid()`.
  Link-joining writes **no notification** — the joiner performed the act, there is
  no inviter to tell. The one `circle_invitation` notification is written by a
  trigger only when an owner adds an accepted friend at creation; it skips the
  owner's own row and a self-join.

**The chat is append-only, with one heart per member per message.**

* `circle_messages` has an INSERT policy that requires an active membership and
  `author_id = auth.uid()`, and DELETE policies for the author or the circle's
  owner. UPDATE is both policyless and **privilege-less**
  (`revoke update … from authenticated`), so a message cannot be rewritten. A
  per-member rate-limit trigger (`enforce_circle_message_rate_limit`) is shared
  with the other conversation tables' pattern.
* `circle_message_reactions` is keyed on `(message_id, member_id)`: a member may
  insert or delete only their own heart, and the insert policy also checks that
  the message's circle is one they belong to. The count in
  `v_circle_message_list` is therefore the number of real rows, never a cached
  number the client supplied.
* `v_circle_message_list` and `v_circle_album_item_list` are `security_invoker`,
  so RLS applies to them exactly as to the tables. `circle_streak` is
  `security invoker` on purpose: a non-member gets zero rather than a count they
  are not allowed to know.

**The album bucket is private end to end.** `circle-album` has `public = false`,
an 8 MiB limit and a JPEG/PNG/WebP allow-list. No public URL is ever stored: the
row holds a relative object path, and the page mints a short-lived signed URL on
the server for the member reading it. The three `storage.objects` policies ask
`is_circle_member(circle_id_from_object_path(name), auth.uid())`, and the insert
policy additionally requires the second folder to be the caller's own id, so a
member of circle A cannot write under circle B or under another member's folder.
Delete is allowed to the uploader or the circle's owner. `is_circle_member` is
itself a `security definer` helper only because a policy on `circle_members`
cannot safely reference `circle_members`; it returns one boolean about the caller
and nothing else.

**Removal takes effect on the next query.** No membership is copied into a token,
a cache or a page. A removed or departed member's next read of the circle, chat,
roster, album or storage object is filtered out by the same policies; Realtime
stops delivering because the policy stops matching. The page they already have
open keeps only what was rendered.

> `0022_circles_workspace.sql` is **not applied to the hosted project yet**. The
> policies and functions above are authored and validated, not live; see
> `docs/SETUP.md` for applying migrations.

### Following (migration 0009)

Following is the product's first relationship between two members, so the rule is
worth stating plainly: **a follow is not a permission**. It grants the follower
nothing they could not already read, and it is not a subscription to a person's
content — every post in the feed still comes from `v_post_feed`, which
`posts_select_visible` filters by the author's profile privacy, the tribe's
visibility and both directions of a block. Following somebody whose posts you may
not read changes nothing.

The write side is two policies and one constraint:

* `follows_insert_own` requires `follower_id = auth.uid()` **and**
  `public.profile_is_readable(following_id)`. That second half is doing real
  work: it refuses a private profile, a member on either side of a block and a
  signed-out caller, so a follow cannot be used to reach past a block or to probe
  whether a private account exists.
* `follows_delete_own` removes only the caller's own edge. There is no UPDATE
  policy — an edge is either there or it is not — and no path that lets one member
  delete another member's follow.
* `follows_not_self` is a `check` constraint rather than a policy, so a
  self-follow is refused even for a hand-crafted request. It is also why no
  follow edge can ever point at the caller.

**Blocking somebody does not delete the edge, and does not need to.** The follow
row goes inert the moment the block exists: `posts_select_visible` already hides
the blocked author's posts, so nothing they wrote can reach the blocker through
Global, Friends or any other feed view, and no policy exposes the row, so nothing
can confirm the follow is still there. Deleting it instead would need a `security definer`
function on the block path; leaving it means that unblocking restores the
relationship the member had chosen rather than silently deleting it. That is a
product decision, not an oversight.

**The read side is three definer helpers.** `is_following(p_follower,
p_following)`, `follower_count(p_member)` and `following_count(p_member)` each
answer one narrow question and return no row. `is_following` refuses a
`p_follower` that is not `auth.uid()` (`0048`), so it answers "does the caller
follow them?" rather than "do these two follow each other?". It is what puts
`is_followed_author` on `v_post_feed` and `is_followed_by_viewer` on
`v_profile_detail` — both derived from `auth.uid()` inside the view, so the
viewer's id is never sent from the application. The counts are counts of stored
edges, exactly like `post_like_count`, and no list sits behind them: the two
numbers and one yes/no answer are the entire read surface of the table.

### Friendship (migration 0011)

Following already made the point that a relationship is **not a permission**.
Friendship is the one relationship in Tribly that *is* one, and only because both
members agree to it — so it is the only place where the database has to hold a
consent of one member that was given in answer to the other. That is why
`public.friendships` has **no write policy at all**.

* A direct `insert` could write `status = 'accepted'`, which is one member
  forging the other member's consent. So there is no INSERT, UPDATE or DELETE
  policy on the table: the four functions in `0011` are the only writers, and
  `create_notification` (0010) is the same shape.
* `friendships_select_involved` returns the rows the caller is part of and
  nothing else. "Are those two friends?" is therefore not a question anybody can
  ask about two other members — `friendship_status(p_viewer, p_member)` returns
  `'none'` unless `p_viewer = auth.uid()`, which is the same principle as
  `is_following` answering for one pair only.
* The pair index over `least(...)`/`greatest(...)` is a security control as well
  as a data-integrity one: it is what makes a duplicate request impossible *in
  either direction*, so a member cannot end up with two contradictory rows about
  the same pair, one of which says `accepted`.

**Every function re-derives the caller.** `send_friend_request`,
`respond_friend_request`, `cancel_friend_request` and `remove_friend` take a
member id and nothing else — no actor argument exists to tamper with — and each
one starts from `auth.uid()`, locks the row it is about to change with
`for update`, and re-checks that the caller is the side of the row that is
allowed to make that particular move. `respond_friend_request` reaches its
`update`/`delete` only for a row whose `addressee_id` is the caller, so a member
cannot accept a request addressed to somebody else, and cannot answer a request
they sent. `remove_friend` matches an `accepted` row from either side, because
either friend may end it.

**Asking is not a way around privacy.** `send_friend_request` goes through the
same `profile_is_readable` gate a follow does, so a request to a private profile,
to somebody on either side of a block, or to a member who does not exist is
refused. `0011` then extends `profile_is_readable` by exactly two clauses, and
both are narrow by design:

* an **accepted** friendship makes each member readable to the other — that is
  what accepting means, and it is the only way a private member can have a
  friend;
* a **pending** request makes the *requester* readable to the **addressee**, and
  to nobody else. Without it the person asked cannot see who is asking, and
  cannot answer. It deliberately does not work the other way: asking to be
  somebody's friend must never be a way of reading their private profile.

A block still wins over both, in either direction, and it is checked first.

**The status is derived once.** `public.friendship_status(p_viewer, p_member)`
returns `none`, `pending_outgoing`, `pending_incoming` or `friends`, and every
surface reads it from a view column rather than deciding for itself: the profile
page and the discovery card from `v_profile_detail` / `v_profile_discovery`, a
post's author menu from `v_post_feed`, and `/friends` from `v_friend_list`. So
there is one answer about a pair, not four, and no interface can hold an opinion
the database would refuse.

**`v_friend_list` is caller-scoped twice.** Its rows come from RLS on
`public.friendships` (only the caller's own friendships), and every derived
column is computed with `auth.uid()`. It never returns a friendship the caller is
not part of, so it is not a way to enumerate a member's friends — and the only
thing a third member can read about somebody's friendships is
`friend_count(p_member)`, a number.

Two consequences are deliberate and worth stating:

* **A private member who received a request is readable to the requester only
  while the row is pending and only for the addressee**, so a request does not
  leak a private profile.
* **A decline leaves no row.** So there is no `declined` state to read back, and
  a member cannot tell "they declined" from "they never answered" — which also
  means a declined request may be sent again. The mitigation is the 0010
  de-duplication (one unread notification per actor and kind) plus blocking,
  which is the real answer to a member who keeps asking. This is a recorded gap,
  not an accident: a `declined` status would have to be readable by the person
  who was declined, and that is a worse disclosure than the one it prevents.

### The IRL line (migration 0024)

The line stores the coarsest place a member is asked to share — a city, a list of
**areas** from the product's fixed list, and the days/times they are free. It never
stores a street address, an exact location, a phone number or a message.

* **One row per member.** `irl_queue_entries.user_id` is the primary key, and all
  four policies require `user_id = auth.uid()`. A member cannot list the queue,
  read somebody else's plan, or move their row onto another member.
* **A write is a plain RLS write.** `joinIrlLineAction` upserts
  `{ user_id: caller, ... }` with the cookie-bound client; the insert and update
  policies check the same identity again. `leaveIrlLineAction` deletes only
  `user_id = caller`. There is no actor parameter a caller could change.
* **Counts identify nobody.** `irl_activity_waiting_counts` and
  `irl_day_waiting_counts` are aggregate, exclude the caller
  (`user_id is distinct from auth.uid()`), ignore expired rows and return only
  `(activity|day, count)`.
* **The one cross-member read is narrow.** `irl_line_matches()` is
  `security definer` with `search_path = ''` and requires the caller to have a
  live row. It returns only the fields the waiting screen draws (username,
  display name, avatar path, the shared areas/days/times and waiting time),
  excludes `profile_visibility = 'private'`, excludes either direction of a block
  through `blocks_exist_between()`, excludes the caller, and caps the result at
  24. It never returns a member's full area, day or time list beyond the overlap
  the caller already holds.
* **Privileges.** `anon` has no table privilege and no `execute` on any of the
  three functions; `execute` is granted to `authenticated` only. The trigger
  helper is revoked from both.
* **No history.** Expired rows stop matching and are treated as absent; leaving
  deletes the row rather than marking it `left`. The `status` column exists for
  future matching work, not as an archive of where a member was willing to meet.

All of this was reviewed in the SQL and in the hand-written types, but **has not
been executed against Postgres in this checkout**: 0024 is unapplied and the RLS
suite is still manual. The Vitest tests cover the pure rules and schemas, not the
policies.

### Meetups and the line (migration 0049)

A line and a meetup are two different things — availability versus a scheduled
event with a host, an instant, a public place and seats — so 0049 does **not**
copy a line into `cowork_sessions`. It adds one deliberate cross-member read and
closes two authorization gaps found while reviewing the same surface.

* **`irl_city_lines(city, activity, limit)`** is `security definer` with
  `search_path = ''`. The queue table is owner-only under RLS (0024), so this is
  the only way another member's line can reach the Meetups surfaces. It returns
  the same identity and availability fields the feed already shows and nothing
  else: no exact location, no contact details, no seat count. It filters to
  `status = 'waiting'` and `expires_at > now()`, excludes the caller, excludes
  `profile_visibility = 'private'`, excludes either direction of
  `blocks_exist_between()`, and clamps `p_limit` to 1–24 inside the function so a
  caller cannot ask for the whole table. `count(*) over ()` supplies the real
  total, so a header never counts what happened to fit on the page.
* **The two seat writes now ask whether the caller may see the community.**
  0044 restricted `select` on `cowork_sessions`, but `join_cowork_session()` and
  `set_session_interest()` kept running as definer functions without the same
  question. Knowing a uuid was enough to take a seat in a password community's
  meetup and then read its participant list. Both now check
  `tribe_viewable_by(community_id, caller)` and answer `SESSION_NOT_FOUND` — the
  same answer as a missing row, so the response cannot confirm that the meetup
  exists.
* **Hosting has a database-backed abuse limit.** `cowork_sessions_host_rate`
  runs before insert and refuses more than 3 meetups per host in 10 minutes or
  12 in 24 hours (`HOSTING_TOO_FAST`, `HOSTING_TOO_MANY`). It counts
  `created_at`, which the row cannot backdate, and is scoped to `new.host_id`, so
  one member cannot consume anybody else's allowance. It lives in a trigger
  rather than an in-memory limiter because an instance-local counter would not
  survive a direct API call or a second deployment instance.
* **Nothing new is writable.** 0049 adds no policy, no table and no write
  privilege; it only re-creates two functions and adds one partial index
  (`irl_queue_entries_live_city_idx`, live rows only).

Like 0024, this is a SQL review, not an executed proof. **0049 is not applied to
the hosted project in this checkout**; until it is, `getCityLiveLines()` reports
the RPC as unsupported and the Meetups surfaces draw no live-line section rather
than an incorrect one.

### Public platform size (migration 0050)

The landing page prints one number: how many people have completed their profile.
It is not a table read and not a client-computed figure.

* **`platform_member_count()`** is `security definer` with `search_path = ''`,
  `stable`, takes no arguments and returns one `bigint`. It counts
  `public.profiles` rows with `onboarding_completed_at is not null` — the column
  `saveProfileAction` writes only when the onboarding checklist is complete. The
  UI copy says exactly that ("set up their profile"), not "registered accounts".
* **It returns an aggregate, never a row.** An anonymous visitor can call it
  (`grant execute … to anon, authenticated`; revoked from `public`) without
  gaining any `select` privilege on `profiles`, and no policy is added or
  widened. The count includes private and unlisted profiles because it is a
  platform total; it is not broken down by visibility, and nothing about an
  individual profile is derivable from it.
* **There is no write path.** The function only selects; no table, column or
  policy is created. A browser cannot change the number, and the page never sends
  one.

`0050` is authored and passes `npm run db:validate`. It is already present on the
hosted project this checkout talks to (the anonymous RPC returned a real count at
runtime); a fresh deployment must apply it. Without it, the hero omits the line
rather than printing a placeholder or a zero.

### The home page's waiting counts (migration 0051)

The home page's IRL card draws one "N people waiting" number for the
spotlighted activity. A headline number that opens a list of named people is a
privacy claim, so the count has to mean the same thing as the list. It did not: `irl_activity_waiting_counts()` and
`irl_day_waiting_counts()` (0024) counted **every** live queue row in the city,
including `private` profiles, members the viewer blocked (or who blocked the
viewer) and queue rows with no profile. On the hub that was a small over-count
under a picture; as the primary number on Home it would both be wrong and hint
that hidden members exist.

* **`irl_discoverable_waiting_counts(city)`** is `security definer`, `stable`,
  with `search_path = ''`. It returns one aggregate per activity — never a row,
  never an identity — and applies the eligibility of `irl_city_lines()` (0049):
  `status = 'waiting'`, `expires_at > now()`, `user_id is distinct from
  auth.uid()`, `profile_visibility in ('public', 'unlisted')`, no
  `blocks_exist_between()` in either direction, and an inner join on `profiles`
  so an orphan queue row is not a discoverable person.
* **`auth.uid() is not null`** is defence in depth. `EXECUTE` is revoked from
  `public` and `anon` and granted to `authenticated` only, so an anonymous caller
  cannot ask how many people are waiting anywhere.
* **The two older counts are re-created with the same filters**, under their
  original names and signatures. Leaving them wider would have let the hub and
  the activity screen print a larger number than the list they open, which is the
  same leak in a second place.
* **Nothing new is writable.** 0051 adds no table, column, policy or grant on
  member data; it replaces three read-only functions. The queue table stays
  owner-only under RLS (0024), so the browser still cannot read the queue and
  cannot compute the count itself — the number arrives as a server-side
  aggregate.
* **The one-tap `Interested` writes what the full form writes.** The card's
  action is a Server Action calling the same `irl_queue_entries` upsert as
  `joinIrlLineAction` (`user_id` from `auth.uid()`, `onConflict: "user_id"`), so
  the 0024 insert/update policies still decide whether it may run. The client
  posts only the city and activity it was already showing; days, times and areas
  are derived on the server, so a crafted request cannot ask for a row it could
  not have created through the form. There is no delete path on the card: leaving
  stays the existing `leaveIrlLineAction` on the plan screen, so a second tap on
  Interested cannot cancel the place the first tap took.
* **City is a filter, not a caller-supplied scope escape.** The parameter is
  compared to `irl_queue_entries.city` with `lower(btrim(...))`; passing another
  city returns that city's aggregate, which the hub already shows to any
  signed-in member. It cannot be used to read rows.

Like the other SQL notes here, this started as a review of the statements; the
filters were then checked against the hosted database in a rolled-back
transaction. Signing in as one real queue owner: the caller's own activity was
absent from the aggregate, the aggregate equalled `irl_city_lines()` exactly, and
a temporarily-private profile or an inserted block row reduced both to zero
before `ROLLBACK`. **0051's objects are present on the hosted project** (the
anonymous probe answers `42501`), but the migration is not in
`supabase_migrations.schema_migrations`, which still ends at `0019`. A fresh
deployment must apply it; the history drift is recorded in
`docs/ARCHITECTURE.md`.

### Profile favourites (migrations 0013, 0038)

A favourite list is **member-written content on a profile**, which puts it on the
other side of the line from a follow or a friendship: the member is writing about
themselves, not consenting to somebody else. So it needs no consent model — but it
does need the same write discipline as `friendships`, because the table is
attacker-reachable through PostgREST and a direct write could target another
member's profile row.

* `public.profile_favorites` has an INSERT, UPDATE and DELETE policy: none. It has
  no write privilege either. The only writer is
  `public.set_profile_favorites(p_kind text, p_items jsonb)`, a
  `security definer` function that starts from `auth.uid()` and replaces one
  shelf for that caller. There is no argument naming the owner, so there is
  nothing to tamper with: the profile written is always the caller's own.
* It sets `search_path = ''` and schema-qualifies every identifier, like every
  other definer function in the schema.
* **Reads are the profile's reads.** The one SELECT policy is
  `using (public.profile_is_readable(profile_id))` — the same predicate that
  guards `profiles`. A private profile's lists are readable to the member, to an
  accepted friend and to a pending requester, and to nobody else; a block wins
  over all of it, in either direction, because it is checked inside that
  predicate. The feature deliberately does not restate visibility, so it cannot
  drift from the profile it belongs to.
* **The cap and the shape are the database's.** `position` is unique per
  `(profile_id, kind)` and bounded to 0–9, and `profile_favorites_shape_valid`
  pins which columns each `kind` may fill — so a crafted RPC call cannot store a
  channel with an end year, a film with an author, or an eleventh entry, even
  though the Zod schema also refuses them. The schema is the good error message;
  the constraint is what makes it true.
* **Catalogue identity is optional and constrained (0038).** A row may carry
  `provider`, `provider_id`, `image_url` and `external_url`. The provider must be
  the one that fills that kind (`google_books`→book, `youtube`→channel,
  `tmdb`→movie/show), the provider and its id are present or absent together, and
  both URLs must start with `https:`. A partial unique index refuses the same
  provider row twice in one list. A row written by hand has none of the four and
  is drawn as a typographic tile; no cover is invented for it.
* **One shelf per call.** The function deletes and re-inserts the rows of a single
  `kind` inside one transaction, so a save can neither leave a half-written shelf
  nor touch the other three.

### Favourite catalogue search (`/api/favorites/search`)

The route handler is the only code that spends a provider credential, and it is
authenticated and bounded before it does:

* An unauthenticated request is answered **401**, never searched.
* `kind` must be one of the four product kinds and `q` is trimmed to 2–80
  characters; anything else is **400** before a provider is called.
* One signed-in member may make 20 searches a minute; past that the answer is
  **429**. The limiter is per process, which is honest for this MVP and is not
  described as a security boundary.
* A catalogue with no credential is **503** with the missing variable's name —
  the browser is told what is absent, never given a key and never sent a sample
  result. Provider failures are **502**.
* Credentials are read from `GOOGLE_BOOKS_API_KEY` (optional),
  `YOUTUBE_DATA_API_KEY` and `TMDB_READ_ACCESS_TOKEN`; none is a `NEXT_PUBLIC_`
  variable, and no module under `src/features/favorites/providers/` is imported
  by a client component.

### Profile identity fields (migration 0014)

`occupation`, `birth_date`, `gender` and `country` are **the member's own data on
their own row**, which is the other side of the line from a follow or a
friendship: nothing here describes a relationship or another member's consent, so
it needs no new policy and no definer function. A member can write all four on
their own row, and read three of them:

* **Nobody can write anybody else's.** The update policy is the existing
  `profiles_update_own`; a crafted `PATCH` could only ever target a row the caller
  already owns. There is no identity field that is writable for another member.
* **The raw birth date is not readable through the API at all.** `0048` replaces
  the table-wide `SELECT` from `0003` with a column list that excludes
  `birth_date`. RLS decided rows but not columns, so before that change every
  member could `select birth_date` for any non-private profile even though the UI
  only ever draws a zodiac sign. The column is still writable on the member's own
  row (write and read are separate privileges), the view `v_profile_detail` no
  longer carries it, and no application query selects it.
* **The checks are shape, not policy.** `profiles_gender_valid` mirrors the three
  stored values, `profiles_country_valid` requires two uppercase letters, and
  `profiles_occupation_length` bounds the text. The Zod schema is the readable
  error; the constraints are what make the shape true for a request that skipped
  the form. There is deliberately **no** range check on `birth_date`: `current_date`
  is not immutable so a `check` cannot express "not in the future", and the worst a
  hand-written request buys is a wrong zodiac on the caller's own profile.

### Notifications (migration 0010)

A notification is a fact about a member, written into their inbox by somebody
else's act. Two rules carry the whole design.

**Nobody can write one.** `public.notifications` has no INSERT policy at all. The
only writer is `public.create_notification(...)`, a `security definer` function
called from one `after` trigger per event: a new follow, a new like, a new
comment, an `invited` membership row, and a membership that moves
`pending` → `active`. So a member cannot forge "X liked your post", cannot
announce themselves to a stranger, cannot write into another member's inbox — and
because there is no DELETE policy either, cannot delete a notification to hide
what they did. `execute` on the helper is revoked from every role (revoking from
`public` also takes it from `authenticated`, since every role is a member of
PUBLIC), so it is not reachable as RPC; the trigger functions return `trigger`,
which PostgREST does not expose at all.

The helper is where the two invariants live, so that no trigger can forget them:

* It creates nothing when the actor is the recipient — a like on your own post,
  a comment under it, or a public-tribe self-join, which carries no actor at all.
  A null actor is refused for the same reason, and that is what makes
  `invited_by` (null on every self-service row) and a missing post harmless
  rather than a source of nameless notifications. The `notifications_not_self`
  check is the backstop.
* It inserts `on conflict do nothing` against a partial unique index over
  `(recipient_id, actor_id, kind, subject_id) where read_at is null`. A like that
  is taken back and given again — or a script doing it in a loop — is not news
  while the recipient has not opened the panel, and is news again once they have
  read it. `do nothing` rather than a raised error is deliberate: a notification
  must never be able to fail the member's real request with a unique violation.

**The inbox is one member's own, and the badge is counted through the same view.**
`notifications_select_own` is `recipient_id = auth.uid()`, the update policy is
the same predicate, and the only column `authenticated` is granted is `read_at` —
so a member can mark their own notifications read and can rewrite nothing else
about them. `v_notification_list` is `security_invoker` and returns a row only
while its actor is still readable (which excludes a private profile and either
direction of a block, exactly as the comment count does) and its subject is still
open to the viewer: a post through `post_is_visible`, a tribe through active
membership or a live invitation, a **friend request** only while it is still
`pending_incoming` for the viewer, and **accepted your friend request** only while
the two are still friends — so answering, withdrawing, declining or removing a
friend takes the item out of the list and out of the count together. The bell's
badge is `count(*)` over that same view with `read_at is null`, so the number on
the bell cannot claim a row the panel would not draw, and a block takes an old
notification out of both at once.

Rows cascade with the profiles they name, so a deleted member takes both the
inbox they owned and the notifications that were about them; no row can ever name
a member who is not there.

### Why `security definer` helpers instead of policies that reference each other

Several policies need to ask a question about *another* table (for example, "is
this viewer an active member of this tribe?"). Writing that as a subquery inside a
policy on `tribe_memberships` would make the policy reference its own table, and
Postgres would raise infinite-recursion. The helpers are therefore
`security definer` functions that bypass RLS *for one narrow yes/no question*:

```sql
blocks_exist_between(user_a, user_b)   -- either direction
profile_is_readable(profile)
tribe_is_public(tribe)
is_active_tribe_member(tribe, member)
tribe_role_of(tribe, member)
can_moderate_tribe(tribe, member)
is_session_host(session, member)
is_session_participant(session, member)
tribe_viewable_by(tribe, member)       -- may this member read the tribe at all
tribe_visibility(tribe)                -- public / private / invite_only, for the insert policy
is_invited_to_tribe(tribe, member)     -- does this member have an invitation waiting
can_post_to_tribe(tribe, member)       -- may this member attribute a post to it
post_is_visible(post)                  -- mirrors the posts_select_visible policy
post_is_liked_by(post, member)
post_is_bookmarked_by(post, member)
tribe_message_count(tribe)             -- a count, never a message
tribe_last_message_at(tribe)           -- the directory's activity line
-- 0009 / 0011, relationships
is_following(follower, following)      -- one pair, for the caller
follower_count(member)
following_count(member)
friendship_status(viewer, member)      -- answers only about auth.uid()
friend_count(member)
```

Each is `stable`, has `set search_path = ''` (so a caller cannot hijack name
resolution with a `public` schema of their own), and returns only a boolean or a
role name — never rows. That is what keeps them safe to expose.

The only `security definer` functions that return rows are the count helpers
(`session_participant_count`, `tribe_active_member_count`, `post_like_count`,
`post_comment_count`) and `blocked_member_summaries()`; the counts are public
product information (seats left, member count, likes, comments) for anything the
caller can already see, and the block list is scoped to `auth.uid()` and can
therefore only ever return the caller's own rows.

### Privileges

RLS is the row filter; a `grant` is what lets a role reach the table at all.
Postgres checks the privilege **before** it evaluates a policy, so a missing
`grant` surfaces as `permission denied for table …` (SQLSTATE `42501`) rather than
as an empty result.

Migration `0003_table_privileges.sql` makes those privileges explicit, and
`0004_post_feed.sql` follows the same rule for the feed:

* `authenticated` receives exactly the privileges for which a policy exists —
  for example `select, insert, delete` on `tribe_memberships` and **no**
  `update`, because role changes go through the definer functions.
* For the feed that means `select, insert, update, delete` on `posts`;
  `select, insert, delete` on `post_comments`; and only `insert, delete` on
  `post_likes` and `post_bookmarks`, which are never read in bulk.
* `anon` receives nothing on any table or view. Every policy targets
  `authenticated`, and the landing page does not read the database.
* The closed write paths (`session_participants`, `user_reports`,
  `tribe_memberships`) are re-revoked so an accidental future grant cannot open
  them. The same is done to the feed's helper functions: `execute` is revoked
  from `public`/`anon` and granted to `authenticated` only.
* `0009_follows.sql` keeps that shape: `insert, delete` on `follows` for
  `authenticated`, nothing for `anon`, and `execute` on its three helpers for
  `authenticated` only — the same treatment `post_likes` and its counts got.
* `0010_notifications.sql` grants `select` plus `update (read_at)` on
  `notifications`, so the only write a member can make to a notification is
  marking it read — the column-level trick `tribe_projects` uses, applied to a
  single column. Its writer, `create_notification`, is the one function in the
  schema whose `execute` is revoked from `authenticated` as well: it is
  internal, and a member who could call it could forge an inbox.
* `0011_friendship.sql` goes one step further than `0009` and grants
  `authenticated` **no write privilege at all** on `friendships` — only `select`,
  and the four functions' `execute`. There is no `insert`, `update` or `delete`
  to be reached even by a hand-crafted PostgREST call, which is what makes
  "consent cannot be forged" a property of the schema rather than of the
  interface. (The one reminder this leaves: the privilege block is the last
  section of every migration, so a migration that stopped early is missing
  exactly its grants, and a missing grant is invisible to any check that only
  asks whether a table or a policy exists. `docs/SETUP.md` §4 has the check.)

Relying on Supabase's implicit project defaults for this was a real defect: on a
project without those defaults, a signed-in member can authenticate but cannot
read their own profile. See `docs/SETUP.md` for the one-query check.

### Views

Every read model is created `with (security_invoker = true)` — the six in
`0001_initial_schema.sql`, the safety helpers' companions, and `v_post_feed` and
`v_post_comments` in `0004_post_feed.sql`. The
underlying table policies therefore still apply to whoever runs the query; a view
can never widen access.

`grant select` is issued to `authenticated` only, never to `anon`.

`0005_profile_avatars.sql` replaces the member-carrying views to add the picture
column. `create or replace view` keeps each view's existing privileges and the
replacement re-states `security_invoker`, so the guarantee above survives the
change — a blocked member's picture disappears from the feed at the same moment
their name does.

`0010_notifications.sql` adds one more: `v_notification_list`. It is the clearest
case of the rule, because it is the read model for a table the member *may* read
directly as well — the view exists to apply two extra conditions the table's own
policy cannot express (the actor is still readable, the subject is still
openable), and its joins to `profiles` and `tribes` are filtered by those tables'
policies on the way through, so the view can never widen what the member sees.

### Object storage (profile pictures)

Migration `0005_profile_avatars.sql` adds the one place where a member uploads a
file. The model is the same as everywhere else: the database is the boundary, not
the Server Action.

* The `avatars` bucket is **public-read**. A picture is drawn by the browser
  straight from its object URL, so a feed page costs no storage round trip per
  member. Public read widens nothing else here: there is deliberately **no**
  `select` policy on `storage.objects`, so the authenticated storage API can
  neither list the bucket nor download through it.
* Writes are restricted to the caller's own folder —
  `(storage.foldername(name))[1] = (select auth.uid())::text` — on `insert`,
  `update` and `delete`. `auth.uid()` is wrapped in a sub-select so the planner
  evaluates it once per statement rather than once per row.
* The bucket caps size (`file_size_limit`, 2 MiB) and type (`allowed_mime_types`,
  JPEG / PNG / WebP) itself. Those are the same numbers as `AVATAR_*` in
  `src/lib/constants.ts`; the browser check exists only to produce a readable
  message before a large upload starts.
* `profiles.avatar_path` holds a **relative object key**, never a URL, and
  `profiles_avatar_path_owned_folder` requires it to be
  `<own id>/<name>.<jpg|png|webp>`. A member therefore cannot point their profile
  at somebody else's object by writing the column directly with the publishable
  key — the constraint refuses the row. This is the same principle as §5: the
  client never gets to name an identity.
* The upload runs in a Server Action (`saveAvatarAction`), through the cookie-bound
  client. There is no browser-side Supabase client, no signed upload URL and no
  direct-to-storage path to keep in step.
* `file.type` is what the client *claims*, not an inspection of the bytes. It
  chooses the extension and has to satisfy the bucket's allow-list. The picture is
  served as an image from the Storage origin and is never parsed as markup by this
  app, so a member cannot use an upload to get script into the product.

#### The circle album (migration 0022)

The second upload path is deliberately the opposite of the first. `circle-album`
is **private**: `public = false`, so there is no object URL to share, and the
authenticated storage API can only read an object through the SELECT policy. The
page asks the server for a short-lived signed URL per row, and that URL is minted
with the viewer's own session — the browser never holds a service-role key and
never lists the bucket.

* The object path is `<circle-id>/<member-id>/<random>.<jpg|jpeg|png|webp>`, and a
  `check` on `circle_album_items.object_path` pins that shape. The Storage
  policies re-derive the circle from the first folder
  (`circle_id_from_object_path`) and ask `is_circle_member`; the insert policy also
  requires the second folder to be `auth.uid()`.
* Reading, adding and deleting are therefore three separate answers: any member
  reads, a member writes only their own folder, and a picture is removed by its
  uploader or the circle's owner.
* The bucket caps size (8 MiB) and type (JPEG / PNG / WebP) itself, mirroring
  `CIRCLE_ALBUM_*` in `src/lib/constants.ts`. The browser downscales a large photo
  before upload because the Server Action body limit is 10 MB, but that is a
  courtesy: the action validates the type and the bytes and the bucket validates
  them again.
* A failed signature leaves `imageUrl` null and the tile says the picture could
  not be loaded; it is never drawn as an empty or invented image.

#### Pictures on a post (migration 0028)

The third upload path follows the circle album: `post-images` is **private**, so
there is no object URL to share and the authenticated storage API can only read
an object through the SELECT policy. The feed page asks the server for
short-lived signed URLs for the pictures of the posts it is drawing, and those
URLs are minted with the viewer's own session.

* The object path is `<author-id>/<random>.<jpg|png|webp>`, and a `check` on
  `post_images.object_path` pins that shape. The first folder is the uploader's
  own id, so the Storage insert and delete policies can require
  `(storage.foldername(name))[1] = (select auth.uid())::text` — a member writes
  only inside their own folder, exactly as they do for a profile picture.
* Reading is the same question the post itself answers: `post_image_visible(name)`
  finds the row that names the object and asks `post_is_visible(post_id)`. A
  picture is therefore visible exactly when its post is — losing a tribe
  membership or blocking a member hides the picture at the same moment it hides
  the text. The function is `security definer` so the Storage policy does not
  have to re-enter the policies of two other tables.
* Attaching a picture is a write to `post_images`, whose insert policy requires
  the caller to be the post's author (`is_post_author`) and to write the row as
  themselves. The uploader is the post's author, so the two cannot be separated
  by a crafted request.
* Changing the set of pictures on a post is **one** call:
  `replace_post_images(p_post, p_keep, p_new_paths)` is a `security definer`
  function that re-derives the caller from `auth.uid()`, refuses a post that is
  not the member's own, drops the rows that were left out, renumbers what stays
  and adds the new ones. It returns the object keys it dropped, and the Server
  Action removes those objects afterwards — the rows first, the objects second,
  so a failure can never leave a row pointing at an object nobody can name.
* The bucket caps size (2 MiB) and type (JPEG / PNG / WebP) itself, mirroring
  `POST_IMAGE_*` in `src/lib/constants.ts`, and `enforce_post_image_limit` refuses
  a fifth picture on a post. The browser downscales before upload, because the
  Server Action body limit is 10 MB and four phone photos are larger than that;
  the action validates the type, the size and the count again, and the bucket
  validates them once more.
* `file.type` is what the client *claims*, not an inspection of the bytes, and
  it chooses the extension the `check` constraint accepts. A picture is served as
  an image from the Storage origin and is never parsed as markup by this app.
* Deleting a post removes its pictures: the rows go with the cascade, and the
  Server Action reads the keys first and removes the objects afterwards.

### Username availability (the one public question)

Registration asks whether a username is free, and it has to ask **before an
account exists**, so the caller is the anonymous role. `public.profiles` is
readable by `authenticated` only — no policy in `0001` targets `anon`, and
`0003` grants it nothing, which the live project confirms:

```
GET /rest/v1/profiles?select=username   (anon)  → 401  42501 permission denied for table profiles
```

Rather than widen that, `0006_username_registration.sql` adds one function that
answers exactly that question:

* `public.username_available(candidate)` is `security definer`, `stable`, with
  `search_path = ''` and every identifier schema-qualified (the same hardening as
  the helpers in §3). It returns a single `boolean`.
* It is revoked from `public` and granted to `anon` and `authenticated` — the two
  roles that render a form able to ask it.
* Nothing else travels: no row, no id, no display name, no email, and no way to
  page through names. The response cannot be used to read a profile because it has
  no shape to carry one.
* The input is normalised and checked against the same pattern as
  `src/lib/username.ts` before the lookup, so the function is not a general
  "does this string exist" oracle.

What it does admit is a **username-enumeration oracle**: anyone can ask whether a
particular name is taken. That is inseparable from offering the check at all, and
it reveals nothing that browsing a public profile would not. It is bounded rather
than removed: the Server Action refuses values the policy already rejects (no
request), and applies a best-effort in-process limit of 30 calls a minute per
caller (`src/lib/rate-limit.ts` — per-instance only, so treat it as friction, not
as a boundary; an edge/WAF limit is the real control).

The check is **advisory**. Two people can be told "available" for the same name at
the same moment. `profiles_username_unique` decides, and because the column is
always stored lowercase (the format constraint requires it, and both the Server
Action and the trigger normalise), the constraint is effectively
case-insensitive: `Kareem_Dev` and `kareem_dev` cannot both exist.

A refusal is handled where it happens. The trigger in `0006` raises *inside* the
insert into `auth.users`, so Postgres rolls the whole registration back: no
orphaned auth user, no profile named after someone else, and the member keeps the
username they typed while they choose another one.

---

## 4. Mutations that must be atomic

Anything that touches more than one row is a single `security definer` function
that re-derives the caller from `auth.uid()`. A client never sends its own
identity, so it cannot forge one.

| Function | Guarantee |
| --- | --- |
| `join_cowork_session(session)` | `select ... for update` on the session row, then checks community visibility (0049), cancelled / already started / host / block / capacity and inserts. A race between two joiners can never oversell a seat. |
| `leave_cowork_session(session)` | Deletes the caller's participation and returns the new seat count. |
| `approve_tribe_membership` / `reject_tribe_membership` | Moderator only. |
| `remove_tribe_member` | Moderator only; moderators cannot remove moderators; **the owner can never be removed**. |
| `set_tribe_member_role` | Owner only; the owner's own role cannot be changed. |
| `transfer_tribe_ownership` | Owner only; the outgoing owner becomes a moderator, and a partial unique index guarantees exactly one active owner per tribe. |

Product rules that must hold on *every* write — not just writes that come from the
UI — are enforced by database triggers and constraints rather than by application
code: a session
cannot be scheduled in the past or more than a year ahead, an in-person session
must carry a public venue, and a meeting link is only valid for an online session.

The database reports failures with **stable machine names** (`SESSION_FULL`,
`HOST_CANNOT_JOIN_OWN_SESSION`, `BLOCKED_RELATIONSHIP`, …). The UI switches on
those names (`src/lib/errors.ts`) and never on human-readable text, which may be
reworded at any time.

---

## 5. Identity and sessions

* Sessions are cookie-based, managed by `@supabase/ssr`. The cookie-bound client
  in `src/lib/supabase/server.ts` authenticates as the signed-in member, so every
  query it issues is subject to that member's RLS.
* `public.profiles.id` is a foreign key to `auth.users (id)` with
  `on delete cascade`, and an `auth.users` trigger creates the profile row. There
  is never a member without a profile, and no email address is ever copied into
  profile data.
* A username is chosen by the member while registering and travels to the trigger
  as `user_name` in the Auth metadata — the same one-way street as the display
  name. It is never derived from the e-mail address, and the e-mail prefix is never
  shown in place of it. Accounts created outside the sign-up form (the dashboard, a
  script) carry no such metadata and are the only ones that still get a generated
  username; see `0006_username_registration.sql`.
* The only personal data Tribly stores is what the member types into their own
  profile, plus their e-mail address inside Supabase's `auth` schema, which the
  application never reads.
* Password recovery uses Supabase's hosted flow; `GET /auth/callback` exchanges
  the returned code for a session and only accepts same-origin relative
  destinations (see `loginPathFor` / `safeNextPath`), which closes the usual open
  redirect hole. Both call `isSafeInternalPath()` from `src/lib/redirects.ts`,
  which rejects a backslash anywhere in the value — `new URL("/\\evil.com", …)`
  parses as `https://evil.com/` — as well as control characters, `//host` and
  absolute URLs.
* **A refused sign-in does not describe the account.** Supabase distinguishes a
  wrong password ("Invalid login credentials") from an address that exists but was
  never confirmed ("Email not confirmed"), and rendering that distinction would
  turn the form into an account-existence oracle. `signInFailureMessage()` collapses
  both into one sentence that still tells an unconfirmed member what to do. The
  form keeps the typed address and never the password.
* **Password attempts are throttled before they reach Supabase.** `signInAction`
  counts two best-effort windows in `src/lib/rate-limit.ts` — per caller (20 in 10
  minutes, which blunts credential stuffing from one host) and per caller +
  address (8 in 5 minutes) — and a successful sign-in clears the latter. The
  password reset request is limited as well (5 per caller in 10 minutes, 3 per
  address in 15), because it spends the project's mail quota. These counters are
  per server instance and reset with the process, so they are friction, not a
  boundary: Supabase Auth applies its own limits underneath, and an edge/WAF limit
  is the real control on a multi-instance deployment. The page never says how many
  attempts remain, because that would be a promise this code cannot keep.
* **Google sign-in is the same session, reached a different way.** The flow is
  PKCE and server-side: `signInWithGoogleAction` asks Supabase for the authorize
  URL (`skipBrowserRedirect`), the code verifier is written into the cookie jar by
  the SSR client, and the browser is sent to Google. Google returns to Supabase,
  Supabase returns to `GET /auth/callback?code=…`, and the callback exchanges the
  code through the same cookie-bound client that the e-mail flows use. So there is
  one session mechanism, one cookie, one profile trigger and one authorization
  boundary — Google changes how a member proves who they are, not what they may
  then do. No part of the flow runs in the browser with a key, and the repository
  holds no Google client secret: the secret lives in the Supabase project, and the
  app only ever sees a Supabase session.
* **The session cookie is not `httpOnly`, and that is the library's default, not a
  bug.** `@supabase/ssr` writes `httpOnly: false`, `sameSite: lax`, `path: /`
  because `src/lib/supabase/browser.ts` reads the same jar for Realtime, and the
  PKCE verifier cookie follows the same rule. So the protection is not that script
  cannot read the cookie — it is that the cookie carries the member's own token,
  RLS decides what that token may read, and every Server Action and protected page
  re-derives the member from verified claims rather than trusting anything the
  client sends. This is recorded here so nobody "hardens" the cookie without
  knowing it breaks Realtime, and so the claim is not overstated.
* **Nothing about identity comes from the callback's query string.** `code`,
  `token_hash`, `error_code` and `next` are inputs to a decision; the member is
  whoever the exchanged session says they are, and `?next=` is accepted only when
  it is a same-origin path (`authDestination`). The provider's `error_description`
  is never rendered, forwarded or logged — only the machine code is, and only as a
  notice key. A failed exchange logs the Supabase error *code*, never the code,
  token or authorize URL.
* **The origin inside emailed callback URLs is deployment-controlled.** The
  `redirectTo`/`emailRedirectTo` values are built by `getRequestOrigin()`: a
  configured `SITE_URL` (server-only, bare http(s) origin) wins, and otherwise
  the `X-Forwarded-Host`/`Host` headers are reduced to a bare origin — never the
  client-supplied `Origin` header, which has no authority. Deployments that can
  set `SITE_URL` should: it makes the emailed links immune to host-header
  forgery even before Supabase's own redirect allowlist is consulted.
* **Account linking is Supabase's decision, not the app's.** When a Google
  identity arrives with an address that already belongs to a confirmed account,
  Supabase Auth links the identity to that existing user (its documented
  automatic-linking behaviour, and the reason it refuses to link to an unverified
  address). The app never merges accounts, never looks up a member by e-mail and
  never trusts an e-mail address from a client: the profile is keyed on
  `auth.users.id` and created once by the `on_auth_user_created` trigger. A
  first-time Google member therefore gets exactly one profile row, with a username
  the trigger derives from the address prefix — the one path in the product where
  a username is generated, because Google has no username to ask for. It can be
  changed in settings, and the sign-up form is the only place a member chooses one.

---

## 6. Trust & safety

* **Blocking** is stored one-directional in `user_blocks` but **treated as mutual
  everywhere**: `blocks_exist_between()` makes the two members invisible to each
  other in discovery, profile pages and sessions, and `join_cowork_session()`
  refuses a join across a block.
* Because `profiles_select_visible` hides a blocked profile *from the person who
  blocked them*, the UI could not list or undo a block. Migration 0002 adds
  `blocked_member_summaries()` and `blocked_member_username()`, both scoped to
  `auth.uid()`, to close that gap **without weakening the profile policy**. Until
  0002 is applied, the page reports the missing helper instead of showing an
  empty list.
* **Reports** are private: a member can insert a report as themselves and read
  their own back, and nothing else. `subject_id` is intentionally polymorphic
  (profile / tribe / session / post) rather than a foreign key, so a report
  survives its subject being deleted. Reviewing reports is an operator task
  performed with database credentials, not a product feature.
* **Feed abuse** gets two cheap, honest guards: an hourly per-author cap on posts
  and comments (a trigger, so a crafted request cannot skip it), and reporting of
  any post through the same private flow. There is no content classifier and no
  shadow-banning — the product says what it does.
* **Tribe chat** is scoped to a room whose members are known to each other, and it
  is append-only with a per-member rate limit. Deleting your own message is
  allowed; deleting somebody else's needs a moderator of that tribe. A member can
  be removed from the tribe by a moderator, which cuts their access on their next
  query. There is no direct messaging between individuals, so there is no private
  inbox to moderate (see [ARCHITECTURE.md](./ARCHITECTURE.md#10-deliberate-scope-decisions)).
* **In-person sessions** must name a public venue. A trigger rejects values that
  look like a private address (a street-type keyword, or a house-number-and-street
  pattern) so the platform does not publish anybody's home address.

---

## 7. Known gaps and accepted risks (MVP)

These are honest limitations, not oversights. Each one is a candidate for the next
iteration.

1. **Migrations 0002, 0003, 0004, 0005, 0006 and 0007 are applied by hand.** Until
   `0003` is applied on a project without Supabase's default table grants, the app
   cannot read any table while signed in (`permission denied`, 42501); until `0002`
   is applied the blocked list is unavailable (and says so); until `0004` is applied
   the feed reports that it could not load posts (it does not fake an empty feed);
   until `0005` is applied there is no `avatars` bucket and no `avatar_path`
   column, so `/settings/profile` shows a "needs a database update" warning in
   place of the picture editor and every avatar stays initials; until `0006` is
   applied the username availability check has nothing to call, so the sign-up
   field says the database needs that migration and registration is refused rather
   than quietly assigning a different username; until `0007` is applied the
   workspace tabs (chat, projects, tasks, invitations and the directory's activity
   line) are unavailable, because they read tables that do not exist yet. `0007`
   also rewrites one policy (`tribe_memberships_insert_self`) — the only migration
   so far that changes how an existing table behaves. `0009_follows.sql` is
   authored and unapplied as well: until it runs, `/<username>` says the
   database needs the update instead of drawing a follow control (the read model
   reports no follow columns at all, and the page renders no numbers rather than
   zeroes), while the feed no longer reads a follow column and keeps loading.
   `0010_notifications.sql` is in the same
   state: until it runs, the navbar's bell is drawn but its count cannot be read
   and opening it says the database needs the update — rather than showing a zero
   it cannot back up — and no like, comment, follow or invitation writes a
   notification anywhere. `0011_friendship.sql` is authored and unapplied too:
   until it runs, `/friends` says the database needs the update, and
   `/<username>` draws the follow control but no friend control and no
   friend count — it never draws an *Add friend* button that could only fail,
   because the read model reports no friendship column at all. Note that `0011`
   extends `profile_is_readable` and rebuilds `v_notification_list`, so it is not
   purely additive in behaviour even though no column is removed or reordered.
2. **`0007` has been parsed, not executed.** `npm run db:validate` proves the SQL is
   valid PostgreSQL and that no view replacement loses or reorders a column. It
   proves nothing about *behaviour*: the invitation flow, the chat's policies, the
   two reference triggers and the Realtime subscription have never run against a
   database in this environment. Reading the policies is the whole of the review so
   far, so treat the workspace's RLS as **unverified until somebody applies it and
   walks the checklist at the end of this document**. `0009_follows.sql` is in the
   same position: it is parsed, its two policies and three helpers have been read
   line by line, and no signed-in member has ever followed anybody in this
   environment. The unit suite covers only the wording rules that live in
   `features/follows/rules.ts`. `0010_notifications.sql` is in the same position,
   at one remove: its helper, its five triggers and its read model have been read
   line by line and parsed, but **no trigger has ever fired in this environment**,
   so whether a like really writes a row, whether the partial unique index
   deduplicates a repeated like, and whether the view hides a blocked actor are
   all unverified — walked only on paper, in item 10 below. The unit suite covers
   the wording and destination rules in `features/notifications/rules.ts`, which
   is all it can cover.
   `0011_friendship.sql` is in the same position, and it is the migration where
   that matters most: `friendship_status`, the four life-cycle functions,
   `profile_is_readable`'s two new clauses and the two notification triggers have
   been read line by line and parsed by `npm run db:validate`, but **no request
   has ever been sent, accepted, declined, withdrawn or removed in this
   environment**, and no trigger has fired. So "can a member accept a request
   addressed to somebody else?" is answered by reading
   `respond_friend_request`'s `where` clause, not by a test. The unit suite
   (`tests/unit/friend-rules.test.ts`) covers only the wording, the labels, the
   four states and the tab parsing — it proves nothing about the database. See
   item 11 below.
2. **No rate limiting or CAPTCHA on signup / report submission.** The only limiter
   today is Supabase's own Auth rate limiting, which also throttles confirmation
   e-mails. Posts and comments have their own hourly cap, but it is per-account
   and coarse — it stops a script, not a determined person. The username
   availability question is bounded by an in-process counter (30 a minute per
   caller), which on a multi-instance deployment is friction rather than a limit;
   it also means usernames can be enumerated, exactly as a public profile listing
   would allow.
3. **No operator UI for reports.** Reviewing is SQL-only.
4. **No account-deletion flow for members.** Deletion is an operator action
   (`delete from auth.users where ...`, which cascades to the profile and to
   everything they wrote).
5. **No moderation queue for private-tribe requests beyond the approve/reject
   actions**, and no audit log of moderation decisions. The feed has no moderator
   role at all: only an author can remove their own post.
6. **`npm audit` reports 5 high-severity advisories** in the transitive dependency
   tree. They have not been triaged yet.
7. **No end-to-end tests.** Playwright is not installed and no specs are written,
   so RLS behaviour is verified by reading the policies, by the SQL grammar
   validator and by the live schema probe described in ARCHITECTURE.md — not by an
   automated test that signs in as two different members. The feed's
   `post_likes` / `post_bookmarks` policies in particular have **no** automated
   regression test at all.
8. **The bucket policies have no automated test either.** The object-key rules
   they depend on are unit-tested (`tests/unit/profile-avatar.test.ts`,
   `tests/unit/post-images.test.ts`), and the public-read choice for `avatars`
   means a picture is reachable by anyone who knows its URL. Nobody has yet
   signed in as two members and tried to write into the other's folder while the
   policies were live. The `post-images` policies are newer still: nothing has
   confirmed that a picture of a post in a tribe a stranger cannot see is
   unreadable to that stranger, and that `replace_post_images` refuses a post
   that is not the caller's own.
9. **The username registration flow has not been exercised against Postgres.**
   The policy, the request plan and the wording are unit-tested
   (`tests/unit/username-policy.test.ts`, `tests/unit/auth-username.test.ts`,
   `tests/unit/schemas.test.ts`), and `0006` parses against the real Postgres
   grammar, but the two statements that only Postgres can settle — the trigger
   refusing a username that is already taken, and `username_available()` answering
   for the anonymous role — have not been run anywhere. This environment has no
   Docker, no `psql` and no Supabase CLI, so there is no local database to run them
   against, and `0006` has deliberately not been applied to the live project
   without authorisation.

---

## 8. Reviewer checklist

If you are auditing this MVP, these are the highest-value checks, in order:

1. Confirm no service-role key is referenced: search the repo for
   `SERVICE_ROLE` / `service_role`. It must not appear outside documentation.
2. Confirm every table has RLS enabled and no policy uses `using (true)` on a
   table that holds member data. (The only `using (true)` policy is
   `cowork_sessions_select_authenticated` — intentional: sessions are public to
   members.)
3. Confirm every `security definer` function has `set search_path = ''` and either
   returns only a boolean/role, is scoped to `auth.uid()`, or is a public count.
4. Confirm the grants match the policies: `authenticated` holds a privilege on a
   table only where a policy allows that operation, and `anon` holds none
   (migration `0003`; verify with the query in `docs/SETUP.md`).
5. Confirm every `insert`/`update` policy pins the identity column to
   `auth.uid()` (`id`, `owner_id`, `host_id`, `author_id`, `blocker_id`,
   `reporter_id`, `user_id`, `created_by`).
6. Apply the migrations to a local database and run the manual walkthrough:
   sign in as two members and verify that neither can read the other's reports,
   promote themselves in a tribe, join a full session, or read a meeting link they
   are not entitled to.
7. Confirm the storage side matches §3: exactly three `avatars` policies on
   `storage.objects` (`insert`, `update`, `delete`), each pinned to
   `(storage.foldername(name))[1] = (select auth.uid())::text`, and **no** `select`
   policy. Then try to make them fail: as member A, upload to `avatars/<B's id>/…`
   and attempt to write `<B's id>/x.jpg` into A's own `avatar_path` — both must be
   refused, by the policy and by `profiles_avatar_path_owned_folder`
   respectively. Do the same for `post-images`: the `insert` and `delete` policies
   must refuse a key outside A's own folder, the `select` policy must refuse an
   object whose post a stranger may not see, and `replace_post_images` must
   refuse a post that is not A's own.
8. Walk the workspace, because nothing automated has (see §7.2). With three
   accounts — an owner, a member and a stranger — check, in order:
   * the stranger cannot see an `invite_only` tribe in `/tribes`, cannot `INSERT`
     into `tribe_memberships` for it, and cannot read a single `tribe_messages` row
     from it;
   * after `select public.invite_tribe_member(<tribe>, '<stranger>')` as the owner,
     the stranger sees the tribe's name and description **and nothing else** —
     `select * from v_tribe_message_list` for that tribe must return zero rows;
   * accepting flips their row to `active` and the chat, projects and tasks appear;
   * `update public.tribe_messages set body = 'x'` must fail with `42501` (no
     privilege), not with a policy violation;
   * `update public.tribe_projects set tribe_id = '<another tribe>'` must fail with
     `42501` (the column is not granted), not succeed;
   * assigning a task to a member of a different tribe must raise
     `TASK_ASSIGNEE_NOT_MEMBER`;
   * with the chat page open, removing the member from the tribe must stop new
     messages appearing and, on reload, show the "Join this tribe" panel instead.
9. Walk the follow path, because nothing automated does (§3, "Following"):
   * as A, follow B. `select * from public.follows` must return **zero rows** —
     there is no `select` policy — while
     `select public.follower_count('<B>')` returns 1 and
     `select public.is_following('<A>', '<B>')` returns true;
   * `insert into public.follows (follower_id, following_id) values ('<C>', '<B>')`
     must be refused: the identity column is pinned to `auth.uid()`;
   * `insert into public.follows (follower_id, following_id) values ('<A>', '<A>')`
     must fail on `follows_not_self`;
   * following a member A has blocked, or whose profile is `private`, must be
     refused by `follows_insert_own` — and in both cases A's `feed` must gain
     none of their posts;
   * after blocking somebody A already followed, the edge is still there but
     inert: `feed` loses their posts, and A cannot read the row.
10. Walk the notification path, because nothing automated does (§3,
    "Notifications"):
   * as B, after A likes B's post,
     `select kind from public.v_notification_list where read_at is null` must
     return `post_like` — and the count the bell shows must equal the number of
     rows that query returns;
   * `insert into public.notifications (recipient_id, actor_id, kind) values
     ('<B>', '<A>', 'follow')` must be refused: there is no INSERT policy, so
     nobody can forge an inbox entry;
   * `update public.notifications set kind = 'follow'` must fail with `42501`
     (the column is not granted) while `update public.notifications set read_at =
     now()` succeeds — the `read_at`-only grant doing its work;
   * `select public.create_notification('<B>', '<A>', 'follow')` must fail with
     `permission denied for function`: the writer is not callable;
   * A liking, unliking and liking B's post again must still leave **one** unread
     row (the partial unique index); after B opens the panel it is zero, and the
     next like adds a second row;
   * liking or commenting on **your own** post must write nothing, and joining a
     public tribe must write nothing either (no actor on that row);
   * after B blocks A, the notification must vanish from the list and from the
     count without any row being deleted; B deleting the post A liked must do the
     same through `post_is_visible`, and so must withdrawing an invitation to an
     invite-only tribe;
   * as C, `select * from public.notifications` must return zero rows.
11. Walk the friendship path, because nothing automated does (§3, "Friendship").
    Three accounts are enough: A, B and C.
    * `insert into public.friendships (requester_id, addressee_id, status) values
      ('<A>', '<B>', 'accepted')` must fail with `42501` (no privilege) — the
      forged-consent case, and the reason the table has no write policy at all;
    * `select public.send_friend_request('<B>')` as A then
      `select public.friendship_status('<A>', '<B>')` returns
      `pending_outgoing`, while as **C**
      `select public.friendship_status('<A>', '<B>')` must return `none` — the
      status only ever answers about the caller;
    * as B, `select public.respond_friend_request('<C>', true)` must raise
      `FRIEND_REQUEST_NOT_FOUND`: B cannot accept a request addressed to somebody
      else, and cannot answer a request they sent;
    * as B, `select public.respond_friend_request('<A>', true)` returns `friends`,
      and `select * from v_friend_list` returns **one** row for each of them with
      `status = 'accepted'`; as C it must return zero rows;
    * a second pair-wise request in the other direction (B asks A after A asked B)
      must land on the same row, not a second one — the
      `least()/greatest()` unique index is the thing under test;
    * a request to A's `private` profile must be refused, and after A accepts a
      friend request from B, B must be able to read A's private profile while C
      still cannot — that is the one place a friendship widens a read;
    * `delete from public.friendships where id = '<row>'` as either member must
      fail with `42501`, while `select public.remove_friend('<A>')` as B returns
      `none` and ends it for both;
    * `select public.remove_friend('<A>')` again must raise `NOT_FRIENDS`, and
      `select public.send_friend_request(auth.uid()::uuid)` must raise
      `FRIEND_REQUEST_SELF`;
    * after the request/accept pair, `select kind, read_at from
      public.v_notification_list` must show `friend_request` for B and
      `friend_accepted` for A; after B answers, the `friend_request` row must be
      **gone** from B's list (and from the bell's count) without any row being
      deleted — the staleness clause doing its work;
    * blocking must still win: after B blocks A, B's `v_friend_list` must lose A,
      the friend notification must leave both list and count, and A must not be
      able to read B's profile even though the friendship row still exists.
12. Walk the Google path once with a real provider (§5, "Identity and sessions").
    It needs a Google OAuth client and a configured project, which is why no
    automated test covers it. Three accounts are enough: a brand-new Google
    account (A), a member who registered with a password (B), and C for the
    negative checks.
    * Pressing **Continue with Google** on `/login` must reach Google's own
      account chooser. Inspect the authorize URL only far enough to confirm
      `redirect_uri` is `https://<ref>.supabase.co/auth/v1/callback` — never copy
      it into a log or an issue, it carries a challenge;
    * coming back, the browser must land on `/feed` for a member whose
      onboarding is finished, and `/onboarding` for a new one — not on
      `/auth/callback`, and not in a redirect loop;
    * reload the destination: the member must still be signed in (the cookie
      survived the callback's redirect), and `src/proxy.ts` must not bounce them;
    * while signed in, opening `/` must redirect to `/feed`; after signing out,
      `/` must show the public landing page again;
    * `select count(*) from public.profiles where id = '<A>'` must be **1**, with
      `onboarding_completed_at` null; complete onboarding and confirm it is still
      one row and the same id — nothing was merged or recreated;
    * a returning Google member must keep their posts, tribes, follows and
      friendships, and must not be sent to `/onboarding` again;
    * with **Confirm email** on, sign up B by password, then sign in B with Google
      using the *same* address: Supabase links the identity to B's existing user
      (its documented automatic linking), so the member must arrive as B with the
      same profile id and the same data — and **no** second profile row may appear;
    * sign in with a Google account whose address differs from B's: that must be a
      new member with a new profile, never a merge;
    * cancel the Google prompt: the browser must return to `/login` with the
      information notice, no session cookie set, and `select count(*) from
      auth.users` unchanged;
    * visit `/auth/callback?code=invalid` and `/auth/callback` with no parameters:
      both must land on `/login?error=callback-failed` with no session;
    * visit `/auth/callback?next=https://evil.example&code=<valid>`: the member
      must end up on `/feed` or `/onboarding`, never on the external host;
    * visit `/auth/callback?error=access_denied&error_description=<script>`: the
      notice must be the fixed cancellation sentence, and the description must not
      appear anywhere in the HTML;
    * with the provider switched **off** in the dashboard, the button must report
      that Google sign-in is not switched on rather than hanging or showing a raw
      error; and the e-mail form, password recovery and sign-out must all still
      work while it is off;
    * confirm the browser never receives a Google client secret: search the built
      client bundles for the secret and for `service_role` — both must be absent.
13. Walk the favourite lists once, because nothing automated has written one
    (§3, "Profile favourites"). Two accounts are enough: A and B.
    * as A, `insert into public.profile_favorites (profile_id, kind, position,
      title) values ('<A>', 'book', 0, 'Clean Code')` must fail with `42501`.
      Then repeat it with `profile_id = '<B>'` and confirm the same refusal — the
      caller-argument that does not exist is the point of the function;
    * `select public.set_profile_favorites('book', '[{"position":0,"title":"Clean
      Code","credit":"Robert C. Martin"}]')` as A must return 1, and
      `select * from public.profile_favorites` as A must show that one row; as B
      the same select must return **zero** rows for A's profile once A is private
      and B is not an accepted friend;
    * `select public.set_profile_favorites('movie', '[{"position":0,"title":"Heat",
      "credit":"Mann"}]')` must be refused by
      `profile_favorites_shape_valid` — a film may not carry an author — even
      though the function accepted the call;
    * an eleventh entry (`position` 0..10) must raise `TOO_MANY_FAVORITES`, and
      two entries at `position = 0` must raise `23505` from the unique index;
    * `select public.set_profile_favorites('book', '[]')` must return 0 and leave
      the other three shelves untouched — the delete covers one `kind` only;
    * a second call with the same `kind` must replace rather than append, and the
      rows must come back in `position` order;
    * with A `private` and no friendship, B's `select * from
      public.profile_favorites where profile_id = '<A>'` must return zero rows;
      after A accepts B's friend request it must return A's rows (the read policy
      is `profile_is_readable`, so this is really a check that favourites did not
      invent a visibility rule of their own); after B blocks A it must return to
      zero rows for both directions.
14. Walk the identity fields once, because nothing automated has written one
    (§3, "Profile identity fields"). Two accounts are enough: A and B.
    * as A, `update public.profiles set occupation = 'Teacher',
      birth_date = '1995-04-02', gender = 'male', country = 'EG' where id = '<A>'`
      must succeed, and the same statement with `where id = '<B>'` must change
      **zero** rows — the existing `profiles_update_own` policy is the whole
      control, so a member can only ever write their own row;
    * `select birth_date from public.profiles where id = '<A>'` must fail with
      `42501` / "permission denied for column" (0048 withholds the column from
      `authenticated`), and `select birth_date from public.v_profile_detail` must
      fail with "column does not exist" — the view no longer carries it;
    * `update public.profiles set gender = 'other'` must fail with `23514` from
      `profiles_gender_valid`; `set country = 'Egypt'` and `set country = 'eg'`
      must both fail `profiles_country_valid`; `set occupation =
      repeat('x', 81)` must fail `profiles_occupation_length`;
    * `select occupation, country, gender from public.v_profile_detail where
      username = '<A>'` must return the values for a visible profile (the view is
      `security_invoker`, so the same visibility that gates the profile gates
      these columns — check it returns nothing for B while A is private);
    * on a database with the account editor open, save the form with a birth date
      in the future and confirm the Zod rule refuses it (the database has no such
      check, by design — see §3), then save a real one and confirm the profile
      card shows a zodiac sign and never the date.
