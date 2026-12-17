# Tribly — Product spec

> **Find your people through what you love.**

The product definition, the feature set that was built, and an explicit list of
what was deliberately left out.

---

## 1. Problem

People can find content easily and people with the same interests with
difficulty. The places where a shared passion actually turns into something —
a photography walk, a book club, a five-a-side game, a study group, a first
collaboration — require finding a small number of specific people, and generic
social networks are optimised for reach rather than for small, focused,
welcoming groups. Professional networks add a second problem: they ask you to
lead with a job title before you are allowed to belong.

## 2. What Tribly is

An interest-first social discovery and community platform. Four connected
pieces:

1. **Interests** — a general catalogue of 107 interests across 16 groups,
   chosen at onboarding and editable any time. A value is a stable slug, so a
   label or emoji can change without rewriting a stored row. They are the
   vocabulary the whole product is built around.
2. **Discovery** — find members whose *interests* overlap with yours, ranked by
   the interests you actually share, with the shared interests named on every
   card instead of a hidden score.
3. **Communities (tribes)** — a community is a room for one interest
   ("Photography", "Cairo Coffee Walks"), with real membership, moderation roles
   and an ownership rule. Communities are browsable by interest from the
   directory.
4. **Sessions and IRL meetups** — time-boxed sessions with a host, a capacity and
   a participant list, either online or in a public place. An in-person meetup
   also carries an activity category and a browsable city; the `/irl` hub adds
   the line, area and free-seat filters, and a safety note. Optional meeting
   link, visible only to the host and the members who joined.

Underlying all four: **trust & safety** — blocking and reporting that are
actually enforced, not decorative.

## 3. Who it is for

| Persona | Comes to Tribly to |
| --- | --- |
| Anyone with an interest | Find other people who enjoy the same thing, and a community built around it. |
| The focused learner | Find a study group or a mentor in a specific subject, and be accountable to a small group. |
| The organiser | Grow a community around a shared interest, and delegate moderation safely. |
| The collaborator | Find someone with something in common to build, practise or explore with. |

## 4. MVP feature set

Each area below is **built and working**. Acceptance criteria are written as the
behaviour that actually ships.

### 4.1 Marketing landing page

Public, no session required. States what the product is, who it is for and what
the three core actions are. Entry points to sign up and sign in.
`src/app/(marketing)/page.tsx`. A signed-in member who opens `/` is sent
straight to `/feed`.

The composition is editorial rather than sales-led, in this order: a dark hero
whose eyebrow slot is the real member line, followed by the headline, one
supporting sentence and both entry points, the real interest band straight after
it, three example product screens, three steps, a two-sided **rule panel** —
"typical social apps" beside "Tribly", every line a shipped behaviour rather
than an advert — and one closing action.
The root element is a `<div>` because `(marketing)/layout.tsx` already owns the
page's single `<main>`.

The interest band is the real catalogue, not decoration: `InterestMarquee`
reads `INTEREST_OPTIONS` (107 entries) and `INTEREST_GROUPS` (16), draws them as
two rows travelling in opposite directions, pauses a row under the pointer, and
in the reduced-motion state keeps the same labels wrapped in place.

*Claims no fabricated metrics, testimonials or member counts.*

The only number on the page is `platform_member_count()` streamed into the hero
eyebrow by `MemberCountBar` as "3,862 people on Tribly"; a failed read, an
unapplied 0050 or a count below one renders nothing. The one illustration is
a triptych of **example screens** (discovery, a tribe,
an event) built from the live interest catalogue: it is captioned and badged as
an example, and contains no real member, photograph, count or testimonial. Motion is CSS-only, decorative and
reversible: the hero's parts arrive in sequence, sections below the fold use a
scroll-linked reveal (`.reveal-on-scroll`, only where `animation-timeline: view()`
exists), and every element's static state is its finished state. The
reduced-motion block in `globals.css` switches all of it off.

### 4.2 Authentication

| Capability | Criteria |
| --- | --- |
| Sign up | Display name, **username**, email and password. The username is chosen by the member, checked while they type, and validated again on submit; the account is created in Supabase Auth and a profile row is created by an `auth.users` trigger — never by the client. The trigger uses the username the member chose and refuses the registration when it has just been taken, so nobody is renamed behind their back. |
| Sign up / sign in with Google | One button on both the sign-in and the sign-up screen — the same control, labelled *Continue with Google* or *Sign up with Google* so the sign-up page does not leave the visitor guessing whether an account is about to be created. Pressing it hands the browser to Google; the member comes back to `GET /auth/callback`, which exchanges the code for a session and writes the same cookie the email flows write. There is no second account system and no separate profile path: the same `auth.users` trigger creates the profile row, because a Google account carries no chosen username and the trigger derives one from the e-mail prefix (the member changes it in settings). A first-time member lands on `/onboarding` and a returning one on `/feed`, decided from their own profile row rather than from a guess. The Google credentials live in the Supabase project, never in this app: there is no client secret in the repository or in the browser. |
| Sign in / sign out | Cookie session managed by `@supabase/ssr`. The form keeps the address after a refused attempt (never the password), and a wrong password and an unconfirmed address get the same sentence so the page cannot be used to discover which addresses have accounts. Repeat attempts are throttled per caller and per caller+address (`src/lib/rate-limit.ts`, best effort and per instance), with Supabase Auth's own limits underneath. |
| Password recovery | Request a reset link, then set a new password. The code exchange happens at `GET /auth/callback`. |
| Sign-in failures worth explaining | A refused sign-in says what the member or the project owner can do about it: the project's e-mail limit for the hour, a rate limit, an address the project will not deliver to, a password that does not meet the project's rules, Google being switched off for the project, and a redirect address that is not on the project's allowed list. An error the product cannot explain falls back to a plain sentence rather than an invented cause. |
| Cancelled or abandoned Google sign-in | Comes back to `/login` as information, not as an error: nothing was created and nothing was changed, and the member can try again or use their email and password. |
| Protected routes | An unsigned visitor hitting any product route is redirected to `/login?next=<path>`, and returns there after signing in. Only same-origin relative paths are accepted, so the redirect cannot be used as an open redirect — the OAuth return route re-checks it for the same reason. |

> Google sign-in is **optional and off by default**: until the project owner
> creates a Google OAuth client and enables the provider, the button reports that
> it is not switched on and the e-mail form is unaffected. Nothing about the
> credentials lives in this repository (see [`docs/SETUP.md`](./SETUP.md) §5).

### 4.3 Onboarding and profiles

A member profile is **identity and interests first**: **username, display name,
an optional profile picture, bio, interests, and what they would like to do with
others (collaboration goals)** — plus a visibility setting, the four favourite
lists the member writes themselves (§4.12), and the identity fields the account
editor collects (§4.13). There is no job title, experience level, skills list or
portfolio link to fill in.

| Capability | Criteria |
| --- | --- |
| Onboarding | A new member is prompted to complete the essentials; `/settings/profile` edits them afterwards. |
| Username rules | Chosen by the member at sign-up: 3–24 characters of lowercase letters, numbers and underscores, starting and ending with a letter or number, and **route names are reserved** so `/<username>` can never collide with a real page. The field checks availability as the member types and the server checks again on submit. Uppercase and padding are normalised (and said so), never silently replaced by a different name. |
| Visibility | `public` (listed in Discover), `unlisted` (reachable by link only), `private` (owner only). |
| Profile shape | **Interests, bio and a picture are the whole profile.** The old technical fields (primary role, experience level, skills, GitHub and portfolio links) were removed from the interface *and* the schema in `0031_remove_tech_catalogue.sql`, so there is no second, half-wired vocabulary. |
| Verification | An emerald verification icon appears only beside the display name on the profile page, and only when the persisted `verified_at` status was approved by a platform administrator. Platform admins search for a member by username/display name in `/admin` to approve or revoke it. Members cannot set it through profile editing; `0037_profile_verification.sql` adds the protected status and admin-only database functions. |
| Profile picture | Optional, replaced or removed from `/settings/profile`. JPEG / PNG / WebP up to 2 MB; anything larger is downscaled in the browser before upload. Exactly one picture per member — a replacement deletes the previous file. Initials stand in whenever there is none, so the picture is never required. |
| Enum safety | Every enum (interests, goals, visibility) is a shared constant, mirrored by a SQL `check` constraint. Constants may be *widened* by a new migration (0016 interests, 0017 collaboration goals) but never silently narrowed, so every stored value stays valid. |
| Two editors | `/settings/profile` edits the full profile — identity and goals first, with work marked optional; `/account/edit` edits identity (name, picture, bio, occupation, birthday, gender, country). Interests are edited by neither form: they are saved on their own (see the row below). Each form writes only the columns it shows, so neither can blank the other's. |
| Interests, one editor | Both screens draw the same compact **What you love** card — the member's saved interests, a real count and one button — which opens the shared interest picker (a dialog on desktop, a bottom sheet on a phone). It saves through `saveInterestsAction`, the action onboarding also uses, which writes only `profiles.interests`. Because the profile and account forms never submit interests, saving a name or a bio cannot blank them, and cancelling the dialog discards the edit. At least 3 and at most 12, enforced in the dialog and again in `interestsSchema` on the server (the maximum is also a database constraint). |

The username rule changed once, after accounts already existed. Members named
under the older rule (derived by the database from their email prefix, which
turns punctuation into dashes) keep their username, their profile URL and every
link to them; the current rule decides what a *new* username may look like and
what a changed one may become. Nothing is renamed on the member's behalf.

### 4.4 Discovery

| Capability | Criteria |
| --- | --- |
| Listing | Public profiles only, excluding the viewer. |
| Search | One free-text field — name, username, bio or city — plus interest quick chips drawn from the member's own profile interests. Chips are real `?interests=` links, so a narrowed list stays a visible, shareable URL; `goals`/`city` keys are still ignored rather than narrowing invisibly. |
| Pagination | 12 per page (max 24), with the search state carried in the URL so a result page is shareable and back/forward works. |
| Ranking signal | Each card shows the **shared interests** and **shared goals** with the viewer, and how to explain them. Never a hidden score. |
| Relationship | Where the viewer stands with that member is read from the database's own derived status, so the card cannot disagree with their profile: **Add friend**, *Request sent* with the way to withdraw it, *Wants to be friends* with the two answers, or **Friends** with the way to remove. A database without `0011_friendship.sql` draws no relationship control at all rather than an *Add friend* button that would fail. |

### 4.5 Tech tribes

A tribe is a **workspace**, not just a directory entry: the page has tabs for the
overview, the chat, the members, the projects and the board, and the owner gets a
settings tab. Everything is built on the same membership row.

| Capability | Criteria |
| --- | --- |
| Create | Any member can create a tribe and immediately becomes its **owner** (created by a database trigger, not by the client). |
| Find | Directory with search, category and membership filters; pagination; each card shows the real member count and, once there is one, the real message count and when the last one was sent. |
| Join a public tribe | Instant, and only ever as `role = 'member'`, `status = 'active'`. Self-promotion is impossible — the policy pins the role and there is no UPDATE policy on memberships. |
| Request a private tribe | Creates a `pending` request; only a moderator can approve or reject it. |
| Invitation-only tribe | The third visibility. There is **no** self-service path at all: a moderator invites by username, the invitee is told on their dashboard and in `/tribes`, and accepts or declines. An invitation is a membership row with `status = 'invited'`, so accepting is a status change, not a second kind of membership. |
| Ownership rule | Exactly one active owner per tribe (enforced by a partial unique index). The owner cannot be removed and cannot have their role changed; ownership must be **transferred**, which demotes the outgoing owner to moderator. |
| Moderation | Owner and moderators approve/reject requests, invite and withdraw invitations, remove members and delete any chat message. A moderator cannot remove another moderator. |
| Categories | Interest categories only. The technology categories a community could once carry are no longer offered to a new community; an older one keeps its stored category and the interface draws the legacy label for it, because rewriting somebody else's community would be inventing a fact. |
| Chat | Flat, chronological, append-only messages with an optimistic send and live updates. A message can be deleted by its author or by a moderator, never edited. Paging back through history is a keyset walk. |
| Projects | What the tribe is organizing: a title, a description, a status (planning / active / shipped / paused), an optional https-only link, and an owner who must be a member. |
| Board | Three columns (to do / in progress / done), an optional project, an optional assignee who must be a member, an optional due date, and an honest "Overdue" marker. Any member can move a task; only its creator or a moderator can delete it. |
| Activity | Shown only from real data: the last message time on the directory card, and the message count on the overview. There is no invented "active" badge. |
| Delete | Only the owner, from the settings tab, behind a confirmation step. `delete_community()` removes the community's posts (with their comments, likes and pictures), memberships, chat, projects, tasks, gallery and links; events are detached, not deleted. |

### 4.6 Sessions, IRL meetups and the line

There are two ways into real-world meeting. `/events` is **Events** (online and
in person), the scheduled meetups list. `/irl` is the **IRL hub**
for in-person meeting: a member picks a city, sees the activity grid with the
real number of people waiting, a "Waiting in {city}" list naming the plans that
already have people in line, and can get in line (a plan for the next few days)
or open a real meetup. The line asks which city, activity, days, times
and areas work for them, and the database returns other members whose live line
overlaps. `/events?format=in_person` is not a second screen: `format` is an
ordinary filter on the one scheduled list, so an old link opens that list
narrowed to in-person rows. There is no second meetup table, route or
participation path for scheduled meetups.

| Capability | Criteria |
| --- | --- |
| Host a session | Title, description, start time, duration (15–480 min, in 15-minute steps), format (online / in person), activity category, capacity (2–100). An in-person meetup also names a **city or area**, a public venue and optionally one of the four shipped cover illustrations; with no choice the card uses the illustration that matches the activity, or a branded fallback. |
| Review before going live | Every member-submitted event is created `pending` and stays invisible to everybody except its host, platform admins and the owning community's managers. The admin console's Events tab lists the queue oldest-first; **Approve** publishes it (`scheduled`) and notifies every reachable member with an `event_live` notification, **Reject** deletes the submission and tells the host with `event_rejected`. Both run inside `admin_review_session()`, which re-derives the admin from `auth.uid()` and writes an `admin_actions` audit row. A host can still edit or cancel a pending event; only the review function may move it to `scheduled`. |
| Activity category | One of the fifteen `SESSION_CATEGORIES` values — coworking, coffee, study, outdoors, games, creative, community, food, wellness, padel, movie night, reading, dance, music or trivia. A stable slug in the database, a label and an icon in the interface. Existing rows are `coworking`. The `/irl` grid deliberately draws ten of them as cards; the other five still have their own activity screen. |
| IRL discovery | Category chips, a search across title, description, city and venue, an area select built only from cities that currently have an upcoming meetup, rolling date windows (next 7 or 30 days), a free-seat toggle and the Upcoming / Past / Hosting / Joined views. Every control is a real query parameter, so a filtered view is a shareable URL that works without JavaScript. |
| Three views | Cards, Calendar and Schedule are three presentations of the same filtered query, selected with `?view=` and carried through every search, filter and month link. Cards remains the default; no view has its own data source. |
| Calendar | A real month grid. The month label and count come from the rows, previous/next cross year boundaries, the grid draws four to six weeks with correct leading and trailing days, leap years and year transitions, and today and the selected day are distinct. A day shows compact event labels on desktop and dots on mobile; selecting it lists the events with time, category, place, host, seats, state and a join control. An empty day says "Nothing happening on this day" and offers the card view. |
| Schedule | A chronological agenda grouped by day, soonest first (newest first in Past), using the same rows and join controls as the calendar's day list. |
| Search | A separate GET search form covers title, description, city, venue and host name, and keeps the active filters, view and month when it submits. |
| Calendar export | `/events/calendar.ics?month=YYYY-MM` returns a valid RFC 5545 `.ics` for the exact UTC month and the same filters, built only from rows the caller may read. A month with no events disables the download instead of presenting an empty file as a success. |
| Route names | `/events` owns the directory, `/events/[id]` the detail page and `/events/new` the form. `/events/create`, `/events/[id]/edit` and `/events/my-events` forward to them, and `/sessions` (with every path under it) forwards to `/events` with the filters, view and month preserved. `/events/[id]/edit` lands on the host-only inline edit panel and My Events on the existing Joined lens; there is no second directory, detail page or form. |
| The line flow | City → activity → days → time of day (optional) → areas. Every screen lives under `/irl/meetups`, and the answers travel in the query string, so every step is a shareable URL and Back works. The final screen draws the city map and real area chips; "Get in line" writes one row per member. |
| Activity screen | Each activity card opens `/irl/meetups/[activity]?city=<city>`, which shows the activity's own sentence, the real number of other members waiting for it in that city, the viewer's saved line when it matches (with "Open my line", "Change when or where" and "Leave the line"), the real upcoming meetups, the safety note and the game. The card state is one of "You're in line", "Meetup available" (only when a real upcoming meetup exists) or "Join the queue"; when the queue table is missing the card says the line is not available rather than offering a join that would fail. |
| Meetups on an activity screen | The next upcoming in-person meetups for that activity and area, soonest first, each with its real seat count and a join/leave control. They are the same `cowork_sessions` rows as `/events`, read through `v_cowork_session_listing`; joining goes through `join_cowork_session()`. "Host a meetup" opens the existing form with the activity and area prefilled. An empty list says no meetup is scheduled yet and offers hosting the first one. |
| Meetups on Home | The feed shows the next six real upcoming in-person meetups with the exact real total; "Open IRL" opens `/irl`. Each card carries the title, activity, cover or the activity's fallback, local start time with zone, city and public venue, host, confirmed going count and interested count when available, plus Interested/Going. Cancelled, online and past rows never appear. A successful read with no eligible meetups renders nothing at all — no heading, count, "Open IRL"/"Hide" or empty state. A failed read is still reported as a failure. **Hide** collapses a non-empty section to a "Show meetups" control and deletes nothing. |
| Interested and Going | **Going** is a confirmed seat written by `join_cowork_session()` and counts against capacity. **Interested** is a personal row in `session_interests`, takes no seat and can be withdrawn. They are mutually exclusive in one transaction: joining removes interest, and asking to be interested while already going is refused. Both writes are idempotent and the card re-reads the real counts afterwards. Nobody can read another member's interest row; only the aggregate is shown. |
| Meetups on IRL | When the chosen city really has upcoming in-person meetups, `/irl` draws the next four under the activity grid with the exact total, a "See all" link to `/events?city=<city>` (online sessions have no city), and the full MeetupCard (Interested/Going/detail). A real empty result and a failed read both render nothing at all: no heading, no count, no link and no reserved space. |
| Waiting on IRL | `/irl` names the plans that already have people in line for the chosen city. Each row is a real aggregate count from `irl_activity_waiting_counts()`, which never includes the viewer, and opens that activity's screen; the viewer's own live plan is drawn first with "You're in line" and opens the waiting screen, even when nobody else is waiting. When there are no rows, the section renders nothing. The list also renders nothing when the count read fails or the queue table is missing — the hub's own unavailable alert is the only thing drawn. It never names another member: the queue row is readable only by its owner and the list is an aggregate. |
| Meetup card | Title, activity, optional host, cover or branded fallback, countdown, local weekday/date/time and short zone name, city and public venue, real going and interested counts, and Interested/Going. The exact UTC instant is in the time's `title`. The countdown is never negative and disappears once the meetup starts; an invalid date says so instead of inventing one. Optional facts are omitted when the row has nothing to say. |
| Connection game | `/irl/connection-game` is an optional conversation starter with two modes — **Together** for the people in the room, **On my own** for the minutes before — and original prompts only. Previous, Next and Shuffle are real controls; nothing is stored, no profile data is read and no permission is requested. Every prompt can be passed on, which the card states. |
| My IRL | `/irl/my-activity` shows three real lists, scoped to the caller by RLS: the place in line (an **interest**, with "Open my line", "Change" and "Leave the line"), joined upcoming in-person meetups (a **confirmed seat**, with "Leave" to free it) and hosted upcoming meetups (the **organizer**, including a cancelled one, linking to its management controls). An empty list says so and offers the next real action; a failed read is an error, never an empty list. |
| IRL meetup routes | `/irl/meetups/create` forwards to `/events/new`; an id under `/irl/meetups` that is not an activity forwards to `/events/[id]`. They exist so IRL-shaped links resolve; the events system remains the only directory, detail and creation form. |
| One live place | A member has at most one live line row. Getting in line again upserts it and moves the place to the new plan; leaving deletes it. A row expires after 12 hours (`IRL_LINE_TTL_HOURS`) and stops counting, so a line is a plan for the next few days, not a permanent status. |
| Matching | Same city, same activity, at least one shared area, at least one shared day, and overlapping time of day unless either side left time open. Private profiles and blocked pairs are excluded, the caller is never returned, and the list is capped at 24. The database function re-derives the caller from `auth.uid()`; no parameter can ask for somebody else's matches. |
| Real counts only | The activity cards say how many *other* members are waiting in that city, and the day cards how many chose that day. A failed read says the count is unavailable instead of drawing a zero; a real zero says nobody is waiting yet. |
| Waiting screen | "You're in line" shows the plan, the real matched members (name, avatar, shared area and days), a "Leave the line" action, "invite friends" (native share or a copied `/irl` link) and a "Check now" refresh. The page re-reads every 20 seconds while visible; it says so rather than implying live presence. |
| Ordering | Upcoming meetups are soonest first; past and personal views are newest first. Ordering is deterministic by `(starts_at, id)`. |
| Schedule validity | A session cannot start in the past or more than a year ahead, and cancelling a past session stays legal. |
| Join / leave | Through `join_cowork_session()` / `leave_cowork_session()`. The session row is locked, so **capacity can never be oversold** even if two members join at once. Joining twice does not consume two seats; the database returns the same membership. |
| Participation rules | The host cannot join their own session; a cancelled or already-started session cannot be joined; a member cannot join across a block. |
| Seats | "N of M seats left" is shown honestly, a full meetup says so, a finished one says how many joined, and a cancelled one says it has no seats. |
| Meeting link | Optional URL, **readable only by the host and members who joined**. Rejected for in-person sessions. |
| Participant list | Visible to the host and to participants. Everyone else sees the real joined count, not names. |
| In-person safety | An in-person meetup must name a public venue; a trigger rejects values that look like a private address. The city is a coarser discovery field, never a home address. The detail page carries a one-line safety note and the existing private report flow. |
| Empty, error and past states | A skeleton covers the initial read; a failed read says so instead of drawing an empty list; an empty filtered view offers a reset; hosting/joined/past have their own empty copy; cancelled, full, joined, hosting and finished meetups each have a distinct state on the card and detail page. A line with no matches says the member is first rather than looking broken. |
| Migration state | `0023_irl_meetup_categories.sql` adds `activity_category`, `city`, the area trigger and the extra read-model columns. `0024_irl_line.sql` adds the line table, its own-row policy, the count reads and `irl_line_matches()`. `0029_meetup_interest.sql` adds `cover_key`, `session_interests`, `set_session_interest()`, the re-created join function and the appended view columns. `0030_irl_activity_categories.sql` widens the activity checks to the fifteen categories. All are authored and parsed here but **have not been applied to the hosted project**; until 0024 is applied, the where screen disables join and reports that the line is not available; until 0029 is applied, interest counts and controls are omitted and meetup create/edit reports the missing migration; until 0030 is applied, the six new categories are rejected. |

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
or host, and members worth meeting. It remains available at `/dashboard` for a
direct visit, but authentication and onboarding land on the feed (§4.9) instead.

### 4.9 Community feed

The central gathering place: what members are building, learning and shipping,
with the smallest set of controls that makes it useful rather than noisy. It is
the composer and the posts, and nothing else: recommending *people* is Discover's
job (§4.4), so the feed carries no "members to meet" strip. The recommendation
query behind that strip was never removed — Discover still owns it and still uses
it; only its copy inside the feed is gone.

| Capability | Criteria |
| --- | --- |
| Composer | A single prompt row that opens into one field with an icon toolbar. The toolbar carries the focus session (**Off**, **25m**, **50m**, **90m**), the picture picker (up to four pictures), the optional community attribution, the live character counter against the 2000-character limit, discard, close and publish. The optional panel stays mounted while closed, so switching never drops a choice, and a validation failure re-opens the panel that owns the error. |
| Pictures | A member may attach up to four pictures to a post. JPEG, PNG or WebP, up to 2 MB each; a large photo is downscaled in the browser before upload, and the whole set has to fit in one request. The pictures are stored in a **private** bucket and drawn as short-lived signed URLs, so there is no public picture link. One picture is drawn wide, several as a grid. A picture on a post is visible exactly when the post is. The author may take a picture off the post, or add more, from the post's own editor. |
| Pending / success / error | The publish button reflects the in-flight state; success clears the composer and says so; a failure keeps the text and any chosen pictures and says why. |
| Views | **Global** (every visible post on the site, newest first), **Country** (posts by members whose profile country is the viewer's own saved country), **City** (the same for the viewer's own saved city), **Communities** (posts shared inside a visible community), **Connections** (posts by the viewer's friends) and **Just You** (the viewer's own posts). Six genuinely different result sets, each a shareable URL; Global is the default and is the whole site, while each other view narrows it with one predicate. The two place pills are named after the viewer's profile and are omitted until that value is saved — no country or city is hardcoded. |
| Following | Any member can follow any member whose profile they can see, from that profile. Following is one-way and needs no approval, and it is **not a permission**: it grants nothing at all beyond the relationship and its counts — the feed is scoped by place, community and friendship, not by follows. The button flips to *Following* and the real follower count moves with it; the profile states both counts. There is deliberately no list of who follows whom — see [SECURITY.md](./SECURITY.md#following-migration-0009). Following and **friendship** (§4.11) are separate relationships: a friend is not automatically followed, following somebody does not ask them anything, and unfollowing never ends a friendship. |
| Post card | Author, city, the post's age (`now`, `5m`, `3h`, `2d`, then the date — re-rendered in place as time passes, with no refresh), an "edited" marker, the post text with real line breaks and `https://` links made clickable, the community it was shared in, and the engagement row. Long posts collapse behind an accessible expand control. |
| Engagement | Like and private bookmark are optimistic and roll back if the write fails; the like count and comment count are read from the database. A like can never be doubled (composite primary key). |
| Comments | Every post has its own page with the thread (first 50, and it says when there are more) and a comment form. You may delete your own comment; the post author may not delete yours. |
| Edit / delete | Only the author can edit or delete their own post, enforced by policy and re-checked in the Server Action. Deleting asks first and cascades to the post's comments, likes and bookmarks. |
| Reporting | Any post can be reported through the same private trust & safety flow as profiles, tribes and sessions. |
| Abuse guard | A trigger rejects the 11th post and the 31st comment inside an hour per member. |
| Empty and error states | Every view has its own honest empty state with a next step (the Meetups section shows its empty state when nothing is upcoming, and Hide is a view preference rather than deleted data), and a failed read says so instead of showing an empty feed. |

### 4.10 Notifications

The bell in the top navbar: what happened while the member was away, in one
disclosure. It is a panel and not a route — there is no `/notifications` page —
so it is not an entry in the navigation shell, and a member never lands on a page
that exists only to justify an icon.

| Capability | Criteria |
| --- | --- |
| Where it lives | A bell in the top navbar, on every breakpoint. The unread count comes from the server (a count over the notification read model), so the badge is never a number the interface invented. Supabase Realtime keeps it current while the tab is open; a tab becoming visible, a reconnect, and every navigation each ask the server again. The badge caps at **99+**, hides at zero, and updates after a per-row read or **Mark all as read** without a page reload. |
| A nudge is not a notification | A member who has not finished their profile sees the completeness nudge with a **Continue setup** link at the top of the panel, above the list and above any inbox error. Nothing happened and nobody acted, so no row is written: the card is derived from the member's own profile on every render (the same completeness rule the onboarding checklist draws, and the same threshold that screen uses to call itself finished), which is why it carries no actor, no timestamp and no unread dot, is never part of the badge, and disappears by itself once the essentials are filled in. The bell marks it too, so it is visible before the panel is ever opened: the same badge slot holds either the unread count or a green dot — the dot when, and only when, there is no number to draw, and never added to the number, because the count says what happened while the dot says something is left to do. It replaced the strip that used to sit under the top bar on every screen — one sentence, drawn once, in the place the member looks for what needs them. |
| What produces one | Nine real events, and only these: somebody **follows** you, **likes** your post, **comments** on your post, a moderator **invites** you to a tribe, a moderator **approves** your request to join one, somebody **asks to be your friend** (`0011`), somebody **accepts** your friend request (`0011`), a circle owner **adds you to a circle** (`0022`), and a friend **sends you a direct message** (`0035`). Each is written by a database trigger on the row that was really written, never by the interface — so a member cannot forge a notification or write into somebody else's inbox. A direct-message row carries the conversation id, never the message text. |
| Reading it | Opening the bell loads the newest 20 and changes nothing. A row becomes read when the member opens it, and **Mark all as read** is the explicit bulk action; the badge clears because the database was told so, not because the interface assumed it. Opening the panel never silently reads rows beyond the slice it showed. |
| The list | Each row: the actor's picture and name, what they did, and a relative timestamp. Unread rows carry a green tint and a dot; read rows do not. A row links to the follower's profile, the post, the community, the circle, the conversation, or the connection requests where a friend request is answered. The panel says "showing the newest 20 of 34" whenever it is showing less than the member has. Long names and sentences wrap instead of widening the panel. |
| Nothing to open, nothing drawn | A notification whose actor the member may no longer read (a block, a private profile) and one whose subject they may no longer open (a deleted post, a withdrawn invitation) are not in the list and not in the count. The badge is counted through the same read model, so the two can never disagree. |
| Repeats | A like taken back and given again, or a script looping over it, does not stack: while the member has not read it, the same actor repeating the same act on the same subject is one row. After they have read it, the next act is news again. A conversation gets at most one unread direct-message row per sender, so a burst of messages rings the bell once. |
| Empty and error states | An inbox with nothing in it says **You're all caught up!** and what will land there. A load failure shows the real message and a **Try again** control instead of an empty list. A database that has not had `0010_notifications.sql` applied says the database needs the update when the bell is opened — it does not draw a zero count it cannot back up. If Realtime is unavailable the bell still loads on open and re-syncs on visibility, reconnect, and navigation. |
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

### 4.12 Favourite lists on a profile

A profile says what a member does; these lists say what they like. They are the
member's own choices about themselves, and they sit on `/<username>` under the
interests they picked at onboarding — the same card, in the order Interests,
Favourite books, Favourite channels, Favourite movies & shows.

| Capability | Criteria |
| --- | --- |
| Four stored kinds, three shelves | Favourite **books**, **channels**, **movies** and **shows**. Films and shows keep separate database kinds because their shapes differ, but the profile draws them on one **Movies & Shows** shelf with separate *Movies* and *Shows* edit controls, matching the design reference. |
| Provider-backed entries | The editor searches a real catalogue: **Google Books** for books, **YouTube Data API v3** for channels, **TMDB** for films and shows. A picked entry stores the provider's stable identifier (Google Books volume id, YouTube channel id, TMDB id), its artwork URL and its public page, so a reload draws the same cover without searching again. See 0038 in `docs/ARCHITECTURE.md`. |
| Manual fallback | When a catalogue has no credential, returns nothing, or is missing a field, the member can still add an entry by hand. A hand-written entry has no artwork and no provider id; the shelf draws its initials on a tint, and the dialog says so rather than inventing a cover. |
| Interests reuse the catalogue | The Interests shelf reads `profiles.interests` — the catalogue that discovery filters by and shared-interest counts are built from — and its pencil opens the in-place interests dialog, which saves through the same action as `/settings/profile`. There is no second, free-form interests list. |
| Credentials stay server-side | `GOOGLE_BOOKS_API_KEY` (optional), `YOUTUBE_DATA_API_KEY` and `TMDB_READ_ACCESS_TOKEN` are read only by the server provider layer and the authenticated route `/api/favorites/search`. No catalogue is called from the browser and no key is a `NEXT_PUBLIC_` variable. |
| Unconfigured is said honestly | A catalogue whose variable is missing reports *search is not configured* and names the variable; it never pretends to search or returns sample data. Google Books answers light use without a key. |
| Writing | The member who owns the profile opens the shelf's editor. Up to ten rows, search to add, arrows to reorder, a remove control, and one save that replaces that list in a single request. Duplicate catalogue rows are refused by provider id, and positions are re-derived on save so removing a row closes the gap. |
| At most ten | Ten per list, enforced twice: the editor does not offer an eleventh row, and the database refuses one. |
| Shape safety | The database pins which fields each kind may carry, so a film with an author or a channel with an end year cannot be stored even through a hand-written request. Catalogue fields must agree: the provider and its id travel together, the provider must be the one that fills that shelf, and both URLs must be `https`. |
| Reading | Anyone who may read the profile sees its lists: a private profile's favourites are as private as the profile, and a block hides them from both sides. There is no separate visibility setting for a list. The table has a read policy and no write policy at all; every write goes through `security definer set_profile_favorites`, which re-derives the caller from `auth.uid()`. |
| Drawing | Every entry is drawn in a horizontally scrolling row rather than folded after five. A book cover or film poster is 90×120, a channel is a round 64px face; the caption carries the title and the credit or years the database holds. A provider entry links to its public page; a hand-written entry is plain text. |
| Missing metadata | A catalogue that sends no author, no handle or no release date produces an entry with that field null, drawn as nothing. A TMDB show has a first-air year but no last-air year, so it is drawn as one year rather than an open-ended range that would claim it is still running. |
| Empty and error states | An empty shelf is drawn for the member who owns it with an invitation that opens its editor, and skipped for everybody else. A database without `0013_profile_favorites.sql` says the lists need that update; one without `0038_profile_favorite_providers.sql` still reads and writes the 0013 fields and explains that artwork needs the newer migration. |
| TMDB attribution | Film and TV metadata and artwork come from TMDB, and the notice is visible wherever that data is drawn, as the API terms require. |
| Wording | Every string about a list (field labels, hints, placeholders, search copy, confirmations, empty states) lives in `src/features/favorites/rules.ts`, and the database exception names in `src/lib/errors.ts`. |


### 4.13 The account editor (`/account/edit`)

The identity screen, matching the design reference. It is
separate from `/settings/profile` because the two own different columns: this one
never touches an interest, a link or a visibility setting, so saving here
cannot blank the rest of the profile, and vice versa.

| Capability | Criteria |
| --- | --- |
| Blocks | Profile picture, a compact **What you love** card, Basic Information (full name, username, bio, occupation), Personal Details (birth date with a live zodiac preview, gender), Location (country, city). A white page header carries back, the title and Save; a Save Changes button ends the form. |
| Occupation | Free text, up to 80 characters, optional. Shown beside the member's name on their profile. The hint says exactly that — it makes no claim about a feature that does not exist. |
| Birth date | Required, a real calendar date, never in the future. The editor shows the zodiac sign it derives as the member types and says the sign is visible on their profile; the raw date is never rendered publicly. |
| Gender | `male` / `female` / `prefer not to say`. "Prefer not to say" is a stored answer, not a blank, so the member is never asked again; an unrecognised stored value is treated as unanswered rather than drawn. |
| Country | A full ISO 3166-1 alpha-2 selector (`src/lib/countries.ts`). The code is stored; the name is presentation. |
| City | Free text, 2–80 characters. The reference draws a dropdown, but there is no city dataset in the product, so a text field is the honest control: no list of cities is invented. |
| Interests | The same compact **What you love** card `/settings/profile` uses: saved interests, a live count and one button that opens the shared picker (dialog on desktop, bottom sheet on a phone). It sits outside the details form and saves through `saveInterestsAction`, so this form neither shows nor writes `profiles.interests` — saving a name can never blank the picks. Searchable across all 16 groups with category pills, a "Your picks" row that removes a value, at least 3 and at most 12 (maximum also a database constraint), and the count line "Select at least 3 interests · N selected". A filter only hides unselected chips and never unmounts one, and a selected chip is never hidden, so a pick cannot be lost by searching after selecting it. |
| Picture | Uploaded on its own, through `saveAvatarAction`, so a failed details save never leaves an object behind and an upload does not wait for the form. Picking a file saves immediately — there is no second "upload" button to forget. |
| Wording | Labels, hints, the counts and the zodiac wording live in the schema and rules modules the screen already imports; database exception names stay in `src/lib/errors.ts`. |
| Empty and error states | A database without `0014_profile_identity.sql` says the account editor needs that update instead of drawing a form whose Save could not land. A member with no profile row is told that saving will create one. |

### 4.14 The application shell

The signed-in chrome is one system: a desktop sidebar, a top navbar and a mobile
bottom bar, all rendered from one list
(`src/components/layout/navigation.ts`). The desktop rail follows the design
reference: **Home · Discovery · Connections · IRL · Events · Messages · Account**,
then *Your communities* and *Feedback*.

| Capability | Criteria |
| --- | --- |
| Desktop rail | `feed` ("Home") → `/feed`, `discover` ("Discovery") → `/discover`, `friends` ("Connections") → `/friends`, `irl` → `/irl`, `events` → `/events`, `messages` → `/messages`, plus the Account row for `/<own username>`. A destination is described once and every surface draws from that entry. |
| IRL and Events | IRL is the in-person hub (`/irl`): city, activity, who is waiting, the line and the real meetups. Events is the scheduled meetups list (`/events`). They share a product question about meeting people, not a route or a table, and the IRL meetup routes redirect into `/events` rather than duplicating it. |
| Messages | The viewer's own communities that have a conversation to open, read from `v_tribe_listing` where `message_count > 0` and ordered by the newest message. Each row opens that community's chat. There is no direct-message inbox; the page never pretends there is one. |
| Your communities | Up to four real active memberships from `v_tribe_listing`, each linking to its community; the section heading itself is a real link to `/tribes`. A member with no active membership gets a link to the directory, never an invented row. |
| Feedback | A real private form at `/feedback`, backed by `product_feedback` (migration `0019`). The action re-derives the author from the session; the note is readable only by its author and the operator, and is never posted to the feed. The rail carries it on desktop and the top-bar account menu carries it on a phone. |
| Account row | The existing account disclosure, styled as the reference's row: an avatar with a brand ring, the label *Account*, and the same menu (Your profile, Edit profile, Settings, Trust & safety, Sign out). It is active on `/<own>`, `/account` and `/settings`. |
| One active rule | `activeNavItemId()` resolves exactly one destination per pathname (exact match wins; prefix matches resolve longest-first). Every destination owns its own path, so the rail needs no query-string special case. A nested route lights one parent, never two. |
| Renamed, not duplicated | "Connections" is the existing `/friends` screen and model — the friendship requests and the member's own friends — renamed on the surface only. No second friendship system was created to match the label. |
| Account is your profile | Discovery is the directory of *other* people, so the Account destination is the member's own profile. A separate public directory would be a second Discovery under a different name. |
| Secondary stays reachable | Settings, Trust & safety, Edit profile and Your profile live in the account menu, and the notification bell keeps its place in the top navbar. The dashboard remains available at `/dashboard`, while onboarding and authentication now land on the feed. |
| Mobile | The bottom bar stays at exactly five — Home · Connections · IRL · Events · Account — in that order, with an icon and a truncating label per item, a 60px target, an active marker tied to the route, and safe-area padding; the product layout reserves the bar's height at the bottom of every page so no card or form action is covered. Discovery, Messages and Communities remain desktop-rail destinations, with Messages also on the mobile top bar. |
| Narrow widths | Labels shrink rather than overflow; every one of the five bottom-bar destinations stays present down to the smallest supported width. The rail collapses to icons below `lg`, with tooltips and accessible names. |
| No profile row | A signed-in account whose profile row does not exist yet cannot open Connections, IRL, Events or Account, so the bottom bar shows the three destinations that need only a session (Home · Discovery · Communities) instead of shrinking to one item. |

### 4.15 Circles

A circle is a **small shared room for friends** — the coffee people, the work
buddies, the ones you travel with — built on Connections. It is deliberately not a
community: it has no feed, no projects and no roles. Up to **24 members**
(owner included) share one chat, one album and one invite link. The design target
is the design reference.

| Capability | Criteria |
| --- | --- |
| Workspace header | The circle page opens with a back chevron, the coloured disc with its symbol, the bold name, the owner's one-line description, the real member count with the faces the viewer can read and a **View** control, the earned streak pill, and a gear. The owner also gets a share control. A circle with no description simply shows none; the streak pill is absent at zero. |
| Two tabs | **Chat** (`/friends/circles/<id>`) and **Shared Album** (`/friends/circles/<id>/album`), one segmented control. A nested circle route lights exactly one tab, resolved by `activeCircleTab()`. |
| Chat | Members-only and separate from every other conversation: it has its own table (`circle_messages`), its own Realtime filter and its own delete/reaction rules, so a circle message never appears in `/messages`, a tribe chat or a DM. Rows are drawn the reference's way — author's face and name on the left, a light bubble beneath, a small heart under it. A message that is entirely one HTTP(S) address is drawn as a bordered link pill with a globe; a word or a sentence containing a link stays text. |
| Sending | The composer is one full-width rounded field ("Type a message…") with a square send button. A send appears immediately, is replaced in place by the stored row, and a retry is harmless because `(circle_id, client_id)` is unique. Realtime is an enhancement: when it is unavailable the thread says so and keeps a manual refresh. |
| Hearts | One heart per member per message, stored as a row and counted from real rows. Pressing it is optimistic and reverts, with a message, if the database refuses. |
| Album | Any member adds a JPEG, PNG or WebP with an optional caption (200 characters). Large photos are downscaled in the browser; the bucket accepts up to 8 MiB. The grid shows the picture, caption, uploader and when it was added. The bucket is **private** and each tile is a short-lived signed URL minted for that member — there is no public album link. A picture is removed by its uploader or the circle's owner. |
| Invite link | The owner shares one link per circle from the share control; opening it shows the circle's name, line, colour, symbol and real member count, and a **Join circle** button. Any signed-in member who opens it joins, even if you are not friends. The link shows no owner identity and no member list. **Replace invite link** retires the old link immediately. |
| Who can do what | Any member reads and writes the chat, hearts messages, adds pictures and leaves. The owner also edits the name/line/colour/symbol, removes a member, replaces the link, deletes pictures and deletes the circle. Removing somebody or leaving never changes a friendship; a removed member can join again with a fresh link. The owner cannot leave while they own the circle — they delete it instead. |
| Streak | `N day(s) streak` counts the distinct UTC days on which the chat has a real message, ending today or yesterday. It is computed from stored messages; it is never seeded, incremented by opening the page, or shown when it is zero. |
| Creation | The create dialog asks for a name, an optional line, a colour and a symbol, and offers accepted friends. The owner is always the first member. Every selected friend must still be an accepted friend when the database writes the row. |
| Notifications | An owner adding a friend at creation sends one `circle_invitation` notification that opens the circle. Joining through a link sends none, because the joiner is the actor. |
| Empty and error states | An empty chat says it is empty; an empty album says it is empty; a failed read is named instead of drawn as empty. A replaced or truncated invite link says it is not valid and offers the way back. A database without `0022_circles_workspace.sql` names that migration on Connections and does not draw a create button that could only fail. |
| Wording | Notices live in `src/lib/notices.ts` and database exception names in `src/lib/errors.ts`; the labels, tabs, invite paths and streak sentence live in `src/features/circles/rules.ts`. |

> The circle workspace depends on `0022_circles_workspace.sql`, which is authored
> in this checkout but **not applied to the hosted project**. Until it is applied,
> the edited screens cannot read their new columns and the Connections page shows
> the migration notice.

### 4.16 Personality & interests assessment

A private, resumable questionnaire. It is deliberately ordinary: it asks what a
member enjoys and how they like to take part, and it never claims to diagnose,
type or scientifically measure anybody. The introduction says so before the first
question.

| Capability | Criteria |
| --- | --- |
| Profile entry point | The assessment has no primary-navigation item. The member's own profile carries a **Personality** tab with a private "Personality & Interests" section: an unstarted member sees **Take assessment**, a draft shows its real progress and **Continue assessment**, and a completed member sees a summary of the saved result with **View analysis**, Edit answers and a confirmed Retake. The tab is absent on another member's profile and no assessment query runs for them. |
| Introduction (`/assessment`) | Real counts (`12 questions across 9 short steps`), an approximate time, what is stored, who can read it, Start, and a plain "not now" way out. A member with a draft sees their real percentage and resumes it; a completed member sees their result and the Edit/Retake controls. |
| Questionnaire (`/assessment/questions`) | Seven required questions (interests with a minimum of three, goals, preferred activities, learning, participation, communication, atmosphere) and five optional ones (format, availability, group size, comfort as a newcomer, a 280-character note). Interest chips, single-choice, multi-choice and one optional text field. Progress, counter, Back, Continue and a final Review. Every Back/Continue saves; "Save and leave" keeps the draft. |
| Review and completion | The final step lists every answer with an Edit link back to its step. Completion is refused until the seven required answers exist. A second submission is refused by the database rather than creating a duplicate result. |
| Completion state (`/assessment/complete`) | The review screen hands off to its own confirmation route: the stored completion percentage, the interests recorded in the result, the way to the private result and a reminder that nothing was published. The route reads the database, so a refresh or a direct visit cannot show a completion that does not exist. Starting over keeps the previous result visible until the new attempt is completed. |
| Results (`/assessment/results`) | Completion status and percentage; interest summary with real labels; goals and activities; learning, participation, communication and atmosphere; optional format, availability, group size, newcomer comfort and note; an explicitly informal community-style reflection with the answers behind each sentence; three next actions; real community suggestions; Edit answers; Retake with confirmation; and the privacy statement. |
| Privacy | Answers are readable only by their owner. They are not copied to the profile and no public summary exists in v1. The assessment is a separate capability from profile interests. |
| Recommendations | Deterministic and explained: interest category weight 0.55, activity category 0.25, group-size fit 0.20, with skipped signals excluded and remaining weights renormalised. No category signal means no recommendation. Ties break by score, real member count, name and id. The same matcher drives `/tribes?sort=recommended`; without a completed result the directory keeps its normal order and says why. |
| Not included | Attachment styles, mental-health labels, clinical claims, invented personality scores and any "scientifically validated" wording. |

> The assessment depends on `0034_personality_assessment.sql`, which is authored
> in this checkout but **not applied to the hosted project**. Until it is applied,
> the three routes show a migration notice instead of an empty or believable
> result.

### 4.17 Public community events and RSVP

Real-world meetups that do **not** require a member account: a public landing
page and a guest registration (name, WhatsApp number, up to five interests).
Built for the first Smouha meetup
(`/meetups/smouha-meetup`, 2026-12-07); the model is generic so later events are
rows, not pages.

|| Capability | Criteria |
| --- | --- | --- |
|| Public page | `/meetups` lists published events; `/meetups/[slug]` shows title, local date/time (event timezone, Cairo), place, honest seats-left count and the RSVP form — all without a session. Arabic is the default (`?lang=en` switches); the page renders `dir="rtl"` with Noto Kufi Arabic. SEO/OG/Twitter metadata per event; WhatsApp share carries the link. |
|| Guest RSVP | Name (2–120), Egyptian mobile normalised to digits-only `20…` form, 1–5 interests from the selectable catalogue. No account, no e-mail. |
|| Database authority | `register_for_community_event()` locks the event row, enforces capacity, dedupes on `(event_id, phone)` and validates interests — a guest cannot oversell the last seat or register twice. Named errors (`EVENT_FULL`, `ALREADY_REGISTERED`, `PHONE_INVALID`, …) map to bilingual messages. |
|| Privacy | `event_registrations` has RLS with no policies and no member-facing read path: attendee names and numbers are reachable only through `admin_*` functions that re-check `is_platform_admin()` (kept for direct SQL access). The public page learns seat counts through `community_event_seats_left()`, which returns a number, never rows. |
|| Analytics | `community_event_daily_stats` counts views (once per browser session, slug only) and registrations per event-local day. No IP, fingerprint or third-party identifier is stored; Vercel Analytics stays the product-wide layer. |

> Depends on `0056_community_events.sql` (and the `0060` function-body fix),
> authored in this checkout. Until they are applied the public pages render
> their empty/not-found states — nothing invents an event or a count.

## 5. Core user flows

**Find a collaborator**

```
landing -> sign up -> confirm e-mail -> onboarding -> feed
   -> Discover -> search by name, username, bio or city -> open a member
   -> read shared interests/goals -> report or block if needed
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
feed -> write a post ("anyone up for a walk this weekend?")
   -> publish -> it appears in the feed immediately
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
   tribe or circle, approves your request to join one, or sends a direct message
   -> the bell in the navbar counts it (the count is a real database count)
   -> the count updates live while the tab is open
   -> you open the bell -> the newest 20 are listed, each linking to the
      profile, post, community, circle or conversation it is about
   -> opening a row marks that row read, or "Mark all as read" clears the rest;
      the badge follows the stored count
   -> anything you can no longer open is not in the list and not in the count:
      a blocked member's like, a deleted post, a withdrawn invitation, a
      conversation you no longer participate in
```

## 6. Data model (summary)

```
auth.users ──1:1── profiles
                     │
                     ├──< tribe_memberships >── tribes ──< tribe_messages
                     │                                     ├──< tribe_projects
                     │                                     └──< tribe_tasks
                     ├──< circles ──< circle_members
                     │        ├──< circle_messages ──< circle_message_reactions
                     │        ├──< circle_album_items
                     │        └──1:1── circle_share_links
                     ├──< session_participants >── cowork_sessions ──1:1── session_meeting_links
                     ├──< follows         (one-way; a self-follow is refused)
                     ├──< friendships     (mutual; one row per pair, whichever way
                     │                     round it was asked)
                     ├──< notifications   (written only by triggers; read_at is the
                     │                     one column the recipient may change)
                     ├──< profile_favorites (four lists discriminated by kind, ten
                     │                     entries each, written only by set_profile_favorites)
                     ├──< posts ──< post_likes
                     │        ├──< post_comments
                     │        ├──< post_bookmarks
                     │        ├──< post_images  (up to four; private bucket,
                     │        │                 visible exactly when the post is)
                     │        └──> tribes        (optional attribution)
                     ├──< user_blocks
                     └──< user_reports
```

* `profiles.id` **is** the `auth.users.id` (`on delete cascade`), so a member
  always has exactly one profile and no email is duplicated into product data.
  `occupation`, `birth_date`, `gender` and `country` sit on the same row (0014):
  a country is an ISO alpha-2 code and a gender is one of three stored values,
  while the birth date is only ever reduced to a zodiac sign before it is drawn.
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
  and the subject (a post, a tribe, a circle or a direct conversation, or neither
  when the actor *is* the subject, as in a follow). It has no `insert` policy at
  all — the only writer is the definer helper the triggers in `0010`, `0011`,
  `0022` and `0035` call — and its `update` grant covers `read_at` alone, so
  marking a notification read is the only thing a member can change about one.
* `profile_favorites` holds all four favourite lists, discriminated by `kind` and
  ordered by `position` (0–9, unique per profile and kind — which is what caps a
  list at ten). It has **no write policy and no write privilege**: the only writer
  is `set_profile_favorites(kind, items)` in `0013_profile_favorites.sql`, which
  replaces one list for the caller in one transaction. Its read policy is
  `profile_is_readable`, the same predicate as the profile itself, so a list
  inherits the profile's visibility and its blocks rather than defining a second
  answer.
* `tribe_messages` is append-only (no `updated_at`, no UPDATE privilege). Its
  `client_id` plus a partial unique index on `(tribe_id, client_id)` makes a send
  idempotent, which is what lets the composer show the message before the server
  has answered and then replace it with the stored row.
* `tribe_tasks.project_id` and `tribe_tasks.assignee_id` are nullable and check
  nothing by themselves: a trigger refuses a project from another tribe and an
  assignee who is not a member, because neither can be expressed as a foreign key.
* `circles` is owned by one profile and `circle_members` is the single membership
  boundary (owner included, 24 at most). Neither table has a write policy: the
  definer functions in `0020`/`0022` are the only writers, and each re-derives the
  caller. `circle_messages` is append-only with the same `client_id` idempotency as
  the tribe chat; `circle_message_reactions` is keyed on
  `(message_id, member_id)` so one member can only heart once;
  `circle_album_items` names a private-bucket object and never a URL;
  `circle_share_links` is one 32-hex token per circle that the owner can retire.
* Delegated reads (`v_profile_discovery`, `v_tribe_listing`,
  `v_cowork_session_listing`, `v_post_feed`, `v_tribe_message_list`,
  `v_tribe_project_list`, `v_tribe_task_list`, `v_tribe_invitation_list`,
  `v_circle_list`, `v_circle_member_list`, `v_circle_message_list`,
  `v_circle_album_item_list`, …) are `security_invoker` views, so RLS still
  applies.
* A profile picture is a row in `profiles` (`avatar_path`) plus one object in the
  `avatars` bucket. The column holds a relative key, and a `check` constraint ties
  it to the member's own folder — the file and the row cannot be separated. Circle
  album pictures follow the same row-plus-relative-key rule, but their bucket is
  private and their tiles are signed URLs, not public ones.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the code layout and
[SECURITY.md](./SECURITY.md) for the rules behind these tables.

## 7. Non-goals for the MVP

These are **not implemented**, and there are no placeholder buttons for them:

| Out of scope | Note |
| --- | --- |
| Arabic / RTL | Shipped as infrastructure in Phase 1: `profiles.locale` + `tribly_locale` cookie resolution, `src/lib/i18n/messages.ts` catalogs, `<html lang dir>` boot, the account-menu language switcher, Noto Kufi Arabic under `[dir="rtl"]`, locale-aware dates, and a logical-properties layout. Coverage grows surface by surface — new copy belongs in the catalog in both locales. |
| Direct messages between members | The tribe chat is scoped to a tribe, where a moderator can act on it. A private inbox needs a moderation story the MVP does not have. The rail's **Messages** destination is the community-chat inbox, and the page says so. |
| A dark theme, and the control that would switch it | Light-only by decision: one palette, `color-scheme: light`. The design reference's moon control is not drawn, because there is nothing for it to switch. |
| A live presence counter ("N people on Tribly") | The reference's pill counts who is here *now*, which needs a presence model of its own. A count of profiles is a different number wearing the same sentence, so the chrome draws neither. |
| Editing a chat message | The chat is append-only. Deleting is offered; rewriting what somebody said is not. |
| Chat replies, reactions, threads, attachments | Each needs its own table, policy and moderation story. |
| Task dependencies, estimates, sprints | Three statuses and one assignee is what a small tribe keeps up to date. |
| Payments or subscriptions | |
| AI member matching | Relevance is transparent: shared interests and shared goals, named on the card. |
| E-mail and push delivery | In-app notifications shipped in `0010`, `0011`, `0022` and `0035`, extended by `0078` (meetup lifecycle kinds) — likes, comments, new followers, friend requests and acceptances, tribe and circle invitations, membership approvals, direct messages and meetup updates arrive in the bell. Phase 1 added `notification_preferences` (per-category switches at Settings → Notifications) and `push_subscriptions` (per-device Web Push endpoints, owner-only RLS); the Settings page subscribes honestly and reports when no VAPID key is configured. Nothing is sent yet — a dispatcher, a VAPID keypair and a provider decision are still owed, and e-mail needs a provider, a per-member preference and an unsubscribe story. |
| Realtime notification delivery | Shipped in `0036_notifications_realtime.sql`: the bell subscribes to its own `notifications` rows, with RLS as the authorization and a recipient filter as an index hint. A count is re-read on visibility, reconnect and navigation, so a dropped socket degrades rather than silently misses news. |
| A notifications page | The bell is a disclosure, not a route: it loads the newest 20 and says how many more there are. A full page — filters, paging, an archive — is deferred until an inbox is big enough to need one. |
| A notification for a join request, a decline or a removal | A request waiting on a moderator is the pending count on the tribe page and in the directory; declining a request deliberately records nothing (see 0001); and a removed member finds out by opening a tribe they can no longer enter. Copying any of those into the inbox would say it twice. |
| Profile picture moderation | Pictures can be reported like any other profile, but there is no review queue and no content scanning. Size and type are capped by the bucket; a member's picture is as public as the profile it belongs to. |
| Post video, audio or documents | Pictures shipped in `0028_post_images.sql`: a post may carry up to four images, in a private bucket, read through signed URLs, visible exactly when the post is. **Video, audio and documents are still deferred** — they need a player, a transcoder and a moderation story a picture does not. |
| Post picture moderation | Pictures on a post can be reported like the post itself, but there is no review queue and no content scanning. Size and type are capped by the bucket, and the number of pictures is capped by the database. |
| A "Following" feed view | Deliberately not shipped. The feed is scoped by Global, the viewer's Country and City, Communities, Connections and Just You; following remains a one-way relationship, a profile count and a notification, not a feed filter. |
| Favourite cover art, and an upload for it | Shipped for catalogue entries in `0038_profile_favorite_providers.sql`: a book, channel, film or show picked from its provider stores the artwork URL and links to its public page, and the CSP allows those image hosts. A hand-written entry still draws its initials, and there is no upload — an uploaded cover would need its own bucket and moderation on top of the avatar bucket. |
| Importing favourites from Goodreads, Letterboxd or YouTube | Each needs a provider account scope and a sync story. The editor now searches those catalogues, but it does not import a member's existing shelves; the lists remain choices the member makes here. |
| Ratings or reviews for a favourite | A star is a second number per entry and a review is a second body of text; neither is in the reference, and both invite an average the product has no honest source for. |
| A city picker | The account editor's Location block matches the reference's dropdown for a country, but the city stays a text field: the design reference's city dropdown has a dataset behind it that this product does not have, and inventing a list of "trably cities" would be a control that could not offer every member's own. A city is free text of 2–80 characters. |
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
