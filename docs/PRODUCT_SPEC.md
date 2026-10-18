# Tribly — Product spec

> **Find your people. Build your skills. Grow together.**

The product definition, the feature set that was built, and an explicit list of
what was deliberately left out.

---

## 1. Problem

Technology professionals can find content easily and peers with difficulty. The
places where people actually learn and grow — pair programming, code review,
study groups, building something together — require finding a small number of
specific people, and generic social networks are optimised for reach rather than
for small, focused, accountable groups.

## 2. What Tribly is

Three connected pieces:

1. **Discovery** — find members whose skills and goals match yours, ranked by
   transparent overlap (shared skills, shared goals), not by a black box.
2. **Tech tribes** — small, focused communities ("Rust Cairo", "Design systems
   folks") with real membership, moderation roles and an ownership rule.
3. **Coworking sessions** — time-boxed working sessions with a host, a capacity
   and a participant list. Optional meeting link, visible only to the host and
   the members who joined.

Underlying all three: **trust & safety** — blocking and reporting that are
actually enforced, not decorative.

## 3. Who it is for

| Persona | Comes to Tribly to |
| --- | --- |
| The focused learner | Find a study group or a mentor in a specific technology, and be accountable to a small group. |
| The builder | Find a collaborator for a side project; run a working session instead of working alone. |
| The maintainer | Grow a focused community around a technology, and delegate moderation safely. |
| The mentor / reviewer | Offer code review or mentoring to a small number of people and keep it organised. |

## 4. MVP feature set

Each area below is **built and working**. Acceptance criteria are written as the
behaviour that actually ships.

### 4.1 Marketing landing page

Public, no session required. States what the product is, who it is for and what
the three core actions are. Entry points to sign up and sign in.
`src/app/(marketing)/page.tsx`

*Claims no fabricated metrics, testimonials or member counts.*

### 4.2 Authentication

| Capability | Criteria |
| --- | --- |
| Sign up | Display name, **username**, email and password. The username is chosen by the member, checked while they type, and validated again on submit; the account is created in Supabase Auth and a profile row is created by an `auth.users` trigger — never by the client. The trigger uses the username the member chose and refuses the registration when it has just been taken, so nobody is renamed behind their back. |
| Sign in / sign out | Cookie session managed by `@supabase/ssr`. |
| Password recovery | Request a reset link, then set a new password. The code exchange happens at `GET /auth/callback`. |
| Protected routes | An unsigned visitor hitting any product route is redirected to `/login?next=<path>`, and returns there after signing in. Only same-origin relative paths are accepted, so the redirect cannot be used as an open redirect. |

### 4.3 Onboarding and profiles

A member profile is public professional identity: **username, display name, an
optional profile picture, bio, primary role, experience level, interests,
collaboration goals, city, optional portfolio and GitHub URLs, and skills from a
curated catalogue** — plus a visibility setting.

| Capability | Criteria |
| --- | --- |
| Onboarding | A new member is prompted to complete the essentials; `/settings/profile` edits them afterwards. |
| Username rules | Chosen by the member at sign-up: 3–24 characters of lowercase letters, numbers and underscores, starting and ending with a letter or number, and **route names are reserved** so `/members/<username>` can never collide with a real page. The field checks availability as the member types and the server checks again on submit. Uppercase and padding are normalised (and said so), never silently replaced by a different name. |
| Visibility | `public` (listed in Discover), `unlisted` (reachable by link only), `private` (owner only). |
| Skills | Chosen from the curated catalogue through `set_profile_skills()`, which replaces the selection atomically, rejects unknown ids and caps the list at 15. |
| Profile picture | Optional, replaced or removed from `/settings/profile`. JPEG / PNG / WebP up to 2 MB; anything larger is downscaled in the browser before upload. Exactly one picture per member — a replacement deletes the previous file. Initials stand in whenever there is none, so the picture is never required. |
| Enum safety | Every enum (role, level, interests, goals, visibility) is a shared constant, mirrored by a SQL `check` constraint. |

The username rule changed once, after accounts already existed. Members named
under the older rule (derived by the database from their email prefix, which
turns punctuation into dashes) keep their username, their profile URL and every
link to them; the current rule decides what a *new* username may look like and
what a changed one may become. Nothing is renamed on the member's behalf.

### 4.4 Discovery

| Capability | Criteria |
| --- | --- |
| Listing | Public profiles only, excluding the viewer. |
| Filters | Search by name/username, primary role, experience level, interest, skill, city. |
| Pagination | 12 per page (max 24), with the filter state carried in the URL so a result page is shareable and back/forward works. |
| Ranking signal | Each card shows **shared skills** and **shared goals** with the viewer, and how to explain them. Never a hidden score. |

### 4.5 Tech tribes

| Capability | Criteria |
| --- | --- |
| Create | Any member can create a tribe and immediately becomes its **owner** (created by a database trigger, not by the client). |
| Find | Directory with search, category, visibility and tag filters; pagination. |
| Join a public tribe | Instant, and only ever as `role = 'member'`, `status = 'active'`. Self-promotion is impossible — the policy pins the role and there is no UPDATE policy on memberships. |
| Request a private tribe | Creates a `pending` request; only a moderator can approve or reject it. |
| Ownership rule | Exactly one active owner per tribe (enforced by a partial unique index). The owner cannot be removed and cannot have their role changed; ownership must be **transferred**, which demotes the outgoing owner to moderator. |
| Moderation | Owner and moderators approve/reject requests and remove members. A moderator cannot remove another moderator. |
| Categories and tags | 12 categories; tags are catalogue skill slugs validated by a trigger. |

### 4.6 Coworking sessions

| Capability | Criteria |
| --- | --- |
| Host a session | Title, description, start time, duration (15–480 min, in 15-minute steps), format (online / in person), capacity (2–100), topic tags. |
| Schedule validity | A session cannot start in the past or more than a year ahead, and cancelling a past session stays legal. |
| Join / leave | Through `join_cowork_session()` / `leave_cowork_session()`. The session row is locked, so **capacity can never be oversold** even if two members join at once. Joining twice does not consume two seats. |
| Participation rules | The host cannot join their own session; a cancelled or already-started session cannot be joined; a member cannot join across a block. |
| Seats | "N of M places taken" is shown honestly, and a full session says so. |
| Meeting link | Optional URL, **readable only by the host and members who joined**. Rejected for in-person sessions. |
| Participant list | Visible to the host and to participants. |
| In-person safety | An in-person session must name a public venue; a trigger rejects values that look like a private address. |

### 4.7 Trust & safety

| Capability | Criteria |
| --- | --- |
| Block | One-directional in storage, **mutual in effect**: after a block the two members cannot see each other in discovery, cannot open each other's profiles, and cannot join each other's sessions. |
| Undo a block | Requires listing your own blocked members, which the profile policy deliberately prevents. Served by a helper scoped to `auth.uid()` (migration 0002). Until 0002 is applied, the page reports the missing helper instead of showing a false empty list. |
| Report | A member can report a profile, tribe or session with a reason and optional details. A report is insertable only as the reporter and readable only by the reporter. |
| My reports | Members can see the reports they filed and their status. |

### 4.8 Dashboard

One page that answers "what now?": profile-completeness nudge, the tribes you
joined, the sessions you joined or host, and members worth meeting.

### 4.9 Community feed

The central gathering place: what members are building, learning and shipping,
with the smallest set of controls that makes it useful rather than noisy.

| Capability | Criteria |
| --- | --- |
| Composer | Text post up to 2000 characters with a live character counter, up to four topics from the same skill catalogue as profiles, tribes and sessions, and optional attribution to a tribe the author belongs to. There is no image attachment (see §7). |
| Pending / success / error | The publish button reflects the in-flight state; success clears the composer and says so; a failure keeps the text and the chosen topics and says why. |
| Views | **For You** (posts sharing a topic with the viewer's own skills, or from a tribe they belong to, or their own — most shared topics first), **Latest** (newest first) and **Tribes** (posts shared inside a visible tribe). Three genuinely different result sets, each a shareable URL. |
| Topic filter | One optional topic narrows the current view; the topic counts shown in the rail are real counts of visible posts, not a ranking. |
| Post card | Author, role, city, relative time, an "edited" marker, the post text with real line breaks and `https://` links made clickable, the topics, the tribe it was shared in, and the engagement row. Long posts collapse behind an accessible expand control. |
| Engagement | Like and private bookmark are optimistic and roll back if the write fails; the like count and comment count are read from the database. A like can never be doubled (composite primary key). |
| Comments | Every post has its own page with the thread (first 50, and it says when there are more) and a comment form. You may delete your own comment; the post author may not delete yours. |
| Edit / delete | Only the author can edit or delete their own post, enforced by policy and re-checked in the Server Action. Deleting asks first and cascades to the post's comments, likes and bookmarks. |
| Reporting | Any post can be reported through the same private trust & safety flow as profiles, tribes and sessions. |
| Abuse guard | A trigger rejects the 11th post and the 31st comment inside an hour per member. |
| Empty and error states | Every view has its own honest empty state with a next step, the rail omits modules with no real data, and a failed read says so instead of showing an empty feed. |

## 5. Core user flows

**Find a collaborator**

```
landing -> sign up -> confirm e-mail -> onboarding -> dashboard
   -> Discover -> filter by interest + skill -> open a member
   -> read shared skills/goals -> report or block if needed
```

**Start a community**

```
tribes -> create tribe (public) -> you are the owner
   -> members join instantly -> approve a private tribe's requests
   -> grant moderator -> later transfer ownership
```

**Run a working session**

```
sessions -> host a session (online, capacity 2, next week)
   -> share the link -> member B joins (seat 1 of 2)
   -> add the meeting link -> host + joined members can now see it
   -> host cancels, or the session ends
```

**Ask the community**

```
feed -> write a post ("stuck on the import pipeline")
   -> add two topics -> publish -> it appears in the feed immediately
   -> a member likes it and replies on the post page
   -> the author edits a typo, or deletes the post (which takes its
      comments and likes with it)
   -> somebody who finds it unhelpful reports it privately
```

## 6. Data model (summary)

```
auth.users ──1:1── profiles ──< profile_skills >── skills
                     │
                     ├──< tribe_memberships >── tribes
                     ├──< session_participants >── cowork_sessions ──1:1── session_meeting_links
                     ├──< posts ──< post_likes
                     │        ├──< post_comments
                     │        ├──< post_bookmarks
                     │        └──> tribes        (optional attribution)
                     ├──< user_blocks
                     └──< user_reports
```

* `profiles.id` **is** the `auth.users.id` (`on delete cascade`), so a member
  always has exactly one profile and no email is duplicated into product data.
* `tribe_memberships` carries both membership and the moderation role, with a
  partial unique index guaranteeing one active owner.
* `post_likes` and `post_bookmarks` are keyed on `(post_id, user_id)`, so a
  duplicate like or bookmark is impossible even under concurrent requests.
  Bookmarks have **no** select policy: they are private to their owner.
* Delegated reads (`v_profile_discovery`, `v_tribe_listing`,
  `v_cowork_session_listing`, `v_post_feed`, …) are `security_invoker` views, so
  RLS still applies.
* A profile picture is a row in `profiles` (`avatar_path`) plus one object in the
  `avatars` bucket. The column holds a relative key, and a `check` constraint ties
  it to the member's own folder — the file and the row cannot be separated.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the code layout and
[SECURITY.md](./SECURITY.md) for the rules behind these tables.

## 7. Non-goals for the MVP

These are **not implemented**, and there are no placeholder buttons for them:

| Out of scope | Note |
| --- | --- |
| Arabic / RTL | The product is English / LTR only. RTL is a project, not a flag; documented as deferred in ARCHITECTURE.md. |
| In-app chat or direct messages | |
| Payments or subscriptions | |
| AI member matching | Relevance is transparent: shared skills and goals, and — in the feed — a count of shared topics. |
| Notifications (e-mail or push) | Nobody is told that their post was liked or answered. |
| Profile picture moderation | Pictures can be reported like any other profile, but there is no review queue and no content scanning. Size and type are capped by the bucket; a member's picture is as public as the profile it belongs to. |
| Post images or media | The feed accepts text and topics only. Profile pictures have a bucket of their own; post media would need per-post policy and a moderation story on top. The feed deliberately ships without a preview that could not upload. |
| A "Following" feed view | There is no follow relationship in the data model, so no tab pretends to have one. |
| Nested comment threads | Replies are a flat list, which keeps a thread readable at MVP scale. |
| Editing comments | A comment can be deleted by its author, not rewritten. |
| Saved-posts page | Bookmarks are stored privately and reflected on the post, but there is no "my bookmarks" list yet. |
| Calendar sync / `.ics` export | |
| Mobile app | Responsive web only. |
| An operator/admin console | Reports are reviewed with database access. |

## 8. Success signals (not yet measured)

The MVP ships **no analytics** — there is no fabricated instrumentation. When
instrumentation is added, these are the signals worth watching:

* Members who complete onboarding after signing up.
* Themes that reach a second active member (a tribe of one is not a tribe).
* Sessions that run with at least two participants (a session of one is a
  calendar entry, not a session).
* Reports per hundred members, and how quickly they are reviewed.
