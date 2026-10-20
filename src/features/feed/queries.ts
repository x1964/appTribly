import "server-only";

import { cache } from "react";
import { POST_COMMENT_PAGE_SIZE } from "@/lib/constants";
import { feedTabShowsOwnPosts } from "@/features/feed/rules";
import { isFriendshipStatus } from "@/features/friends/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import { paginationRange, totalPages } from "@/lib/utils";
import type { Tables } from "@/types/database.types";
import type {
  FeedComment,
  FeedFilters,
  FeedPost,
  FeedTopic,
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

/** Ten posts per page: enough to fill a screen without a wall of text. */
export const FEED_PAGE_SIZE = 10;

/**
 * Five posts on a profile: enough to read how somebody writes without turning
 * the page into the feed, and a short enough list that the "more" is a click
 * rather than a scroll.
 */
export const AUTHOR_POST_PAGE_SIZE = 5;

function mapPost(row: Tables<"v_post_feed">): FeedPost {
  return {
    id: row.id,
    authorId: row.author_id,
    authorUsername: row.author_username,
    authorDisplayName: row.author_display_name,
    authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
    authorPrimaryRole: row.author_primary_role,
    authorExperienceLevel: row.author_experience_level,
    authorCity: row.author_city,
    content: row.content,
    topicTags: row.topic_tags,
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
    tagMatches: row.tag_matches,
    // 0015. Absent on a database without the migration, where For You simply
    // falls back to the topic and tribe signals it did have.
    authorSharedInterests: row.author_shared_interests ?? undefined,
    inViewerTribe: row.in_viewer_tribe,
    focusDurationMinutes: row.focus_duration_minutes,
    // `select *` returns whatever the view really holds: this column only exists
    // once 0011 is applied, so an absent one means "this build has no status to
    // draw" rather than "not friends".
    authorFriendshipStatus: isFriendshipStatus(row.author_friendship_status)
      ? row.author_friendship_status
      : undefined,
  };
}

export type FeedSearchResult = Paginated<FeedPost> & { failed: boolean };

/**
 * One page of the feed.
 *
 * * `latest`    — every visible post, newest first.
 * * `following` — posts by the members the viewer follows, newest first. The
 *   filter is `is_followed_author`, which the view derives from `auth.uid()`,
 *   so the viewer's id never leaves the database.
 * * `tribes`    — posts shared inside a tribe, newest first.
 * * `for-you`   — every post written by another member, ranked so the posts that
 *   share an interest with the viewer, belong to one of their communities or
 *   carry a topic they know come first, then newest. The ranking decides *order*
 *   only: a post that matches none of those signals is still in the list, so the
 *   view is never empty just because the viewer has not picked interests yet.
 *   Never their own posts — see the note on the query itself.
 *
 * The four tabs return genuinely different rows because each one is a different
 * query, not a relabelled list.
 */
export async function searchFeedPosts(filters: FeedFilters): Promise<FeedSearchResult> {
  const pageSize = FEED_PAGE_SIZE;
  const { from, to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();

  let query = supabase.from("v_post_feed").select("*", { count: "exact" });

  if (filters.tag) query = query.contains("topic_tags", [filters.tag]);

  // For You never lists the viewer's own posts; Latest and Tribes do. The rule
  // lives in `feedTabShowsOwnPosts`, and `is_author` is computed by the view
  // from `auth.uid()` — the database stays the boundary, and no viewer id is
  // passed from here.
  if (!feedTabShowsOwnPosts(filters.tab)) query = query.eq("is_author", false);

  if (filters.tab === "latest") {
    query = query.order("created_at", { ascending: false });
  } else if (filters.tab === "following") {
    query = query
      .eq("is_followed_author", true)
      .order("created_at", { ascending: false });
  } else if (filters.tab === "tribes") {
    query = query
      .not("tribe_id", "is", null)
      .order("created_at", { ascending: false });
  } else {
    // For You ranks rather than filters. Shared interests first, then community
    // membership, then shared topics, then recency — but there is deliberately no
    // `.or(...)` here: every post by another member is included, so a viewer who
    // has chosen no interests still sees the whole feed instead of an empty
    // recommendation list. Every signal is one the database actually derived, so
    // the order can be explained by the row itself.
    query = query
      .order("author_shared_interests", { ascending: false })
      .order("in_viewer_tribe", { ascending: false })
      .order("tag_matches", { ascending: false })
      .order("created_at", { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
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

  return {
    items: (data ?? []).map(mapPost),
    total,
    page: filters.page,
    pageSize,
    totalPages: totalPages(total, pageSize),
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

  return {
    items: (data ?? []).map(mapPost),
    total,
    page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
  };
}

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

  return data ? mapPost(data) : null;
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
        authorPrimaryRole: row.author_primary_role,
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

/**
 * The topics actually used by posts the viewer can see, with their real counts.
 *
 * This is a count, not a "trending" score: it is produced by grouping the
 * visible posts in the database, so an empty feed yields an empty list and the
 * module is simply not shown.
 */
export const getFeedTopics = cache(async (limit = 6): Promise<FeedTopic[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_post_topic_counts")
    .select("slug, post_count")
    .order("post_count", { ascending: false })
    .order("slug", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[feed] failed to load topic counts:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({ slug: row.slug, postCount: row.post_count }));
});
