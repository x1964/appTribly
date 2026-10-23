import "server-only";

import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { POST_COMMENT_PAGE_SIZE, POST_IMAGE_BUCKET, POST_IMAGE_URL_TTL_SECONDS } from "@/lib/constants";
import { isFriendshipStatus } from "@/features/friends/rules";
import {
  FEED_AUTHOR_COUNTRY_MIGRATION,
  isMissingAuthorCountryError,
  isPostAudience,
} from "@/features/feed/rules";
import {
  FEED_PAGE_SIZE,
  feedCursorFor,
  feedCursorFilter,
  type FeedCursor,
} from "@/features/feed/pagination";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { paginationRange, totalPages } from "@/lib/utils";
import type { Database, Tables } from "@/types/database.types";
import type {
  FeedComment,
  FeedFilters,
  FeedPost,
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
    isAuthor: row.is_author,
    // 0033. Absent on a database without the migration; the card then draws the
    // old "Everyone" audience instead of inventing a private one.
    audience: isPostAudience(row.audience) ? row.audience : "everyone",
    commentsDisabled: row.comments_disabled ?? false,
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

export type FeedSearchResult = Paginated<FeedPost> & {
  failed: boolean;
  /**
   * Set when the database has not applied the migration the chosen view needs.
   * The screen names the file instead of showing a generic "check the logs".
   */
  missingMigration?: string;
};

/**
 * The one place the six feed views are defined.
 *
 * Both the first page and every "load more" batch read through this function, so
 * a batch can never belong to a subtly different query than the list it extends.
 * The ordering is the feed's published one: newest first, with `id` as a stable
 * tie-breaker so a keyset cursor names exactly one position.
 */
function scopedFeedQuery(supabase: SupabaseClient<Database>, tab: FeedTab) {
  let query = supabase.from("v_post_feed").select("*", { count: "exact" });

  if (tab === "egypt") {
    query = query.eq("author_country", "EG");
  } else if (tab === "alexandria") {
    // `city` is free text on the profile; match the name case-insensitively so
    // "Alexandria", "alexandria" and "Alexandria, Egypt" all land together.
    query = query.ilike("author_city", "%alexandria%");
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
 * * `egypt`       — the same feed narrowed to authors whose profile country is
 *   Egypt (`author_country = 'EG'`).
 * * `alexandria`  — narrowed to authors whose profile city is Alexandria.
 * * `communities` — posts shared inside a tribe, newest first.
 * * `friends`     — posts by the viewer's friends, read through
 *   `author_friendship_status`, which the view derives from `auth.uid()`.
 * * `just-you`    — only the viewer's own posts, read through `is_author`.
 *
 * The six views return genuinely different rows because each one is a different
 * query, not a relabelled list. Every scope the database can derive from
 * `auth.uid()` stays in the database; only the place names are sent from here.
 */
export async function searchFeedPosts(filters: FeedFilters): Promise<FeedSearchResult> {
  const pageSize = FEED_PAGE_SIZE;
  const { to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();

  // The feed grows in place: `page=2` returns the first two batches rather
  // than replacing the first batch with a second, disconnected screen. The
  // URL is still the progressive-enhancement boundary, so the control works
  // without browser-side data access and the database evaluates RLS on every
  // request.
  const { data, error, count } = await scopedFeedQuery(supabase, filters.tab).range(0, to);

  if (error) {
    if (isMissingAuthorCountryError(error)) {
      if (!warnedAuthorCountryMissing) {
        warnedAuthorCountryMissing = true;
        console.warn(
          `[feed] ${FEED_AUTHOR_COUNTRY_MIGRATION} has not been applied; the Egypt view is unavailable until it is.`,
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
  await signPostImages(supabase, items);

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

  const { data, error, count } = await scopedFeedQuery(supabase, tab)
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
  await signPostImages(supabase, items);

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
 * One page of a single member's posts, newest first.
 *
 * Backs the posts section of a public profile. It reads the same `v_post_feed`
 * the feed itself does, narrowed to one author, so the policies of `posts` —
 * and of the `profiles` and `tribes` behind them — still decide what comes back.
 * There is deliberately no visibility logic in this function: a post shared into
 * a tribe the viewer cannot see is left out by the database, and a post whose
 * author has since gone private is left out for the same reason. The `total` is
 * therefore the number of posts this particular viewer may read, which is the
 * only number that would be honest to put next to the list.
 */
export async function searchAuthorPosts(
  authorId: string,
  page: number,
): Promise<FeedSearchResult> {
  const pageSize = AUTHOR_POST_PAGE_SIZE;
  const { from, to } = paginationRange(page, pageSize);
  const supabase = await createSupabaseServerClient();

  const { data, error, count } = await supabase
    .from("v_post_feed")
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
  await signPostImages(supabase, items);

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
    .from("v_post_feed")
    .select("id", { count: "exact", head: true })
    .eq("author_id", authorId);

  if (error) {
    console.error("[feed] author post count failed:", error.message);
    return null;
  }

  return count ?? 0;
});

/** One post, or null when it does not exist or the viewer may not see it. */
export const getPostById = cache(async (id: string): Promise<FeedPost | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_post_feed")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[feed] failed to load a post:", error.message);
    return null;
  }

  if (!data) return null;

  const post = mapPost(data);
  await signPostImages(supabase, [post]);

  return post;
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
