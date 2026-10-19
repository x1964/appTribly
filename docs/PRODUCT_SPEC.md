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
| Sign up / sign in with Google | One button on both the sign-in and the sign-up screen — the same control, labelled *Continue with Google* or *Sign up with Google* so the sign-up page does not leave the visitor guessing whether an account is about to be created. Pressing it hands the browser to Google; the member comes back to `GET /auth/callback`, which exchanges the code for a session and writes the same cookie the email flows write. There is no second account system and no separate profile path: the same `auth.users` trigger creates the profile row, because a Google account carries no chosen username and the trigger derives one from the e-mail prefix (the member changes it in settings). A first-time member lands on `/onboarding` and a returning one on `/dashboard`, decided from their own profile row rather than from a guess. The Google credentials live in the Supabase project, never in this app: there is no client secret in the repository or in the browser. |
| Sign in / sign out | Cookie session managed by `@supabase/ssr`. |
| Password recovery | Request a reset link, then set a new password. The code exchange happens at `GET /auth/callback`. |
| Sign-in failures worth explaining | A refused sign-in says what the member or the project owner can do about it: the project's e-mail limit for the hour, a rate limit, an address the project will not deliver to, a password that does not meet the project's rules, Google being switched off for the project, and a redirect address that is not on the project's allowed list. An error the product cannot explain falls back to a plain sentence rather than an invented cause. |
| Cancelled or abandoned Google sign-in | Comes back to `/login` as information, not as an error: nothing was created and nothing was changed, and the member can try again or use their email and password. |
| Protected routes | An unsigned visitor hitting any product route is redirected to `/login?next=<path>`, and returns there after signing in. Only same-origin relative paths are accepted, so the redirect cannot be used as an open redirect — the OAuth return route re-checks it for the same reason. |

> Google sign-in is **optional and off by default**: until the project owner
> creates a Google OAuth client and enables the provider, the button reports that
> it is not switched on and the e-mail form is unaffected. Nothing about the
> credentials lives in this repository (see [`docs/SETUP.md`](./SETUP.md) §5).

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
| Relationship | Where the viewer stands with that member is read from the database's own derived status, so the card cannot disagree with their profile: **Add friend**, *Request sent* with the way to withdraw it, *Wants to be friends* with the two answers, or **Friends** with the way to remove. A database without `0011_friendship.sql` draws no relationship control at all rather than an *Add friend* button that would fail. |

### 4.5 Tech tribes

A tribe is a **workspace**, not just a directory entry: the page has tabs for the
overview, the chat, the members, the projects and the board, and the owner gets a
settings tab. Everything is built on the same membership row.

| Capability | Criteria |
| --- | --- |
| Create | Any member can create a tribe and immediately becomes its **owner** (created by a database trigger, not by the client). |
| Find | Directory with search, category, membership and tag filters; pagination; each card shows the real member count and, once there is one, the real message count and when the last one was sent. |
| Join a public tribe | Instant, and only ever as `role = 'member'`, `status = 'active'`. Self-promotion is impossible — the policy pins the role and there is no UPDATE policy on memberships. |
| Request a private tribe | Creates a `pending` request; only a moderator can approve or reject it. |
| Invitation-only tribe | The third visibility. There is **no** self-service path at all: a moderator invites by username, the invitee is told on their dashboard and in `/tribes`, and accepts or declines. An invitation is a membership row with `status = 'invited'`, so accepting is a status change, not a second kind of membership. |
| Ownership rule | Exactly one active owner per tribe (enforced by a partial unique index). The owner cannot be removed and cannot have their role changed; ownership must be **transferred**, which demotes the outgoing owner to moderator. |
| Moderation | Owner and moderators approve/reject requests, invite and withdraw invitations, remove members and delete any chat message. A moderator cannot remove another moderator. |
| Categories and tags | 12 categories; tags are catalogue skill slugs validated by a trigger. |
| Chat | Flat, chronological, append-only messages with an optimistic send and live updates. A message can be deleted by its author or by a moderator, never edited. Paging back through history is a keyset walk. |
| Projects | What the tribe is building: a title, a description, a status (planning / active / shipped / paused), an optional https-only link, up to eight catalogue technologies, and an owner who must be a member. |
| Board | Three columns (to do / in progress / done), an optional project, an optional assignee who must be a member, an optional due date, and an honest "Overdue" marker. Any member can move a task; only its creator or a moderator can delete it. |
| Activity | Shown only from real data: the last message time on the directory card, and the message count on the overview. There is no invented "active" badge. |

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
| Report | A member can report a profile, tribe, session or post with a reason and optional details. A report is insertable only as the reporter and readable only by the reporter. |
| My reports | Members can see the reports they filed and their status. |

### 4.8 Dashboard

One page that answers "what now?": profile-completeness nudge, any tribe
invitations waiting for an answer, the tribes you joined, the sessions you joined
or host, and members worth meeting.

### 4.9 Community feed

The central gathering place: what members are building, learning and shipping,
with the smallest set of controls that makes it useful rather than noisy.

| Capability | Criteria |
| --- | --- |
| Composer | Text post up to 2000 characters with a live character counter, up to four topics from the same skill catalogue as profiles, tribes and sessions, and optional attribution to a tribe the author belongs to. There is no image attachment (see §7). |
| Pending / success / error | The publish button reflects the in-flight state; success clears the composer and says so; a failure keeps the text and the chosen topics and says why. |
| Views | **For You** (posts sharing a topic with the viewer's own skills, or from a tribe they belong to — most shared topics first, and never the viewer's own posts: a post is usually tagged with its author's skills, so their own posts would otherwise sit at the top of their own feed), **Latest** (newest first), **Following** (posts by the members the viewer follows, newest first) and **Tribes** (posts shared inside a visible tribe). A member's own posts live on their profile and in Latest and Tribes. Four genuinely different result sets, each a shareable URL. |
| Following | Any member can follow any member whose profile they can see, from that profile. Following is one-way and needs no approval, and it is **not a permission**: it grants nothing beyond putting that member's posts in the viewer's **Following** view. The button flips to *Following* and the real follower count moves with it; the profile states both counts. There is deliberately no list of who follows whom — see [SECURITY.md](./SECURITY.md#following-migration-0009). Following and **friendship** (§4.11) are separate relationships: a friend is not automatically followed, following somebody does not ask them anything, and unfollowing never ends a friendship. |
| Topic filter | One optional topic narrows the current view; the counts shown with each topic pill are real counts of visible posts, not a ranking. |
| Post card | Author, role, city, the post's age (`now`, `5m`, `3h`, `2d`, then the date — re-rendered in place as time passes, with no refresh), an "edited" marker, the post text with real line breaks and `https://` links made clickable, the topics, the tribe it was shared in, and the engagement row. Long posts collapse behind an accessible expand control. |
| Engagement | Like and private bookmark are optimistic and roll back if the write fails; the like count and comment count are read from the database. A like can never be doubled (composite primary key). |
| Comments | Every post has its own page with the thread (first 50, and it says when there are more) and a comment form. You may delete your own comment; the post author may not delete yours. |
| Edit / delete | Only the author can edit or delete their own post, enforced by policy and re-checked in the Server Action. Deleting asks first and cascades to the post's comments, likes and bookmarks. |
| Reporting | Any post can be reported through the same private trust & safety flow as profiles, tribes and sessions. |
| Abuse guard | A trigger rejects the 11th post and the 31st comment inside an hour per member. |
| Empty and error states | Every view has its own honest empty state with a next step, a section with no real data is not rendered at all (the meetup strip disappears when nothing is upcoming), and a failed read says so instead of showing an empty feed. |

### 4.10 Notifications

The bell in the top navbar: what happened while the member was away, in one
disclosure. It is a panel and not a route — there is no `/notifications` page —
so it is not an entry in the navigation shell, and a member never lands on a page
that exists only to justify an icon.

| Capability | Criteria |
| --- | --- |
| Where it lives | A bell in the top navbar, next to the focus timer, on every breakpoint. The unread count comes from the server (a count over the notification read model), so the badge is never a number the interface invented; it is refreshed on each navigation (see §7 for the deliberate absence of Realtime). |
| A nudge is not a notification | A member who has not finished their profile sees *Finish your profile to get more out of Tribly. Add your skills and what you want to collaborate on.* with a **Continue setup** link at the top of the panel, above the list and above any inbox error. Nothing happened and nobody acted, so no row is written: the card is derived from the member's own profile on every render (the same completeness rule the onboarding checklist draws, and the same threshold that screen uses to call itself finished), which is why it carries no actor, no timestamp and no unread dot, is never part of the badge, and disappears by itself once the essentials are filled in. The bell marks it too, so it is visible before the panel is ever opened: the same badge slot holds either the unread count or a green dot — the dot when, and only when, there is no number to draw, and never added to the number, because the count says what happened while the dot says something is left to do. It replaced the strip that used to sit under the top bar on every screen — one sentence, drawn once, in the place the member looks for what needs them. |
| What produces one | Seven real events, and only these: somebody **follows** you, **likes** your post, **comments** on your post, a moderator **invites** you to a tribe, a moderator **approves** your request to join one, somebody **asks to be your friend** (`0011`), and somebody **accepts** your friend request (`0011`). Each is written by a database trigger on the row that was really written, never by the interface — so a member cannot forge a notification or write into somebody else's inbox. |
| Reading it | Opening the bell loads the newest 20 and marks what it showed as read; the badge clears because the database was told so, not because the interface assumed it. Rows that were still unread when the panel opened keep a dot for that opening, so a member can see what was new. |
| The list | Each row: the actor's picture and name, what they did, and a relative timestamp. A row links to the follower's profile, the post, or the tribe. The panel says "showing the newest 20 of 34" whenever it is showing less than the member has. |
| Nothing to open, nothing drawn | A notification whose actor the member may no longer read (a block, a private profile) and one whose subject they may no longer open (a deleted post, a withdrawn invitation) are not in the list and not in the count. The badge is counted through the same read model, so the two can never disagree. |
| Repeats | A like taken back and given again, or a script looping over it, does not stack: while the member has not opened the panel, the same actor repeating the same act on the same subject is one row. After they have read it, the next act is news again. |
| Empty and error states | An inbox with nothing in it says what will land there. A database that has not had `0010_notifications.sql` applied says the database needs the update when the bell is opened — it does not draw a zero count it cannot back up. |
| A request that stops being news | A friend request leaves the bell the moment it is answered or withdrawn, and *accepted your friend request* leaves it if either member later ends the friendship. Both are tested against the relationship as it stands — the same way a tribe invitation is tested against membership — so an item the member can no longer act on is not in the list and not in the count. |

### 4.11 Friends and friend requests

Friendship is the **mutual** half of the social graph, and it is deliberately not
the same thing as following: following is one-way and needs no answer, a
friendship exists only once both members have said yes. Accepting a friend does
not follow anybody and unfollowing does not end a friendship.

| Capability | Criteria |
| --- | --- |
| Ask | Any member can ask any member they are allowed to see, from that profile, a discovery card, or a post's author menu. Asking is refused for a private profile, for somebody on either side of a block, and for yourself — re-checked in the database, not only in the interface. |
| Answer | The person asked gets `Accept` and `Decline`, both real and both one click. Accepting makes the two of them friends on both sides at once; declining removes the request with no trace kept of the refusal. Asking somebody who had already asked you completes the friendship rather than leaving two requests open — the interface says so instead of appearing to do nothing. |
| Withdraw | A request the member sent can be withdrawn at any time before it is answered. Withdrawing removes it, so the member can ask again later. |
| Remove | Either friend can end an accepted friendship, from either side. Removing is not `unfollow` and does not touch following. |
| One status, everywhere | The relationship is *derived once*, in the database (`public.friendship_status`), and read from a view column everywhere it is drawn: the profile page, a discovery card, a post's author menu and `/friends` cannot each hold a different opinion about the same pair. The four answers are `none`, `pending_outgoing`, `pending_incoming` and `friends`. |
| `/friends` | The member's own screen, in two sections: **Friends** (accepted, newest first, 12 a page with the real total) and **Requests** (waiting for the member, and waiting on somebody else). The tabs carry the real counts, so an empty section says it is empty because the count is zero. |
| The buttons never lie | Every action writes through one `security definer` function that re-derives the caller from their session, then the status is **read back** and adopted — including after a failure — so a refused action can only ever restore the truth. There is no optimistic guess, because asking can legitimately end in *friends* rather than *request sent*. |
| Private profiles | An accepted friendship lets two members read each other's private profile — that is what accepting means. A pending request lets the person **asked** read the person asking (they cannot answer a request from somebody they cannot see); it never lets the asker read the addressee, so asking is not a way around privacy. A block wins over both. |
| Counts | A profile shows the member's real friend count, and `0 friends` is drawn as zero rather than hidden. There is no list of somebody else's friends to browse: a friendship is between two members, and the only thing a third member can read about one is that count. |
| Empty and error states | Each section says what will appear there and how to start. A database without `0011_friendship.sql` says it needs the update — on the profile and on `/friends` — instead of drawing an *Add friend* button that could only fail, and draws no friend count it cannot back up. |
| Wording | Every string the member reads about friendship lives in `src/features/friends/rules.ts` (labels, relationship sentences, summaries) and the database exception names in `src/lib/errors.ts`; nothing is written twice. |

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

**Work inside a tribe**

```
tribes -> open a tribe -> Chat tab -> say hello (the message appears
   immediately, then becomes the stored row)
   -> Projects tab -> add what the tribe is building, with its owner
   -> Tasks tab -> break the next piece of work into a task, assign it,
      give it a due date -> move it across the board as it progresses
   -> Members tab -> invite somebody by username (invitation-only tribes
      have no other way in)
```

**Answer an invitation**

```
a moderator invites you by username
   -> your dashboard and /tribes both show "1 invitation waiting"
   -> you accept -> the row becomes active and the workspace opens
   -> or you decline -> the row is deleted and nobody is told why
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

**Keep reading somebody**

```
discover (or a post) -> open a member -> Follow
   -> the button reads "Following" and the real follower count moves with it
   -> their posts now appear in feed -> Following, newest first
   -> they see "started following you" in their bell, and can open your profile
      from it — which is the only way to learn who follows them
   -> Unfollow removes the edge; a block makes it inert either way, because a
      block already hides their posts everywhere
```

**Catch up on what happened**

```
a member acts: likes your post, replies to it, follows you, invites you to a
   tribe, or approves your request to join one
   -> the bell in the navbar counts it (the count is a real database count)
   -> you open the bell -> the newest 20 are listed, each linking to the
      profile, the post or the tribe
   -> opening it marks them read, so the badge clears
   -> anything you can no longer open is not in the list and not in the count:
      a blocked member's like, a deleted post, a withdrawn invitation
```

## 6. Data model (summary)

```
auth.users ──1:1── profiles ──< profile_skills >── skills
                     │
                     ├──< tribe_memberships >── tribes ──< tribe_messages
                     │                                     ├──< tribe_projects
                     │                                     └──< tribe_tasks
                     ├──< session_participants >── cowork_sessions ──1:1── session_meeting_links
                     ├──< follows         (one-way; a self-follow is refused)
                     ├──< friendships     (mutual; one row per pair, whichever way
                     │                     round it was asked)
                     ├──< notifications   (written only by triggers; read_at is the
                     │                     one column the recipient may change)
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
  partial unique index guaranteeing one active owner. Its `status` covers the whole
  life of a relationship with a tribe: `active`, `pending` (a request) and
  `invited`. There is no separate invitations table.
* `post_likes` and `post_bookmarks` are keyed on `(post_id, user_id)`, so a
  duplicate like or bookmark is impossible even under concurrent requests.
  Bookmarks have **no** select policy: they are private to their owner.
* `follows` is keyed on `(follower_id, following_id)`, so a duplicate follow is
  impossible, and a `check` constraint refuses a self-follow. It has no
  `select` policy either: the only things readable from it are the two counts
  and one yes/no question ("does this viewer follow them"), through the definer
  helpers in `0009_follows.sql`.
* `friendships` is the mutual relationship, and it is the one table in the schema
  with **no write policy and no write privilege at all**: a direct write could set
  `status = 'accepted'` and forge the other member's consent, so the four
  functions in `0011_friendship.sql` are the only writers. It holds one row per
  pair — a unique index over `least(requester_id, addressee_id)` /
  `greatest(...)` makes a duplicate impossible *in either direction*, so a
  request crossing with a request collapses onto one row — and its `status` is
  either `pending` or `accepted`. There is deliberately no `declined` row: a
  decline deletes the request, so a member cannot tell a refusal from silence.
  Its `select` policy returns only the rows the caller is part of, so "are those
  two friends?" is not a question anybody can ask about two other members.
* `notifications` records one fact per row: the recipient, the actor, the kind
  and the subject (a post or a tribe, or neither when the actor *is* the subject,
  as in a follow). It has no `insert` policy at all — the only writer is the
  definer helper the triggers in `0010_notifications.sql` call — and its
  `update` grant covers `read_at` alone, so marking a notification read is the
  only thing a member can change about one.
* `tribe_messages` is append-only (no `updated_at`, no UPDATE privilege). Its
  `client_id` plus a partial unique index on `(tribe_id, client_id)` makes a send
  idempotent, which is what lets the composer show the message before the server
  has answered and then replace it with the stored row.
* `tribe_tasks.project_id` and `tribe_tasks.assignee_id` are nullable and check
  nothing by themselves: a trigger refuses a project from another tribe and an
  assignee who is not a member, because neither can be expressed as a foreign key.
* Delegated reads (`v_profile_discovery`, `v_tribe_listing`,
  `v_cowork_session_listing`, `v_post_feed`, `v_tribe_message_list`,
  `v_tribe_project_list`, `v_tribe_task_list`, `v_tribe_invitation_list`, …) are
  `security_invoker` views, so RLS still applies.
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
| Direct messages between members | The tribe chat is scoped to a tribe, where a moderator can act on it. A private inbox needs a moderation story the MVP does not have. |
| A dark theme, and the control that would switch it | Light-only by decision: one palette, `color-scheme: light`. The design reference's moon control is not drawn, because there is nothing for it to switch. |
| A live presence counter ("N people on Tribly") | The reference's pill counts who is here *now*, which needs a presence model of its own. A count of profiles is a different number wearing the same sentence, so the chrome draws neither. |
| Editing a chat message | The chat is append-only. Deleting is offered; rewriting what somebody said is not. |
| Chat replies, reactions, threads, attachments | Each needs its own table, policy and moderation story. |
| Task dependencies, estimates, sprints | Three statuses and one assignee is what a small tribe keeps up to date. |
| Payments or subscriptions | |
| AI member matching | Relevance is transparent: shared skills and goals, and — in the feed — a count of shared topics. |
| E-mail and push notifications | In-app notifications shipped in `0010_notifications.sql`: likes, comments, new followers, friend requests and acceptances, and tribe invitations arrive in the bell. Nothing leaves the product — e-mail needs a provider, a per-member preference and an unsubscribe story. |
| Realtime notification delivery | The badge is read on each navigation, so a notification that arrives while a page is open appears the next time the member moves. No subscription to keep alive, and no badge that changes under the pointer. |
| A notifications page | The bell is a disclosure, not a route: it loads the newest 20 and says how many more there are. A full page — filters, paging, an archive — is deferred until an inbox is big enough to need one. |
| A notification for a join request, a decline or a removal | A request waiting on a moderator is the pending count on the tribe page and in the directory; declining a request deliberately records nothing (see 0001); and a removed member finds out by opening a tribe they can no longer enter. Copying any of those into the inbox would say it twice. |
| Profile picture moderation | Pictures can be reported like any other profile, but there is no review queue and no content scanning. Size and type are capped by the bucket; a member's picture is as public as the profile it belongs to. |
| Post images or media | The feed accepts text and topics only. Profile pictures have a bucket of their own; post media would need per-post policy and a moderation story on top. The feed deliberately ships without a preview that could not upload. |
| A "Following" feed view | Shipped in `0009_follows.sql`: the follow relationship now exists, so there is a Following view to fill. |
| A list of followers, or of who somebody follows | The counts are public, the lists are not. A "who follows whom" list is a relationship graph, and publishing one for every member is a privacy decision nobody has made. |
| Listing another member's friends | The count is public, the list is not. `0011` built the member's **own** friend list (`/friends`), which is caller-scoped; publishing somebody else's is the same privacy decision as publishing a follower list, and it has not been made. |
| Friends (a mutual relationship, with a request and an answer) | Shipped in `0011_friendship.sql`: one row per pair, four functions for the life cycle, one derived status and `/friends` for the member's own list and requests. |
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
