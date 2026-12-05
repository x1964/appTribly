import type { Tables } from "@/types/database.types";
import type {
  FriendshipStatus,
  IrlDay,
  IrlTime,
  NotificationKind,
  PostAudience,
  SessionCategory,
  SessionDateWindow,
  SessionView,
} from "@/lib/constants";

/**
 * Domain view models.
 *
 * Row types come from the database read models; these types describe what a
 * feature hands to its components, so a page never has to know whether the data
 * arrived from a view, a table or an RPC.
 */

/**
 * The member's own profile row.
 *
 * `birth_date` is omitted on purpose: since 0048 the `authenticated` role has no
 * SELECT privilege on that column, so the API never returns it. `suspended_at`
 * (0058) is likewise withheld — suspension state is read only through admin
 * definer functions. `timezone` (0068) stays out too: only the Check-in
 * security-definer functions read it, so the API never has to return it — and
 * the app keeps working on a database where the migration is not applied yet.
 * The type mirrors what a query can actually read rather than the full table.
 */
export type ProfileRow = Omit<Tables<"profiles">, "birth_date" | "suspended_at" | "timezone">;

export type ProfileSummary = {
  id: string;
  username: string;
  displayName: string;
  /** Public Storage URL, or null when the member has no picture. */
  avatarUrl: string | null;
  bio: string | null;
  /** ISO 3166-1 alpha-2 code from the member's own profile (0042). */
  country: string | null;
  /** Free-text city from the member's own profile. */
  city: string | null;
  interests: string[];
  collaborationGoals: string[];
  /**
   * Number of interests the viewer and this member both picked (discovery only).
   *
   * This is the primary relevance signal — the whole point of an interest-first
   * product — so it is drawn as an explanation ("You both enjoy Photography")
   * rather than kept as a hidden score. `sharedInterestValues` holds the
   * interests themselves, so the sentence is built from real data.
   */
  sharedInterests?: number;
  sharedInterestValues?: string[];
  sharedGoals?: number;
  /**
   * Where the viewer stands with this member (discovery only, and only on a
   * database that has `0011_friendship.sql`): optional because a card that had
   * no status to read must offer nothing rather than guess "not connected".
   */
  friendshipStatus?: FriendshipStatus;
};

export type ProfileDetail = ProfileSummary & {
  visibility: string;
  createdAt: string;
  isSelf: boolean;
  /** True only when a platform administrator has approved the profile. */
  isVerified: boolean;
  /** What the member does (0014). Shown beside their name. */
  occupation: string | null;
  /** ISO 3166-1 alpha-2 code (0014); the card renders the display name. */
  country: string | null;
  /**
   * The zodiac sign derived from the member's date of birth (0014, 0048).
   *
   * The raw date never leaves the database for anybody except its owner: the
   * view carries the sign the card draws, and `viewer_birth_date()` is the only
   * read of the date itself.
   */
  zodiac: { sign: string; glyph: string; range: string } | null;
};

/**
 * The viewer's own relationship to one member, read from `v_profile_detail`.
 *
 * Kept out of `ProfileDetail` on purpose: on a database that has not received
 * `0009_follows.sql` there is no follow relationship to describe at all, and a
 * profile that carried zeroed counts would be inventing a number. The profile
 * read returns this as `null` in that case, and the interface says the database
 * needs the migration instead of drawing a control that cannot work.
 */
export type FollowState = {
  /** Whether the viewer follows this member (always false on their own profile). */
  isFollowedByViewer: boolean;
  followerCount: number;
  followingCount: number;
};

/**
 * The viewer's own friendship with one member, read from `v_profile_detail`.
 *
 * Separate from `FollowState` because the two relationships are separate: one
 * implies nothing about the other, and a screen can have one without the other.
 * Like `FollowState` it is `null` before `0011_friendship.sql` has been applied,
 * and the interface then says so instead of drawing zeroed counts.
 */
export type FriendshipState = {
  status: FriendshipStatus;
  /** Accepted friendships this member has, counted from their own side. */
  friendCount: number;
};

export type TribeSummary = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  visibility: string;
  memberCount: number;
  pendingRequestCount: number;
  viewerRole: string | null;
  viewerStatus: string | null;
  isOwner: boolean;
  ownerUsername: string | null;
  ownerDisplayName: string | null;
  createdAt: string;
  /** Messages actually stored for this tribe (0 for a tribe that never chatted). */
  messageCount: number;
  /** Timestamp of the newest message, or null when nobody has written yet. */
  lastMessageAt: string | null;
  /** The one-line introduction, or null when the owner has not written one. */
  shortDescription: string | null;
  /** Public Storage URL for the cover, or null. */
  coverUrl: string | null;
  /** Public Storage URL for the avatar, or null. */
  avatarUrl: string | null;
  country: string | null;
  city: string | null;
  websiteUrl: string | null;
  /** Social links chosen by the owner, as label => https URL. */
  socialLinks: Record<string, string>;
  /** True when joining needs the community password. Never the hash. */
  requiresPassword: boolean;
  /** True when the viewer may edit details and manage events. */
  isManager: boolean;
  /**
   * Why a community was recommended, when the directory was ordered by the
   * member's assessment. Absent for every other ordering: a card only draws a
   * reason the matcher actually produced from real category and member-count
   * facts, never a generic "recommended" badge.
   */
  match?: {
    /** 0–1 weighted fit over the signals the member answered. */
    score: number;
    reasons: string[];
  };
};

/**
 * One community shortcut in the sidebar.
 *
 * Only the fields the rail draws: the name and the link. The list is real
 * membership (`v_tribe_listing.viewer_status = 'active'`), never a suggestion.
 */
export type SidebarCommunity = {
  id: string;
  slug: string;
  name: string;
  category: string;
  /** Public Storage URL for the community's avatar, or null for the letter tile. */
  avatarUrl: string | null;
  /** True while the community has posts newer than the member's last visit (0075). */
  hasNewPosts: boolean;
};

export type TribeMember = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  status: string;
  country: string | null;
  city: string | null;
  joinedAt: string;
};

/**
 * One chat message, independent of whether it belongs to a community or a
 * direct conversation.
 *
 * The list and the composer only need these fields, so both transports share
 * one presentational implementation instead of growing a second copy of the
 * bubble, date grouping and optimistic-echo rules.
 */
export type ChatMessage = {
  id: string;
  authorId: string;
  /**
   * Idempotency key generated by the composer. A message echoed optimistically
   * and the same message arriving over Realtime share it, which is what lets the
   * list deduplicate them. Null for rows written outside the chat.
   */
  clientId: string | null;
  body: string;
  createdAt: string;
  /**
   * Author fields are nullable: the view left-joins `profiles`, and RLS decides
   * who is readable, so a message whose author has gone private stays visible
   * with the name withheld.
   */
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  isAuthor: boolean;
  /**
   * Client-only marker: true while this is a locally echoed message that the
   * database has not confirmed yet. Never set on a row read from the database.
   */
  pending?: boolean;
  /**
   * Read receipt for an outgoing direct message. Absent for community messages
   * (where the database has no read state) and for incoming messages (where a
   * receipt would describe the other person's inbox, not this one).
   */
  isRead?: boolean;
  /**
   * Circle chat only: how many members hearted the message, and whether the
   * viewer is one of them. Community and direct messages leave both absent,
   * which is how the room list knows not to draw a heart at all.
   */
  reactionCount?: number;
  reactedByMe?: boolean;
};

/** One message in a community's chat (read through `v_tribe_message_list`). */
export type TribeMessage = ChatMessage & {
  tribeId: string;
};

/** One message in a direct conversation (read through `v_direct_message_list`). */
export type DirectMessage = ChatMessage & {
  conversationId: string;
};

/** One message inside a circle (read through `v_circle_message_list`). */
export type CircleMessage = ChatMessage & {
  circleId: string;
};

/** A window of history, oldest first for display, for either kind of chat. */
export type ChatSlice = {
  messages: ChatMessage[];
  hasMore: boolean;
  /** True when the read failed, so an empty slice is not mistaken for a new chat. */
  failed?: boolean;
};

/** Community chat keeps its name for the existing page and its tests. */
export type TribeChatSlice = ChatSlice;

/** One real conversation with another member, from the viewer's side. */
export type DirectConversation = {
  id: string;
  otherId: string;
  otherUsername: string | null;
  otherDisplayName: string | null;
  otherAvatarUrl: string | null;
  lastMessage: {
    id: string;
    body: string;
    senderId: string;
    createdAt: string;
  } | null;
  lastMessageAt: string | null;
  unreadCount: number;
  /** False after unfriending or a block: history stays readable, writing stops. */
  canSend: boolean;
};

/** A friend the viewer can open a direct conversation with. */
export type MessageFriend = {
  memberId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

/** One shared project inside a tribe (read through `v_tribe_project_list`). */
export type TribeProject = {
  id: string;
  tribeId: string;
  title: string;
  summary: string;
  status: string;
  ownerId: string;
  ownerUsername: string | null;
  ownerDisplayName: string | null;
  ownerAvatarUrl: string | null;
  /** The member who added the project; may differ from its owner. */
  createdBy: string;
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
};

/** One shared task inside a tribe (read through `v_tribe_task_list`). */
export type TribeTask = {
  id: string;
  tribeId: string;
  projectId: string | null;
  projectTitle: string | null;
  title: string;
  details: string | null;
  status: string;
  assigneeId: string | null;
  assigneeUsername: string | null;
  assigneeDisplayName: string | null;
  assigneeAvatarUrl: string | null;
  createdBy: string;
  dueOn: string | null;
  createdAt: string;
  updatedAt: string;
  isCreator: boolean;
  isAssignedToViewer: boolean;
};

/** A tribe invitation waiting for the viewer to accept or decline. */
export type TribeInvitation = {
  tribeId: string;
  tribeSlug: string;
  tribeName: string;
  tribeCategory: string;
  visibility: string;
  memberCount: number;
  invitedAt: string;
  invitedByUsername: string | null;
  invitedByDisplayName: string | null;
};

/**
 * The identity the chat needs to draw a message. Kept separate from
 * `TribeMember`: Realtime delivers a message row with only an author id, so the
 * page also loads this small directory to resolve the rest without asking the
 * database again per message.
 */
export type ChatAuthor = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type CoworkSessionSummary = {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  durationMinutes: number;
  format: string;
  /** The activity kind (0023): coworking, coffee, study, outdoors, games... */
  activityCategory: string;
  /** General area for an in-person meetup; null for online or pre-0023 rows. */
  city: string | null;
  locationText: string | null;
  capacity: number;
  status: string;
  /** The illustration key chosen by the host (0029), or null for a category fallback. */
  coverKey: string | null;
  joinedCount: number;
  availablePlaces: number;
  /**
   * Real interested members (0029). Null when the deployment has not applied
   * that migration, so the interface can say "unavailable" rather than draw a
   * zero it cannot prove.
   */
  interestedCount: number | null;
  isInterested: boolean;
  isHost: boolean;
  isJoined: boolean;
  hostUsername: string | null;
  hostDisplayName: string | null;
  /** Public Storage URL for the host's picture, or null. */
  hostAvatarUrl: string | null;
  hostId: string;
  /** The community that owns the event, or null for a directory event. */
  communityId: string | null;
  communitySlug: string | null;
  communityName: string | null;
  /** Public Storage URL for the community's avatar, or null for the letter tile. */
  communityAvatarUrl: string | null;
};

/** One picture in a community gallery (read through the signed-URL read model). */
export type CommunityGalleryItem = {
  id: string;
  tribeId: string;
  authorId: string;
  objectPath: string;
  caption: string | null;
  createdAt: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  isAuthor: boolean;
  /** Signed URL minted for this viewer, or null when it could not be minted. */
  url: string | null;
};

/** One affiliated community on the Tribes tab. */
export type CommunityAffiliation = {
  tribeId: string;
  affiliatedTribeId: string;
  slug: string;
  name: string;
  category: string;
  shortDescription: string | null;
  avatarUrl: string | null;
  memberCount: number;
  createdAt: string;
};

export type SessionParticipant = {
  userId: string;
  username: string;
  displayName: string;
  /** Public Storage URL, or null when the member has no picture. */
  avatarUrl: string | null;
  joinedAt: string;
};

/**
 * The viewer's own place in an IRL line.
 *
 * One entry per member: joining a second plan replaces the first, which is what
 * keeps "you're in line" a single, true sentence. Everything in it is chosen by
 * the member on the flow's screens.
 */
export type IrlQueueEntry = {
  city: string;
  activityCategory: string;
  days: IrlDay[];
  times: IrlTime[];
  areas: string[];
  updatedAt: string;
  expiresAt: string;
};

/**
 * One member the database matched to the viewer's line.
 *
 * Only members who are themselves waiting in the same city, for the same
 * activity, in at least one shared area and on a shared day are returned. Shared
 * values are computed by the database so the interface can say *why* they match
 * instead of drawing an unexplained score.
 */
export type IrlMatch = {
  memberId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  sharedAreas: string[];
  sharedDays: string[];
  /** Empty when either side is open on time (no time preference). */
  sharedTimes: string[];
  waitingSince: string;
};

/** One live IRL line the viewer is allowed to discover in the feed. */
export type IrlFeedLine = {
  memberId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  city: string;
  activityCategory: string;
  days: IrlDay[];
  times: IrlTime[];
  areas: string[];
  sharedInterests: string[];
  friendshipStatus: FriendshipStatus;
  updatedAt: string;
};

/**
 * One live line as the Meetups surfaces draw it (0049).
 *
 * The same facts as `IrlFeedLine` plus the real total of lines that matched the
 * filter, so a section header never counts the cards it happened to receive.
 * This is a place in line - interest, not a booked seat - and the copy that
 * draws it has to keep saying so.
 */
export type IrlLiveLine = IrlFeedLine & {
  /** Real number of live lines that matched, which may exceed the page size. */
  total: number;
};

/**
 * One picture attached to a post.
 *
 * The path is the object key inside the private `post-images` bucket; the URL
 * is the short-lived signed URL minted for the member who is reading. A picture
 * whose URL could not be minted keeps its path and has no URL, so the card says
 * so instead of drawing a broken image.
 */
export type FeedPostImage = {
  id: string;
  path: string;
  url: string | null;
};

/**
 * Where a post may be read from (0045).
 *
 * `global` is either a standalone post or a community post an owner/admin
 * explicitly published. `community_only` is every community post until then.
 */
export type PostDistribution = "global" | "community_only";

export type FeedPostKind = "standard" | "check_in";

/**
 * One post in the community feed (read through `v_post_feed`).
 *
 * The author fields are nullable because the view left-joins `profiles`: RLS
 * decides who is readable, so a missing author is a real possibility the UI has
 * to be honest about rather than a type-level inconvenience.
 */
export type FeedPost = {
  id: string;
  authorId: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  authorCity: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
  isEdited: boolean;
  /** Set when the post was shared inside a tribe the author belongs to. */
  tribeId: string | null;
  tribeSlug: string | null;
  tribeName: string | null;
  likeCount: number;
  commentCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  isAuthor: boolean;
  /** Who the author shared the post with, as stored on the row. */
  audience: PostAudience;
  /** True when the author has turned comments off. */
  commentsDisabled: boolean;
  /** Where this post may be read from (0045). */
  distributionScope: PostDistribution;
  /** When a manager approved a community post for the global feed. */
  globalPublishedAt: string | null;
  /** The existing feed post kind; check-in activities point to checkInId. */
  postKind?: FeedPostKind;
  checkInId?: string | null;
  /**
   * For a check-in post: whether the viewer may open the Check-in itself
   * (0065). Absent means "not answered" — the card fails closed and offers
   * the unlock button rather than promising content it cannot show.
   */
  checkInVisible?: boolean;
  /**
   * True when the viewer is an owner/admin of a public community and may
   * therefore publish or revoke this post's global distribution.
   */
  canManagePublication: boolean;
  /** How many interests the viewer shares with the author (0015). */
  authorSharedInterests?: number;
  inViewerTribe: boolean;
  /** Non-null only for a post that started a live focus session. */
  focusDurationMinutes: number | null;
  /**
   * Where the viewer stands with the author, derived by the database. Absent on
   * a project that has not had `0011_friendship.sql` applied — the author menu
   * then draws no relationship row rather than guessing one.
   */
  authorFriendshipStatus?: FriendshipStatus;
  /**
   * True when the viewer archived this post (0074). Archived posts leave the
   * global feed views but stay on community boards, badged, until restored.
   * Absent on a database without the migration — treated as not archived.
   */
  isArchived?: boolean;
  /** The pictures attached to the post, in the order the member chose. */
  images: FeedPostImage[];
};

/** One comment on a post (read through `v_post_comments`). */
export type FeedComment = {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  content: string;
  createdAt: string;
  isAuthor: boolean;
};

/**
 * The six feed views. Each one is a genuinely different result set.
 *
 * `global` is every post the viewer may read, newest first; the place views
 * narrow it by the author's profile (`country` / `city`); `communities` keeps
 * posts shared inside a tribe; `friends` reads the database-derived friendship
 * status; `just-you` keeps only the viewer's own posts. Every scope except the
 * place views is derived from `auth.uid()` inside `v_post_feed`, so the viewer's
 * id never leaves the database.
 */
export type FeedTab =
  | "global"
  /** Authors in the viewer's own saved country. */
  | "country"
  /** Authors in the viewer's own saved city. */
  | "city"
  | "communities"
  | "friends"
  | "just-you"
  /** Only the posts the viewer archived, for restoring them. */
  | "archived";

/** One member the viewer has blocked (read through `blocked_member_summaries()`). */
export type BlockedMember = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  blockedAt: string;
};

/** One trust & safety report the viewer submitted. */
export type MyReport = {
  id: string;
  subjectType: string;
  subjectId: string;
  reason: string;
  details: string | null;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
};

/**
 * One notification in the member's inbox (read through `v_notification_list`).
 *
 * The actor is never missing: the trigger that writes a notification refuses
 * one without an actor, the view inner-joins `profiles`, and an actor the
 * viewer may no longer read — a block, a private profile — takes the row out of
 * the list instead of drawing it without a name. The tribe fields are likewise
 * resolved by the view, which only returns a tribe subject the member can still
 * open.
 */
export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  createdAt: string;
  /** When the member saw it; null while it is still unread. */
  readAt: string | null;
  actorId: string;
  actorUsername: string;
  actorDisplayName: string;
  actorAvatarUrl: string | null;
  /** `post`, `tribe`, `circle`, `conversation` and `session` name a subject; `null` means the actor is the subject. */
  subjectType: NotificationSubjectType | null;
  subjectId: string | null;
  subjectTribeSlug: string | null;
  subjectTribeName: string | null;
  subjectCircleId: string | null;
  subjectCircleName: string | null;
};

/** The things a notification can be about. `null` means the actor is the subject. */
export type NotificationSubjectType =
  | "post"
  | "tribe"
  | "circle"
  | "conversation"
  | "session";

/** Shared shape returned by every Server Action (serialisable for useActionState). */
export type ActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  /** Field-level errors keyed by the form field name. */
  fieldErrors?: Record<string, string>;
  /**
   * Values the form should keep after a failed submission, keyed by field name.
   *
   * React resets an uncontrolled form once its action resolves, so a rejected
   * sign-in would otherwise clear the address the member just typed. Only
   * non-secret input belongs here — never a password.
   */
  values?: Record<string, string>;
};

export const IDLE_ACTION_STATE: ActionState = { status: "idle" };

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

// ---------------------------------------------------------------------------
// Filters
// ---------------------------------------------------------------------------

export type DiscoveryFilters = {
  q: string | null;
  /** Interest catalogue values. The primary filter of an interest-first product. */
  interests: string[];
  goals: string[];
  city: string | null;
  page: number;
};

export type TribeFilters = {
  q: string | null;
  category: string | null;
  /** `invited` finds the tribes waiting for this member's answer. */
  membership: "all" | "joined" | "invited" | "owned";
  /**
   * `recommended` ranks the visible communities by the member's latest
   * completed assessment. It falls back to `newest` (and the page says so) when
   * there is no completed assessment to rank with.
   */
  sort: "newest" | "members" | "name" | "recommended";
  page: number;
};

export type CoworkSessionFilters = {
  q: string | null;
  format: string | null;
  /** Activity kind (0023). Null means every kind. */
  category: SessionCategory | null;
  /** General area, matched exactly; null means every area. */
  city: string | null;
  /** Rolling date window for the upcoming view. */
  within: SessionDateWindow;
  /** Only meetups with a free seat. */
  openOnly: boolean;
  when: "upcoming" | "past" | "hosting" | "joined";
  /**
   * Presentation only. Cards, Calendar and Schedule run the same query; the
   * value exists so a link can reopen the same presentation.
   */
  view: SessionView;
  /** Calendar month as `YYYY-MM`, or null for the current month. */
  month: string | null;
  page: number;
};

export type FeedFilters = {
  tab: FeedTab;
  page: number;
};
