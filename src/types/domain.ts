import type { Tables } from "@/types/database.types";

/**
 * Domain view models.
 *
 * Row types come from the database read models; these types describe what a
 * feature hands to its components, so a page never has to know whether the data
 * arrived from a view, a table or an RPC.
 */

export type ProfileRow = Tables<"profiles">;

export type ProfileSummary = {
  id: string;
  username: string;
  displayName: string;
  /** Public Storage URL, or null when the member has no picture. */
  avatarUrl: string | null;
  primaryRole: string;
  experienceLevel: string | null;
  bio: string | null;
  city: string | null;
  skillNames: string[];
  skillSlugs: string[];
  interests: string[];
  collaborationGoals: string[];
  /** Number of skills the viewer shares with this member (discovery only). */
  sharedSkills?: number;
  sharedGoals?: number;
};

export type ProfileDetail = ProfileSummary & {
  portfolioUrl: string | null;
  githubUrl: string | null;
  visibility: string;
  createdAt: string;
  /** Catalogue ids of the member's skills — used to pre-select the picker. */
  skillIds: string[];
  isSelf: boolean;
};

export type TribeSummary = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  visibility: string;
  memberCount: number;
  pendingRequestCount: number;
  viewerRole: string | null;
  viewerStatus: string | null;
  isOwner: boolean;
  ownerUsername: string | null;
  ownerDisplayName: string | null;
  createdAt: string;
};

export type TribeMember = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  status: string;
  primaryRole: string;
  experienceLevel: string | null;
  city: string | null;
  joinedAt: string;
};

export type CoworkSessionSummary = {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  durationMinutes: number;
  format: string;
  locationText: string | null;
  capacity: number;
  topicTags: string[];
  status: string;
  joinedCount: number;
  availablePlaces: number;
  isHost: boolean;
  isJoined: boolean;
  hostUsername: string | null;
  hostDisplayName: string | null;
  hostId: string;
};

export type SessionParticipant = {
  userId: string;
  username: string;
  displayName: string;
  /** Public Storage URL, or null when the member has no picture. */
  avatarUrl: string | null;
  primaryRole: string;
  experienceLevel: string | null;
  joinedAt: string;
};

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
  authorPrimaryRole: string | null;
  authorExperienceLevel: string | null;
  authorCity: string | null;
  content: string;
  topicTags: string[];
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
  /** How many of the post's topics are skills on the viewer's profile. */
  tagMatches: number;
  inViewerTribe: boolean;
};

/** One comment on a post (read through `v_post_comments`). */
export type FeedComment = {
  id: string;
  postId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  authorPrimaryRole: string;
  content: string;
  createdAt: string;
  isAuthor: boolean;
};

/** One technology topic with its real post count (read through `v_post_topic_counts`). */
export type FeedTopic = {
  slug: string;
  postCount: number;
};

/** The three feed views. Each one is a genuinely different result set. */
export type FeedTab = "for-you" | "latest" | "tribes";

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

/** Shared shape returned by every Server Action (serialisable for useActionState). */
export type ActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  /** Field-level errors keyed by the form field name. */
  fieldErrors?: Record<string, string>;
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
  role: string | null;
  experience: string | null;
  goals: string[];
  skills: string[];
  city: string | null;
  page: number;
};

export type TribeFilters = {
  q: string | null;
  category: string | null;
  tags: string[];
  membership: "all" | "joined" | "owned";
  sort: "newest" | "members" | "name";
  page: number;
};

export type CoworkSessionFilters = {
  q: string | null;
  format: string | null;
  tags: string[];
  when: "upcoming" | "past" | "hosting" | "joined";
  page: number;
};

export type FeedFilters = {
  tab: FeedTab;
  /** A single catalogue slug, or null for every topic. */
  tag: string | null;
  page: number;
};
