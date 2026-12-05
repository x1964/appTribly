import {
  POST_AUDIENCES,
  POST_CONTENT_LENGTH,
  POST_IMAGE_FILE_EXTENSIONS,
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_MAX_TOTAL_BYTES,
  POST_IMAGE_MIME_TYPES,
  type PostAudience,
  type PostImageMimeType,
} from "@/lib/constants";
import { countryLabel } from "@/lib/countries";
import { FEED_TAB_VALUES } from "@/features/feed/filters";
import type { FeedTab, TribeSummary } from "@/types/domain";

/**
 * Community feed rules.
 *
 * Pure functions only: they decide what the interface shows (whether a post can
 * be collapsed, which segments of the text are links, whose post this is). Every
 * authorization decision is made again in the database — `posts_update_own`,
 * `posts_delete_own` and the like/bookmark policies are the enforcement point,
 * and the Server Actions re-derive the caller from the verified session.
 */

/** A post longer than this is shown collapsed with an explicit expand control. */
export const POST_COLLAPSE_THRESHOLD = 600;

/**
 * Community post distribution (0045).
 *
 * These predicates decide what the interface offers. The database enforces the
 * same matrix: `posts_enforce_distribution`, the column privileges on `posts`,
 * and `publish_post_to_global()` / `remove_post_from_global()`.
 */
export type CommunityPublicationRole = "owner" | "admin" | "moderator" | "member";

/**
 * Only the community owner or an admin can approve a post for the global feed,
 * and only while the community itself is public. A moderator moderates content
 * but does not distribute it.
 */
export function canPublishCommunityPostToGlobal(input: {
  role: string | null | undefined;
  visibility: string | null | undefined;
}): boolean {
  return (
    (input.role === "owner" || input.role === "admin") && input.visibility === "public"
  );
}

/**
 * The distribution a post starts with. A standalone post is global; a community
 * post is held inside its community regardless of the author or the community's
 * privacy.
 */
export function initialDistributionScope(tribeId: string | null): "global" | "community_only" {
  return tribeId ? "community_only" : "global";
}

/** A community post that a manager approved for the global feed. */
export function isPublishedToGlobal(post: {
  tribeId: string | null;
  distributionScope: "global" | "community_only";
}): boolean {
  return post.tribeId !== null && post.distributionScope === "global";
}

export type PostContentSegment = { type: "text" | "link"; value: string };

/**
 * Splits post text into plain-text and link segments.
 *
 * Only `https://` destinations become links, and they are rendered as React
 * elements — post content is never interpreted as HTML, so nothing a member
 * writes can inject markup or a `javascript:` URL. Trailing sentence punctuation
 * is left out of the link, because "see https://x.dev." ends with a full stop
 * that belongs to the sentence.
 */
export function splitPostContent(content: string): PostContentSegment[] {
  if (!content) return [];

  const pattern = /https:\/\/[^\s<>()"']+/g;
  const segments: PostContentSegment[] = [];
  let cursor = 0;

  for (const match of content.matchAll(pattern)) {
    const index = match.index ?? 0;
    const raw = match[0];

    if (index > cursor) {
      segments.push({ type: "text", value: content.slice(cursor, index) });
    }

    let url = raw;
    let trailing = "";
    while (url.length > 0 && /[.,;:!?]$/.test(url)) {
      trailing = `${url.slice(-1)}${trailing}`;
      url = url.slice(0, -1);
    }

    segments.push({ type: "link", value: url });
    if (trailing) segments.push({ type: "text", value: trailing });
    cursor = index + raw.length;
  }

  if (cursor < content.length) {
    segments.push({ type: "text", value: content.slice(cursor) });
  }

  return segments;
}

/** True when a post is long enough to be worth collapsing. */
export function shouldCollapseContent(
  content: string,
  threshold = POST_COLLAPSE_THRESHOLD,
): boolean {
  return content.length > threshold;
}

/**
 * Shortens a post for the collapsed state without flattening its paragraphs and
 * without cutting a word in half.
 */
export function previewContent(
  content: string,
  threshold = POST_COLLAPSE_THRESHOLD,
): string {
  if (content.length <= threshold) return content;

  const cut = content.slice(0, threshold);
  const lastBreak = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf(" "));
  const head = lastBreak > threshold * 0.6 ? cut.slice(0, lastBreak) : cut;
  return `${head.trimEnd()}…`;
}

/** Only the author may edit or delete their own post (no moderation override). */
export function canManagePost(isAuthor: boolean): boolean {
  return isAuthor;
}

/** Editors must know how much room is left before the database rejects it. */
export function charactersLeft(value: string, max = POST_CONTENT_LENGTH.max): number {
  return max - value.length;
}

/** True when the value is longer than the limit the database enforces. */
export function isOverLimit(value: string, max: number): boolean {
  return value.length > max;
}

/**
 * Narrows a stored `v_post_feed.audience` value.
 *
 * `select *` returns whatever the view really holds. A project that has not
 * applied 0033 has no such column, so the mapper falls back to `everyone`
 * rather than drawing an audience the database never stored.
 */
export function isPostAudience(value: unknown): value is PostAudience {
  return (
    typeof value === "string" &&
    POST_AUDIENCES.some((audience) => audience === value)
  );
}

/**
 * True when the database has not applied the migration that adds the pictures.
 *
 * PostgREST says "that relation does not exist" in two ways: as its own code
 * (`PGRST205`) and as the Postgres code behind it (`42P01`). Both mean the same
 * thing here, and both are codes — the product never switches on error text.
 */
export function isMissingPostImagesError(
  error: { code?: string | null } | null | undefined,
): boolean {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

/** The viewer's own saved location, which scopes the two place views. */
export type FeedPlace = {
  country: string | null;
  city: string | null;
};

export const EMPTY_FEED_PLACE: FeedPlace = { country: null, city: null };

const STATIC_TAB_LABELS: Record<Exclude<FeedTab, "country" | "city">, string> = {
  global: "Global",
  communities: "Communities",
  friends: "Connections",
  "just-you": "Just You",
  archived: "Archived",
};

/**
 * The label of a feed view.
 *
 * The place views are named after **the viewer's own saved profile**, never
 * after a product default: a member in Egypt sees "Egypt", a member in Portugal
 * sees "Portugal", and a member who has not set one does not see the pill at all
 * ({@link availableFeedTabs}). "Country" and "City" are fallbacks for a caller
 * that has no profile yet, not locations.
 */
export function feedTabLabel(tab: FeedTab, place: FeedPlace = EMPTY_FEED_PLACE): string {
  if (tab === "country") return countryLabel(place.country) ?? "Country";
  if (tab === "city") return place.city?.trim() || "City";
  return STATIC_TAB_LABELS[tab];
}

/** Whether the viewer has the saved value a place view needs. */
export function feedTabAvailable(tab: FeedTab, place: FeedPlace): boolean {
  if (tab === "country") return countryLabel(place.country) !== null;
  if (tab === "city") return Boolean(place.city?.trim());
  return true;
}

/**
 * The pills the feed may draw, in the product's fixed order.
 *
 * A place view is omitted — not disabled and not filled with a default — when
 * the viewer has not saved that part of their profile. Offering "Egypt" to
 * everybody would be a hardcoded location; offering an empty "Country" pill
 * would be a control that cannot do what it says.
 */
export function availableFeedTabs(place: FeedPlace): FeedTab[] {
  return FEED_TAB_VALUES.filter((tab) => feedTabAvailable(tab, place));
}

/** The sentence under/inside a view pill, in the member's own place names. */
export function feedTabHelp(tab: FeedTab, place: FeedPlace = EMPTY_FEED_PLACE): string {
  if (tab === "country") {
    return `Posts by members whose profile country is ${feedTabLabel("country", place)}.`;
  }

  if (tab === "city") {
    return `Posts by members whose profile city is ${feedTabLabel("city", place)}.`;
  }

  const help: Record<Exclude<FeedTab, "country" | "city">, string> = {
    global: "Every post on Tribly, newest first.",
    communities: "Only posts that were shared inside a community you can see.",
    friends: "Posts from members you are connected with.",
    "just-you": "Only the posts you wrote.",
    archived: "Posts you archived. Restore one anytime.",
  };
  return help[tab];
}

/**
 * The migration that adds `author_country` to `v_post_feed`.
 *
 * Named in the feed when the hosted project has not applied it: the country view
 * is the only query that touches the column, so the rest of the feed keeps
 * working, but pretending the filter worked would be worse than saying so.
 */
export const FEED_AUTHOR_COUNTRY_MIGRATION = "0018_feed_author_country.sql";

/** True for PostgREST/Postgres saying the `author_country` column is missing. */
export function isMissingAuthorCountryError(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && (error.message ?? "").includes("author_country");
}

/** The migration that adds `is_archived` to the feed views and `post_archives`. */
export const FEED_ARCHIVE_MIGRATION = "0074_post_archives.sql";

/** True for PostgREST/Postgres saying the `is_archived` column is missing. */
export function isMissingIsArchivedError(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && (error.message ?? "").includes("is_archived");
}

/** The two views of a community's posts page: the live list and the archive. */
export type TribePostsView = "posts" | "archived";

/**
 * Reads the `?view=` search param. Anything that is not exactly "archived"
 * falls back to the live list, so a crafted URL can only ever pick a view
 * that exists.
 */
export function tribePostsView(value: string | string[] | undefined): TribePostsView {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "archived" ? "archived" : "posts";
}

/** The server-created post timestamp anchors a focus post's live countdown. */
export function focusEndsAt(createdAt: string, durationMinutes: number): number | null {
  const startedAt = Date.parse(createdAt);
  if (!Number.isFinite(startedAt) || !Number.isInteger(durationMinutes) || durationMinutes <= 0) {
    return null;
  }
  return startedAt + durationMinutes * 60_000;
}

export function focusTimeLeft(createdAt: string, durationMinutes: number, now: number): number {
  const endsAt = focusEndsAt(createdAt, durationMinutes);
  return endsAt === null ? 0 : Math.max(0, endsAt - now);
}

export function focusClock(milliseconds: number): string {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1_000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

/* ---------------------------------------------------------------------------
 * Community recommendations woven into the feed
 * ------------------------------------------------------------------------ */

/**
 * A community card is shown *after* the third post, and then every five posts.
 *
 * The rhythm is the point: a suggestion should read as a discovery between two
 * posts, not as a wall of promotions. Two rules keep it honest:
 *   * nothing is inserted before the reader has seen real posts, so the feed is
 *     never opened by an advertisement;
 *   * nothing is inserted after the last post, so the feed does not *end* on a
 *     suggestion rather than on somebody's writing.
 */
export const RECOMMENDATION_AFTER_POST = 3;
export const RECOMMENDATION_SPACING = 5;

/**
 * Which posts get a recommendation after them.
 *
 * Returns post index -> recommendation index, so a caller renders
 * `recommendations.get(index)` after `items[index]`. Fewer recommendations than
 * slots is fine: the extra slots are simply not filled, and a slot is never
 * reused, so the same community cannot appear twice on one page.
 */
export function recommendationSlots(
  postCount: number,
  recommendationCount: number,
): Map<number, number> {
  const slots = new Map<number, number>();
  if (recommendationCount <= 0) return slots;

  let recommendation = 0;
  for (
    let index = RECOMMENDATION_AFTER_POST - 1;
    index < postCount - 1 && recommendation < recommendationCount;
    index += RECOMMENDATION_SPACING
  ) {
    slots.set(index, recommendation);
    recommendation += 1;
  }

  return slots;
}

/* ---------------------------------------------------------------------------
 * Pictures attached to a post
 * ------------------------------------------------------------------------ */

/** How the size limit is written whenever it is explained to a member. */
export const POST_IMAGE_MAX_LABEL = `${POST_IMAGE_MAX_BYTES / (1024 * 1024)} MB`;

/**
 * The extension stored for an accepted image type, or null when the type is not
 * one the bucket takes.
 *
 * There are exactly three values, and they are the only ones
 * `post_images_object_path` will accept (0028). This function and that
 * constraint have to agree: the constraint is what makes a key valid, this is
 * only what builds one.
 */
export function postImageExtensionFor(mimeType: string): string | null {
  return POST_IMAGE_MIME_TYPES.includes(mimeType as PostImageMimeType)
    ? POST_IMAGE_FILE_EXTENSIONS[mimeType as PostImageMimeType]
    : null;
}

/**
 * Object key for a freshly uploaded picture: `<user-id>/<token>.<ext>`.
 *
 * Both halves are load-bearing, which is why this is a rule and not string
 * concatenation at the call site:
 *
 *   * the folder is the uploader's own id. The Storage policies only allow a
 *     member to write inside their own folder, and `post_images_object_path`
 *     only lets a row point at an object whose first folder is the member who
 *     uploaded it — so the two halves of a picture cannot be separated by a
 *     crafted request.
 *   * the token is what makes every upload a new object. Two pictures of the
 *     same picture are two objects, and a replacement is never a cached one.
 */
export function postImageObjectPath(
  userId: string,
  token: string,
  mimeType: string,
): string | null {
  const extension = postImageExtensionFor(mimeType);
  if (!extension) return null;

  // Belt and braces: the token is generated by us, and this keeps a surprising
  // one from producing a key the database would reject anyway.
  const safeToken = token.replace(/[^A-Za-z0-9_-]/g, "");
  if (!safeToken) return null;

  return `${userId}/${safeToken}.${extension}`;
}

/** True when the pictures fit into one request. */
export function fitsPostImageBudget(sizes: readonly number[]): boolean {
  const total = sizes.reduce((sum, size) => sum + size, 0);
  return total <= POST_IMAGE_MAX_TOTAL_BYTES;
}

/**
 * Picks communities to suggest, using data the viewer can see.
 *
 * Only tribes the viewer has no relationship with at all are eligible — an
 * invitation or a pending request already has its own surface, and re-suggesting
 * one would nag. Ordering is size, then name: nothing here is a ranking we could
 * not justify line by line.
 */
export function rankTribeRecommendations(
  tribes: readonly TribeSummary[],
  limit = 3,
): TribeSummary[] {
  return tribes
    .filter((tribe) => tribe.viewerRole === null && tribe.viewerStatus === null)
    .sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name))
    .slice(0, Math.max(0, limit));
}
