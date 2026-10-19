/**
 * Product-wide constants.
 *
 * These lists are the single source of truth shared by the UI, the Zod
 * validation schemas and the SQL check constraints. If you change a value here
 * you must ship a matching migration: the database rejects anything else.
 */

export const APP_NAME = "Tribly";
export const APP_TAGLINE = "Find your people. Build your skills. Grow together.";
export const APP_DESCRIPTION =
  "Tribly is a place for developers, designers and independent builders to find focused technology communities, join collaborative working sessions and keep each other moving forward.";

export const PRIMARY_ROLES = [
  { value: "frontend_developer", label: "Frontend Developer" },
  { value: "backend_developer", label: "Backend Developer" },
  { value: "full_stack_developer", label: "Full-Stack Developer" },
  { value: "ui_ux_designer", label: "UI/UX Designer" },
  { value: "freelancer", label: "Freelancer" },
  { value: "indie_hacker", label: "Indie Hacker" },
  { value: "product_builder", label: "Product Builder" },
  { value: "other", label: "Something else in tech" },
] as const;

export type PrimaryRole = (typeof PRIMARY_ROLES)[number]["value"];

export const PRIMARY_ROLE_VALUES = PRIMARY_ROLES.map((role) => role.value) as [
  PrimaryRole,
  ...PrimaryRole[],
];

export const EXPERIENCE_LEVELS = [
  { value: "junior", label: "Getting started (0–2 years)" },
  { value: "mid", label: "Mid-level (2–5 years)" },
  { value: "senior", label: "Senior (5+ years)" },
  { value: "lead", label: "Lead / management" },
] as const;

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]["value"];

export const EXPERIENCE_LEVEL_VALUES = EXPERIENCE_LEVELS.map(
  (level) => level.value,
) as [ExperienceLevel, ...ExperienceLevel[]];

export const PROFILE_VISIBILITY_OPTIONS = [
  {
    value: "public",
    label: "Listed in discovery",
    hint: "Members can find you in Discover and open your profile.",
  },
  {
    value: "unlisted",
    label: "Unlisted",
    hint: "You are hidden from Discover, but members who have your link can open your profile.",
  },
  {
    value: "private",
    label: "Private",
    hint: "Only you can see your profile. You can still use tribes and sessions.",
  },
] as const;

export type ProfileVisibility =
  (typeof PROFILE_VISIBILITY_OPTIONS)[number]["value"];

export const PROFILE_VISIBILITY_VALUES = PROFILE_VISIBILITY_OPTIONS.map(
  (option) => option.value,
) as [ProfileVisibility, ...ProfileVisibility[]];

export const INTEREST_OPTIONS = [
  { value: "web_development", label: "Web development" },
  { value: "mobile_development", label: "Mobile development" },
  { value: "backend_apis", label: "Backend & APIs" },
  { value: "frontend_ui", label: "Frontend & UI" },
  { value: "design_systems", label: "Design systems" },
  { value: "ui_ux_design", label: "UI/UX design" },
  { value: "devops", label: "DevOps" },
  { value: "cloud_infrastructure", label: "Cloud infrastructure" },
  { value: "databases", label: "Databases" },
  { value: "data_engineering", label: "Data engineering" },
  { value: "machine_learning", label: "Machine learning" },
  { value: "ai_applications", label: "AI applications" },
  { value: "open_source", label: "Open source" },
  { value: "developer_tools", label: "Developer tools" },
  { value: "product_management", label: "Product management" },
  { value: "startups", label: "Startups" },
  { value: "freelancing", label: "Freelancing" },
  { value: "technical_writing", label: "Technical writing" },
  { value: "security", label: "Security" },
  { value: "testing_quality", label: "Testing & quality" },
] as const;

export const COLLABORATION_GOALS = [
  { value: "pair_programming", label: "Pair programming" },
  { value: "code_review", label: "Code review partners" },
  { value: "study_group", label: "Study groups" },
  { value: "portfolio_feedback", label: "Portfolio feedback" },
  { value: "build_together", label: "Build something together" },
  { value: "mentoring", label: "Mentoring" },
  { value: "networking", label: "Networking" },
  { value: "open_source_contribution", label: "Open source contribution" },
] as const;

export const SKILL_CATEGORIES = [
  { value: "language", label: "Languages" },
  { value: "frontend", label: "Frontend" },
  { value: "backend", label: "Backend" },
  { value: "database", label: "Databases" },
  { value: "mobile", label: "Mobile" },
  { value: "ai_ml", label: "AI & ML" },
  { value: "devops", label: "DevOps & cloud" },
  { value: "design", label: "Design" },
  { value: "testing", label: "Testing" },
  { value: "tooling", label: "Tooling" },
  { value: "product", label: "Product" },
] as const;

export const TRIBE_CATEGORIES = [
  { value: "frontend", label: "Frontend" },
  { value: "backend", label: "Backend" },
  { value: "full_stack", label: "Full-stack" },
  { value: "ai_ml", label: "AI & ML" },
  { value: "design", label: "Design" },
  { value: "devops", label: "DevOps & platform" },
  { value: "mobile", label: "Mobile" },
  { value: "data", label: "Data" },
  { value: "open_source", label: "Open source" },
  { value: "freelancing", label: "Freelancing" },
  { value: "indie_hacking", label: "Indie hacking" },
  { value: "career", label: "Career & growth" },
] as const;

export type TribeCategory = (typeof TRIBE_CATEGORIES)[number]["value"];

export const TRIBE_CATEGORY_VALUES = TRIBE_CATEGORIES.map((category) => category.value) as [
  TribeCategory,
  ...TribeCategory[],
];

export const TRIBE_VISIBILITY_OPTIONS = [
  {
    value: "public",
    label: "Public tribe",
    hint: "Anyone can see the tribe and join instantly.",
  },
  {
    value: "private",
    label: "Private tribe",
    hint: "Anyone can see the tribe exists and ask to join. A moderator decides.",
  },
  {
    value: "invite_only",
    label: "Invite only",
    hint: "Only members see the tribe. Nobody can ask to join: a moderator invites them.",
  },
] as const;

export type TribeVisibility = (typeof TRIBE_VISIBILITY_OPTIONS)[number]["value"];

export const TRIBE_VISIBILITY_VALUES = TRIBE_VISIBILITY_OPTIONS.map(
  (option) => option.value,
) as [TribeVisibility, ...TribeVisibility[]];

export const SESSION_FORMATS = [
  { value: "online", label: "Online" },
  { value: "in_person", label: "In person" },
] as const;

export const SESSION_DURATION_OPTIONS = [
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "1 hour" },
  { value: 90, label: "1 hour 30 minutes" },
  { value: 120, label: "2 hours" },
  { value: 180, label: "3 hours" },
] as const;

export type SessionFormat = (typeof SESSION_FORMATS)[number]["value"];

export const SESSION_FORMAT_VALUES = SESSION_FORMATS.map((format) => format.value) as [
  SessionFormat,
  ...SessionFormat[],
];

export const SESSION_DURATION_VALUES = SESSION_DURATION_OPTIONS.map(
  (option) => option.value,
) as [number, ...number[]];

/** Mirrors the `cowork_sessions_capacity_valid` constraint. */
export const SESSION_CAPACITY = { min: 2, max: 100, defaultValue: 6 } as const;

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "harassment", label: "Harassment or abuse" },
  { value: "impersonation", label: "Impersonation" },
  { value: "inappropriate_content", label: "Inappropriate content" },
  { value: "scam", label: "Scam or fraud" },
  { value: "other", label: "Something else" },
] as const;

export const REPORT_SUBJECT_TYPES = ["profile", "tribe", "session", "post"] as const;
export type ReportSubjectType = (typeof REPORT_SUBJECT_TYPES)[number];

/** Route names that must never be claimed as a username. */
export const RESERVED_USERNAMES = new Set([
  "admin",
  "api",
  "auth",
  "about",
  "dashboard",
  "discover",
  "error",
  "feed",
  "friends",
  "help",
  "login",
  "logout",
  "me",
  "members",
  "new",
  "not-found",
  "onboarding",
  "privacy",
  "settings",
  "sign-out",
  "sign-up",
  "sessions",
  "support",
  "tribly",
  "tribes",
  "terms",
]);

export const PAGINATION = {
  defaultPageSize: 12,
  maxPageSize: 24,
} as const;

/**
 * Upper bound on how many skills a profile may list. Mirrors the limit enforced
 * by `public.set_profile_skills()` in the migration.
 */
export const MAX_PROFILE_SKILLS = 15;

/**
 * Profile pictures.
 *
 * Mirrors the `avatars` bucket definition and the `profiles_avatar_path_owned_folder`
 * constraint in supabase/migrations/0005_profile_avatars.sql. The browser checks
 * first so a member gets a readable message; Storage and the database enforce
 * afterwards so posting the request directly cannot skip either check. Change one
 * and you must ship the other.
 */
export const AVATAR_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export type AvatarMimeType = (typeof AVATAR_MIME_TYPES)[number];

/** The extension stored for each accepted type. Kept narrow: the database
 * constraint only accepts exactly these three. */
export const AVATAR_FILE_EXTENSIONS: Record<AvatarMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** What the file input advertises, derived from the list above. */
export const AVATAR_ACCEPT = AVATAR_MIME_TYPES.join(",");

/**
 * Longest edge the browser downscales to before uploading. An avatar is never
 * rendered wider than 56px (the `lg` size), so this is generous even on a 3x
 * display while keeping a phone photo far below AVATAR_MAX_BYTES.
 */
export const AVATAR_MAX_EDGE = 512;

/** Tribe tags and session topics are also catalogue slugs; the tables cap them. */
export const MAX_TRIBE_TAGS = 8;
export const MAX_SESSION_TOPIC_TAGS = 6;

/**
 * Community feed limits. Mirrors the CHECK constraints and the rate-limit
 * triggers in supabase/migrations/0004_post_feed.sql — change one and you must
 * change the other.
 */
export const POST_CONTENT_LENGTH = { min: 1, max: 2000 } as const;
export const POST_COMMENT_LENGTH = { min: 1, max: 1000 } as const;
export const MAX_POST_TOPIC_TAGS = 4;

/**
 * The audience badge on a post.
 *
 * Every post in the feed is visible to signed-in members, so for now this is a
 * constant rather than a stored field. If posts ever gain a real visibility
 * column, this moves to the database (and a matching migration).
 */
export const POST_AUDIENCE_LABEL = "Everyone";

/** The only focus-session lengths a member may publish into the feed. */
export const FOCUS_POST_MINUTES = [25, 50, 90] as const;

export const POST_RATE_LIMITS = {
  /** `posts_enforce_rate_limit` rejects the 11th post in an hour. */
  postsPerHour: 10,
  /** `post_comments_enforce_rate_limit` rejects the 31st comment in an hour. */
  commentsPerHour: 30,
} as const;

/** How many comments one post page loads before it says so. */
export const POST_COMMENT_PAGE_SIZE = 50;

/**
 * Tribe slugs live at /tribes/<slug>, so route names are off limits.
 *
 * The workspace tabs sit *below* the slug (`/tribes/<slug>/chat`), so they are
 * not reserved: a tribe called "chat" at /tribes/chat cannot shadow them.
 */
export const RESERVED_TRIBE_SLUGS = new Set(["new"]);

/**
 * Tribe chat limits. Mirrors the CHECK constraint and the rate-limit trigger in
 * supabase/migrations/0007_tribe_workspace.sql — change one and you must change
 * the other.
 */
export const TRIBE_MESSAGE_LENGTH = { min: 1, max: 2000 } as const;

/** Messages the chat loads first, and per "load older" step. */
export const TRIBE_MESSAGE_PAGE_SIZE = 30;

export const CHAT_RATE_LIMITS = {
  /** `tribe_messages_enforce_rate_limit` rejects the 21st message in a minute. */
  messagesPerMinute: 20,
} as const;

/**
 * Shared projects inside a tribe. Mirrors the CHECK constraints in
 * supabase/migrations/0007_tribe_workspace.sql.
 */
export const PROJECT_STATUSES = [
  { value: "planning", label: "Planning" },
  { value: "active", label: "In progress" },
  { value: "shipped", label: "Shipped" },
  { value: "paused", label: "Paused" },
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["value"];

export const PROJECT_STATUS_VALUES = PROJECT_STATUSES.map((status) => status.value) as [
  ProjectStatus,
  ...ProjectStatus[],
];

export const TRIBE_PROJECT_TITLE_LENGTH = { min: 3, max: 80 } as const;
export const TRIBE_PROJECT_SUMMARY_LENGTH = { min: 10, max: 1000 } as const;
export const MAX_PROJECT_TECH_TAGS = 8;
export const PROJECT_REPO_URL_MAX = 200;

/**
 * Lightweight shared tasks. Mirrors the CHECK constraints in
 * supabase/migrations/0007_tribe_workspace.sql.
 */
export const TASK_STATUSES = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "done", label: "Done" },
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number]["value"];

export const TASK_STATUS_VALUES = TASK_STATUSES.map((status) => status.value) as [
  TaskStatus,
  ...TaskStatus[],
];

export const TRIBE_TASK_TITLE_LENGTH = { min: 3, max: 120 } as const;
export const TRIBE_TASK_DETAILS_LENGTH = { min: 1, max: 500 } as const;

/**
 * Notification kinds.
 *
 * Mirrors the `notifications_kind_valid` constraint in
 * supabase/migrations/0010_notifications.sql — change one and you must ship the
 * other. The database writes these rows from triggers, so a kind this list does
 * not know about is either a migration that has not been applied yet or a
 * constraint that was widened without the interface being taught what to say.
 */
export const NOTIFICATION_KINDS = [
  "follow",
  "post_like",
  "post_comment",
  "tribe_invitation",
  "membership_approved",
  "friend_request",
  "friend_accepted",
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * How a member stands with another member.
 *
 * Unlike every other list in this file, these are *derived* rather than stored:
 * `public.friendship_status()` in supabase/migrations/0011_friendship.sql reads
 * the one stored state (`public.friendships.status`, which is only ever
 * 'pending' or 'accepted') and turns it into the four answers the interface
 * needs about the viewer:
 *
 *   * `none`             — nothing between them.
 *   * `pending_outgoing` — the viewer asked and is waiting.
 *   * `pending_incoming` — the other member asked and the viewer has not answered.
 *   * `friends`          — both said yes.
 *
 * Change a value here and the switch arms in `features/friends/rules.ts` stop
 * compiling, which is the point: a new state has to be given a button.
 */
export const FRIENDSHIP_STATUSES = [
  "none",
  "pending_outgoing",
  "pending_incoming",
  "friends",
] as const;

export type FriendshipStatus = (typeof FRIENDSHIP_STATUSES)[number];

/** What a member can decide to do about a relationship, in one word. */
export const FRIENDSHIP_INTENTS = [
  "request",
  "cancel",
  "accept",
  "decline",
  "remove",
] as const;

export type FriendshipIntent = (typeof FRIENDSHIP_INTENTS)[number];

/**
 * How many rows a list on /friends loads at once.
 *
 * Requests are capped rather than paged — a member with hundreds of unanswered
 * requests is a problem the list should not hide, so the panel says how many it
 * is not showing instead of pretending the list ended.
 */
export const FRIEND_PAGE_SIZE = 12;
export const FRIEND_REQUEST_LIST_LIMIT = 50;

/**
 * How many notifications the bell panel loads in one go.
 *
 * The newest slice, not the whole inbox: the panel says how many there are in
 * total whenever it is showing fewer, so nothing is quietly hidden.
 */
export const NOTIFICATION_PAGE_SIZE = 20;

