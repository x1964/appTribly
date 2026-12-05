import "server-only";

import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PAGINATION,
  POST_COMMENT_PAGE_SIZE,
  POST_IMAGE_BUCKET,
  POST_IMAGE_URL_TTL_SECONDS,
} from "@/lib/constants";
import { isFriendshipStatus } from "@/features/friends/rules";
import {
  FEED_ARCHIVE_MIGRATION,
  FEED_AUTHOR_COUNTRY_MIGRATION,
  feedTabAvailable,
  isMissingAuthorCountryError,
  isMissingIsArchivedError,
  isPostAudience,
  type FeedPlace,
} from "@/features/feed/rules";
import { getViewer } from "@/features/auth/queries";
import {
  FEED_PAGE_SIZE,
  feedCursorFor,
  feedCursorFilter,
  type FeedCursor,
} from "@/features/feed/pagination";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { likePattern, paginationRange, totalPages } from "@/lib/utils";
import type { Database, Tables } from "@/types/database.types";
import type {
  FeedComment,
  FeedFilters,
  FeedPost,
  FeedPostKind,
  FeedTab,
  Paginated,
} from "@/types/domain";

/**
 * Community feed reads.
 *
 * Everything comes from three `security_invoker` views, so Row Level Security
 * decides what a member may see: posts from members they have not blocked and
 * from non-private profiles, tribe posts only from tribes they can see. No query
 * in this file filters visibility by hand — the database is the boundary.
 *
 * `v_post_feed` also carries the counts and the viewer's own like/bookmark state,
 * so rendering a page of posts costs exactly one round trip.
 */

/**
 * A project can run this build before `0018` has been applied. Warn once in the
 * server log, then let the screen explain it; repeating the PostgREST error on
 * every request would drown the real failures.
 */
let warnedAuthorCountryMissing = false;

/**
 * Five posts on a profile: enough to read how somebody writes without turning
 * the page into the feed, and a short enough list that the "more" is a click
 * rather than a scroll.
 */
export const AUTHOR_POST_PAGE_SIZE = 5;

function mapPost(row: Tables<"v_post_feed">): FeedPost {
  // The two arrays come from the same aggregation in the same order, so the id
  // at one position belongs to the path at that position. A picture whose path
  // is missing is dropped rather than drawn as a broken image.
  const imageIds = row.image_ids ?? [];
  const imagePaths = row.image_paths ?? [];

  return {
    id: row.id,
    authorId: row.author_id,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
    authorCity: row.author_city,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    isEdited: row.is_edited,
    tribeId: row.tribe_id,
    tribeSlug: row.tribe_slug,
    tribeName: row.tribe_name,
    likeCount: row.like_count,
    commentCount: row.comment_count,
    isLiked: row.is_liked,
    isBookmarked: row.is_bookmarked,
    isArchived: row.is_archived === true,
    isAuthor: row.is_author,
    // 0033. Absent on a database without the migration; the card then draws the
    // old "Everyone" audience instead of inventing a private one.
    audience: isPostAudience(row.audience) ? row.audience : "everyone",
    commentsDisabled: row.comments_disabled ?? false,
    // 0045. A database without the migration has no scope to report; treating
    // the absence as `global` matches the old behaviour, and no community post
    // could have been published explicitly anyway.
    distributionScope:
      row.distribution_scope === "community_only" ? "community_only" : "global",
    globalPublishedAt: row.global_published_at ?? null,
    postKind: row.post_kind === "check_in" ? ("check_in" as FeedPostKind) : "standard",
    checkInId: row.check_in_id ?? null,
    canManagePublication: row.can_manage_publication ?? false,
    // 0015. Absent on a database without the migration, where the feed simply
    // falls back to the columns it did have.
    authorSharedInterests: row.author_shared_interests ?? undefined,
    inViewerTribe: row.in_viewer_tribe,
    focusDurationMinutes: row.focus_duration_minutes,
    // `select *` returns whatever the view really holds: this column only exists
    // once 0011 is applied, so an absent one means "this build has no status to
    // draw" rather than "not connected".
    authorFriendshipStatus: isFriendshipStatus(row.author_friendship_status)
      ? row.author_friendship_status
      : undefined,
    images: imageIds
      .map((id, index) => ({ id, path: imagePaths[index] ?? "", url: null }))
      .filter((image) => image.path.length > 0),
  };
}

/**
 * Mints the signed URLs of the pictures on a page of posts.
 *
 * The `post-images` bucket is private, so the rows alone are not enough to draw
 * anything: the server mints short-lived URLs for the objects the rows name.
 * A URL that cannot be minted leaves `url` null and the card says so instead of
 * drawing a broken image.
 *
 * One call for the whole page: the pictures of ten posts are signed together.
 */
async function signPostImages(
  supabase: SupabaseClient<Database>,
  posts: FeedPost[],
): Promise<void> {
  const paths = [
    ...new Set(posts.flatMap((post) => post.images.map((image) => image.path))),
  ];
  if (paths.length === 0) return;

  const { data, error } = await supabase.storage
    .from(POST_IMAGE_BUCKET)
    .createSignedUrls(paths, POST_IMAGE_URL_TTL_SECONDS);

  if (error) {
    console.error("[feed] failed to sign post image URLs:", error.message);
    return;
  }

  const urls = new Map<string, string>();
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  }

  for (const post of posts) {
    for (const image of post.images) {
      image.url = urls.get(image.path) ?? null;
    }
  }
}

/**
 * Marks each check-in post with whether the viewer may open the Check-in.
 *
 * A check-in post is only a teaser ("X submitted their check-in"); the card
 * picks "View check-in" vs "Check in to see" from this flag. One RPC answers
 * for the whole page — `visible_check_in_ids` runs the same
 * `check_in_is_visible` rule the detail page enforces, so the button can
 * never promise content the page will refuse. When the RPC is missing or
 * fails the flag stays unset and the card fails closed.
 */
async function markCheckInVisibility(
  supabase: SupabaseClient<Database>,
  posts: FeedPost[],
): Promise<void> {
  const ids = [...new Set(posts.map((post) => post.checkInId).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return;

  const { data, error } = await supabase.rpc("visible_check_in_ids", { p_ids: ids });
  if (error) {
    console.error("[feed] failed to resolve check-in visibility:", error.message);
    return;
  }

  const visible = new Set((data ?? []).map((row) => row.check_in_id));
  for (const post of posts) {
    if (!post.checkInId) continue;
    post.checkInVisible = post.isAuthor || visible.has(post.checkInId);
  }
}

export type FeedSearchResult = Paginated<FeedPost> & {
  failed: boolean;
  /**
   * Set when the database has not applied the migration the chosen view needs.
   * The screen names the file instead of showing a generic "check the logs".
   */
  missingMigration?: string;
};

/**
 * The viewer's own saved place.
 *
 * The two place views are **not** parameterised by the URL: the tab says "my
 * country" / "my city", and the values come from the caller's own profile
 * through the RLS-scoped client. A crafted `?tab=country` can therefore only
 * ever show posts from the place the member actually saved, and a member with no
 * saved place gets an empty result rather than a guess.
 */
async function viewerFeedPlace(): Promise<FeedPlace> {
  const viewer = await getViewer();
  return {
    country: viewer.profile?.country ?? null,
    city: viewer.profile?.city ?? null,
  };
}

/**
 * The one place the six feed views are defined.
 *
 * Both the first page and every "load more" batch read through this function, so
 * a batch can never belong to a subtly different query than the list it extends.
 * The ordering is the feed's published one: newest first, with `id` as a stable
 * tie-breaker so a keyset cursor names exactly one position.
 *
 * Every tab reads `v_global_feed`, not `v_post_feed`. That view is the database's
 * own statement of the product rule: a community post is in the global feed only
 * after an owner/admin published it from a community that is still public. No
 * tab can widen that by accident; the community pages keep reading `v_post_feed`
 * and therefore still see community-only posts.
 */
function scopedFeedQuery(supabase: SupabaseClient<Database>, tab: FeedTab, place: FeedPlace) {
  // The Archived view is the one place archived posts are *meant* to appear,
  // so it reads `v_post_feed` (which carries `is_archived`) instead of
  // `v_global_feed`, whose WHERE already excludes them (0074).
  let query =
    tab === "archived"
      ? supabase.from("v_post_feed").select("*", { count: "exact" })
      : supabase.from("v_global_feed").select("*", { count: "exact" });

  if (tab === "archived") {
    query = query.eq("is_archived", true);
  } else if (tab === "country") {
    // `place` is the caller's own saved ISO code, never a product default.
    query = query.eq("author_country", place.country ?? "");
  } else if (tab === "city") {
    // `city` is free text on the profile, so match the saved name
    // case-insensitively; "Alexandria" and "Alexandria, Egypt" land together.
    query = query.ilike("author_city", likePattern(place.city?.trim() ?? ""));
  } else if (tab === "communities") {
    query = query.not("tribe_id", "is", null);
  } else if (tab === "friends") {
    query = query.eq("author_friendship_status", "friends");
  } else if (tab === "just-you") {
    query = query.eq("is_author", true);
  }

  // Every view is chronological: Global is the whole site, and each narrower
  // view is the same list with one honest predicate applied.
  return query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });
}

/**
 * One page of the feed.
 *
 * * `global`      — every post the viewer may read, newest first. This is the
 *   complete site feed, not a recommendation that can hide a post.
 * * `country`     — the same feed narrowed to authors whose profile country is
 *   the viewer's **own saved country** (`author_country = profiles.country`).
 * * `city`        — narrowed to authors whose profile city is the viewer's own
 *   saved city, compared case-insensitively because the field is free text.
 * * `communities` — posts shared inside a tribe, newest first.
 * * `friends`     — posts by the viewer's friends, read through
 *   `author_friendship_status`, which the view derives from `auth.uid()`.
 * * `just-you`    — only the viewer's own posts, read through `is_author`.
 *
 * The six views return genuinely different rows because each one is a different
 * query, not a relabelled list. Every scope the database can derive from
 * `auth.uid()` stays in the database; a place view reads the member's own
 * profile, so no location is ever taken from the URL or hardcoded here.
 */
export async function searchFeedPosts(filters: FeedFilters): Promise<FeedSearchResult> {
  const pageSize = FEED_PAGE_SIZE;
  const { to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();
  const place = await viewerFeedPlace();

  // The pill is hidden when the member has no saved place. Reaching this branch
  // with a hand-written URL answers honestly — no posts — instead of widening
  // the feed or substituting a default country.
  if (!feedTabAvailable(filters.tab, place)) {
    return {
      items: [],
      total: 0,
      page: filters.page,
      pageSize,
      totalPages: 0,
      failed: false,
    };
  }

  // The feed grows in place: `page=2` returns the first two batches rather
  // than replacing the first batch with a second, disconnected screen. The
  // URL is still the progressive-enhancement boundary, so the control works
  // without browser-side data access and the database evaluates RLS on every
  // request.
  const { data, error, count } = await scopedFeedQuery(supabase, filters.tab, place).range(0, to);

  if (error) {
    if (isMissingAuthorCountryError(error)) {
      if (!warnedAuthorCountryMissing) {
        warnedAuthorCountryMissing = true;
        console.warn(
          `[feed] ${FEED_AUTHOR_COUNTRY_MIGRATION} has not been applied; the country view is unavailable until it is.`,
        );
      }
      return {
        items: [],
        total: 0,
        page: filters.page,
        pageSize,
        totalPages: 0,
        failed: true,
        missingMigration: FEED_AUTHOR_COUNTRY_MIGRATION,
      };
    }

    if (isMissingIsArchivedError(error)) {
      return {
        items: [],
        total: 0,
        page: filters.page,
        pageSize,
        totalPages: 0,
        failed: true,
        missingMigration: FEED_ARCHIVE_MIGRATION,
      };
    }

    console.error("[feed] post search failed:", error.message);
    return {
      items: [],
      total: 0,
      page: filters.page,
      pageSize,
      totalPages: 0,
      failed: true,
    };
  }

  const total = count ?? 0;
  const items = (data ?? []).map(mapPost);
  await Promise.all([signPostImages(supabase, items), markCheckInVisibility(supabase, items)]);

  return {
    items,
    total,
    page: filters.page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}

/** One "load more" answer, before it is turned into a serialisable action result. */
export type FeedBatchResult = {
  items: FeedPost[];
  nextCursor: FeedCursor | null;
  hasMore: boolean;
  /**
   * Every visible post strictly after the request cursor, including this batch.
   * PostgREST computes it with the same statement as the rows, so the figure and
   * the list always describe the same instant.
   */
  remaining: number | null;
  failed: boolean;
};

/**
 * The next batch after a keyset cursor.
 *
 * Deliberately not `range(offset)`: the feed grows at the top while it is read,
 * so an offset would repeat a post whenever somebody published above the reader
 * and skip one whenever a post was deleted. `(created_at, id)` names the last row
 * the reader has, which is stable no matter what happens around it.
 *
 * One extra row is requested to learn whether another batch exists without a
 * second query; it is not returned.
 */
export async function searchFeedPageAfter(
  tab: FeedTab,
  after: FeedCursor,
): Promise<FeedBatchResult> {
  const supabase = await createSupabaseServerClient();
  const place = await viewerFeedPlace();

  if (!feedTabAvailable(tab, place)) {
    return { items: [], nextCursor: null, hasMore: false, remaining: null, failed: false };
  }

  const { data, error, count } = await scopedFeedQuery(supabase, tab, place)
    .or(feedCursorFilter(after))
    .limit(FEED_PAGE_SIZE + 1);

  if (error) {
    console.error("[feed] load more failed:", error.message);
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
      remaining: null,
      failed: true,
    };
  }

  const rows = data ?? [];
  const hasMore = rows.length > FEED_PAGE_SIZE;
  const items = rows.slice(0, FEED_PAGE_SIZE).map(mapPost);
  await Promise.all([signPostImages(supabase, items), markCheckInVisibility(supabase, items)]);

  const last = items.at(-1);
  return {
    items,
    nextCursor: hasMore && last ? feedCursorFor(last) : null,
    hasMore,
    remaining: count ?? null,
    failed: false,
  };
}

/**
 * One page of posts shared inside one community, newest first.
 *
 * The community page asks the same `v_post_feed` question the feed's
 * "Communities" tab asks, narrowed to one tribe. RLS still decides everything:
 * a viewer who is not a member of a private or password community gets an empty
 * list, and the page gates the composer separately.
 */
export async function searchTribePosts(
  tribeId: string,
  page: number,
  view: "posts" | "archived" = "posts",
): Promise<FeedSearchResult> {
  const pageSize = PAGINATION.defaultPageSize;
  const { from, to } = paginationRange(page, pageSize);
  const supabase = await createSupabaseServerClient();

  const baseQuery = () =>
    supabase
      .from("v_post_feed")
      .select("*", { count: "exact" })
      .eq("tribe_id", tribeId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

  // The community's own Posts/Archived switch (0074): the default list hides
  // the member's archived posts exactly like the feed does, and the Archived
  // view is the one place they are listed on purpose.
  let { data, error, count } = await baseQuery().eq("is_archived", view === "archived");

  if (error && isMissingIsArchivedError(error)) {
    if (view === "archived") {
      return { items: [], total: 0, page, pageSize, totalPages: 0, failed: true, missingMigration: FEED_ARCHIVE_MIGRATION };
    }
    // A database without 0074 cannot hold archive marks at all, so the plain
    // list is the honest answer — retry once without the column.
    ({ data, error, count } = await baseQuery());
  }

  if (error) {
    console.error("[feed] tribe post search failed:", error.message);
    return { items: [], total: 0, page, pageSize, totalPages: 0, failed: true };
  }

  const total = count ?? 0;
  const items = (data ?? []).map(mapPost);
  await Promise.all([signPostImages(supabase, items), markCheckInVisibility(supabase, items)]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}

/**
 * One page of a single member's posts, newest first.
 *
 * Backs the posts section of a public profile. It reads `v_global_feed`, the same
 * read model the feed reads, narrowed to one author: a post the member wrote
 * inside a community stays on the community page until a manager publishes it,
 * so a profile cannot become a side door around that decision. The policies of
 * `posts`, `profiles` and `tribes` still decide what comes back.
 */
export async function searchAuthorPosts(
  authorId: string,
  page: number,
): Promise<FeedSearchResult> {
  const pageSize = AUTHOR_POST_PAGE_SIZE;
  const { from, to } = paginationRange(page, pageSize);
  const supabase = await createSupabaseServerClient();

  const { data, error, count } = await supabase
    .from("v_global_feed")
    .select("*", { count: "exact" })
    .eq("author_id", authorId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) {
    console.error("[feed] author post search failed:", error.message);
    return { items: [], total: 0, page, pageSize, totalPages: 0, failed: true };
  }

  const total = count ?? 0;
  const items = (data ?? []).map(mapPost);
  await Promise.all([signPostImages(supabase, items), markCheckInVisibility(supabase, items)]);

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}

/**
 * How many posts by one member this viewer may read.
 *
 * It counts the same `v_post_feed` view the list reads, so the figure in a
 * profile header can never be larger than the list it describes. `head: true`
 * asks PostgREST for the count without transferring a single row.
 *
 * Returns null when the read fails, which lets the page omit the figure rather
 * than print a zero the database never said.
 */
export const countAuthorPosts = cache(async (authorId: string): Promise<number | null> => {
  const supabase = await createSupabaseServerClient();
  const { count, error } = await supabase
    .from("v_global_feed")
    .select("id", { count: "exact", head: true })
    .eq("author_id", authorId);

  if (error) {
    console.error("[feed] author post count failed:", error.message);
    return null;
  }

  return count ?? 0;
});

export type PostCommentsResult = {
  comments: FeedComment[];
  total: number;
  /** True when the post has more comments than one page shows. */
  truncated: boolean;
  failed: boolean;
};

/** The first page of a post's comments, oldest first. */
export const getPostComments = cache(
  async (postId: string): Promise<PostCommentsResult> => {
    const supabase = await createSupabaseServerClient();
    const { data, error, count } = await supabase
      .from("v_post_comments")
      .select("*", { count: "exact" })
      .eq("post_id", postId)
      .order("created_at", { ascending: true })
      .range(0, POST_COMMENT_PAGE_SIZE - 1);

    if (error) {
      console.error("[feed] failed to load comments:", error.message);
      return { comments: [], total: 0, truncated: false, failed: true };
    }

    const total = count ?? 0;

    return {
      comments: (data ?? []).map((row) => ({
        id: row.id,
        postId: row.post_id,
        authorId: row.author_id,
        authorUsername: row.author_username,
        authorDisplayName: row.author_display_name,
        authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
        content: row.content,
        createdAt: row.created_at,
        isAuthor: row.is_author,
      })),
      total,
      truncated: total > POST_COMMENT_PAGE_SIZE,
      failed: false,
    };
  },
);
