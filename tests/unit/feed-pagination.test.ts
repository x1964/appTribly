import { describe, expect, it } from "vitest";
import {
  FEED_PAGE_SIZE,
  feedCursorFilter,
  feedCursorFor,
  feedLoadMorePhase,
  feedPaginationReducer,
  initialFeedPaginationState,
  mergeFeedPosts,
  mergeInitialFeedPosts,
  type FeedPaginationState,
} from "@/features/feed/pagination";
import type { FeedPost } from "@/types/domain";

/**
 * These tests cover the browser half of feed pagination: how a batch is merged,
 * when a request is allowed, and what the control shows. The database half — RLS
 * deciding which rows exist — is not exercised here.
 */

function post(id: string, createdAt: string, overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id,
    authorId: "author-1",
    authorUsername: "member",
    authorDisplayName: "A member",
    authorAvatarUrl: null,
    authorCity: null,
    content: `Post ${id}`,
    createdAt,
    updatedAt: createdAt,
    isEdited: false,
    tribeId: null,
    tribeSlug: null,
    tribeName: null,
    likeCount: 0,
    commentCount: 0,
    isLiked: false,
    isBookmarked: false,
    isAuthor: false,
    audience: "everyone",
    commentsDisabled: false,
    distributionScope: "global",
    globalPublishedAt: null,
    canManagePublication: false,
    inViewerTribe: false,
    focusDurationMinutes: null,
    images: [],
    ...overrides,
  };
}

function state(overrides: Partial<FeedPaginationState> = {}): FeedPaginationState {
  return {
    tab: "global",
    posts: [],
    cursor: null,
    hasMore: true,
    total: null,
    status: "idle",
    error: null,
    requestId: 0,
    ...overrides,
  };
}

const T1 = "2026-10-24T09:00:00.123456+00:00";
const T2 = "2026-10-24T08:00:00.654321+00:00";
const T3 = "2026-10-24T07:00:00.000001+00:00";

describe("the feed cursor", () => {
  it("keeps the exact stored timestamp rather than rounding it", () => {
    const first = post("11111111-2222-4333-8444-555555555555", T1);
    expect(feedCursorFor(first)).toEqual({
      createdAt: T1,
      id: "11111111-2222-4333-8444-555555555555",
    });
  });

  it("asks for rows strictly after the cursor, with the id as tie-breaker", () => {
    expect(feedCursorFilter({ createdAt: T1, id: "abc" })).toBe(
      `created_at.lt.${T1},and(created_at.eq.${T1},id.lt.abc)`,
    );
  });
});

describe("merging a batch", () => {
  it("appends the new posts and keeps every existing object by reference", () => {
    const first = post("a", T1);
    const second = post("b", T2);

    const merged = mergeFeedPosts([first], [second]);

    expect(merged.map((item) => item.id)).toEqual(["a", "b"]);
    expect(merged[0]).toBe(first);
  });

  it("never shows the same post twice, even if a response repeats it", () => {
    const first = post("a", T1);
    const second = post("b", T2);

    const merged = mergeFeedPosts([first, second], [second, second, post("c", T3)]);

    expect(merged.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("keeps the order of the batch it was given", () => {
    const merged = mergeFeedPosts([], [post("a", T1), post("b", T2), post("c", T3)]);
    expect(merged.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});

describe("folding in a fresh first page", () => {
  it("puts unseen posts on top and updates the ones still on the first page", () => {
    const older = post("a", T1, { commentCount: 1 });
    const loadedBelow = post("z", T3);
    const refreshed = post("a", T1, { commentCount: 4 });
    const fresh = post("n", "2026-10-24T10:00:00+00:00");

    const merged = mergeInitialFeedPosts([older, loadedBelow], [fresh, refreshed]);

    expect(merged.map((item) => item.id)).toEqual(["n", "a", "z"]);
    expect(merged[1]).toBe(refreshed);
    expect(merged[1]?.commentCount).toBe(4);
    // A post that fell off the first page is kept, not treated as deleted.
    expect(merged[2]).toBe(loadedBelow);
  });

  it("does not duplicate a post a previous refresh already added", () => {
    const existing = post("a", T1);
    expect(mergeInitialFeedPosts([existing], [existing, existing])).toEqual([existing]);
  });
});

describe("the reducer", () => {
  it("starts idle from the server's first page", () => {
    const first = post("a", T1);
    const initial = initialFeedPaginationState({
      tab: "global",
      posts: [first],
      cursor: feedCursorFor(first),
      hasMore: true,
      total: 4,
    });

    expect(initial).toEqual({
      tab: "global",
      posts: [first],
      cursor: { createdAt: T1, id: "a" },
      hasMore: true,
      total: 4,
      status: "idle",
      error: null,
      requestId: 0,
    });
  });

  it("marks a request as loading and ignores a second one", () => {
    const loading = feedPaginationReducer(state(), { type: "request", requestId: 1 });

    expect(loading.status).toBe("loading");
    expect(loading.requestId).toBe(1);
    expect(loading.error).toBeNull();

    // A keyboard repeat arrives before the button re-renders: it must not create
    // a second request or move the id.
    expect(feedPaginationReducer(loading, { type: "request", requestId: 2 })).toBe(loading);
  });

  it("appends a batch, advances the cursor and keeps the total honest", () => {
    const first = post("a", T1);
    const second = post("b", T2);
    const loading = state({
      posts: [first],
      cursor: feedCursorFor(first),
      total: 3,
      status: "loading",
      requestId: 1,
    });

    const next = feedPaginationReducer(loading, {
      type: "success",
      requestId: 1,
      items: [second],
      nextCursor: feedCursorFor(second),
      hasMore: true,
      // The batch plus one more row after it.
      remaining: 2,
    });

    expect(next.posts).toEqual([first, second]);
    expect(next.cursor).toEqual(feedCursorFor(second));
    expect(next.total).toBe(3);
    expect(next.hasMore).toBe(true);
    expect(feedLoadMorePhase(next)).toBe("ready");
  });

  it("does not double-count a post that was already on screen", () => {
    const first = post("a", T1);
    const second = post("b", T2);
    const loading = state({
      posts: [first, second],
      cursor: feedCursorFor(second),
      total: 3,
      status: "loading",
      requestId: 1,
    });

    const next = feedPaginationReducer(loading, {
      type: "success",
      requestId: 1,
      items: [second, post("c", T3)],
      nextCursor: { createdAt: T3, id: "c" },
      hasMore: false,
      remaining: 2,
    });

    expect(next.posts.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(next.total).toBe(3);
  });

  it("reaches the end only when the server says there is nothing after the batch", () => {
    const first = post("a", T1);
    const loading = state({
      posts: [first],
      cursor: feedCursorFor(first),
      total: 2,
      status: "loading",
      requestId: 1,
    });

    const next = feedPaginationReducer(loading, {
      type: "success",
      requestId: 1,
      items: [post("b", T2)],
      nextCursor: null,
      hasMore: false,
      remaining: 1,
    });

    expect(next.hasMore).toBe(false);
    expect(next.cursor).toBeNull();
    expect(next.total).toBe(2);
    expect(feedLoadMorePhase(next)).toBe("end");
  });

  it("ignores a response that belongs to an older request", () => {
    const loading = state({ status: "loading", requestId: 5, hasMore: true });

    const next = feedPaginationReducer(loading, {
      type: "success",
      requestId: 4,
      items: [post("a", T1)],
      nextCursor: null,
      hasMore: false,
      remaining: 1,
    });

    expect(next).toBe(loading);
  });

  it("keeps every loaded post when a batch fails, and allows a retry", () => {
    const first = post("a", T1);
    const loading = state({
      posts: [first],
      cursor: feedCursorFor(first),
      total: 5,
      status: "loading",
      requestId: 8,
    });

    const failed = feedPaginationReducer(loading, {
      type: "failure",
      requestId: 8,
      message: "The connection dropped.",
    });

    expect(failed.posts).toEqual([first]);
    expect(failed.status).toBe("error");
    expect(failed.error).toBe("The connection dropped.");
    expect(failed.hasMore).toBe(true);
    expect(feedLoadMorePhase(failed)).toBe("error");

    const retry = feedPaginationReducer(failed, { type: "request", requestId: 9 });
    expect(retry.status).toBe("loading");
    expect(retry.error).toBeNull();
    expect(retry.posts).toEqual([first]);
  });

  it("resets the cursor and status when the view changes", () => {
    const first = post("a", T1);
    const loading = state({
      posts: [first],
      cursor: feedCursorFor(first),
      total: 5,
      status: "loading",
      requestId: 3,
    });
    const fresh = post("x", T1);

    const next = feedPaginationReducer(loading, {
      type: "sync",
      tab: "friends",
      initialPosts: [fresh],
      initialCursor: feedCursorFor(fresh),
      initialHasMore: false,
      initialTotal: 1,
    });

    expect(next.tab).toBe("friends");
    expect(next.posts).toEqual([fresh]);
    expect(next.hasMore).toBe(false);
    expect(next.total).toBe(1);
    expect(next.status).toBe("idle");
    // The id moves, so an answer for the previous view is discarded.
    expect(next.requestId).toBe(4);
  });

  it("keeps loaded pages when the same view is refreshed", () => {
    const first = post("a", T1);
    const second = post("b", T2);
    const appended = post("c", T3);
    const current = state({
      posts: [first, second, appended],
      cursor: feedCursorFor(appended),
      total: 10,
      hasMore: true,
    });
    const refreshedFirst = post("a", T1, { likeCount: 2 });
    const onTop = post("n", "2026-10-24T10:00:00+00:00");

    const next = feedPaginationReducer(current, {
      type: "sync",
      tab: "global",
      initialPosts: [onTop, refreshedFirst],
      initialCursor: feedCursorFor(refreshedFirst),
      initialHasMore: true,
      initialTotal: 11,
    });

    expect(next.posts.map((item) => item.id)).toEqual([onTop.id, "a", "b", "c"]);
    expect(next.posts[1]).toBe(refreshedFirst);
    expect(next.cursor).toEqual(feedCursorFor(appended));
    expect(next.hasMore).toBe(true);
    expect(next.total).toBe(11);
  });

  it("ends the list when the server count is already covered", () => {
    const first = post("a", T1);
    const current = state({
      posts: [first],
      cursor: feedCursorFor(first),
      total: 1,
      hasMore: true,
    });

    const next = feedPaginationReducer(current, {
      type: "sync",
      tab: "global",
      initialPosts: [first],
      initialCursor: feedCursorFor(first),
      initialHasMore: false,
      initialTotal: 1,
    });

    expect(next.hasMore).toBe(false);
    expect(next.cursor).toBeNull();
  });

  it("drops a just-deleted post and its place in the total", () => {
    const first = post("a", T1);
    const second = post("b", T2);
    const current = state({ posts: [first, second], total: 2 });

    const next = feedPaginationReducer(current, { type: "remove", postId: "a" });

    expect(next.posts).toEqual([second]);
    expect(next.total).toBe(1);
  });

  it("does nothing when the removed post is not on screen", () => {
    const current = state({ posts: [post("a", T1)], total: 1 });
    expect(feedPaginationReducer(current, { type: "remove", postId: "nope" })).toBe(current);
  });

  it("does not subtract the deleted post twice when the refresh already did", () => {
    const first = post("a", T1);
    const second = post("b", T2);
    // The delete redirect's render counted one post fewer before the client
    // removed the card from the pages it had appended.
    const afterRefresh = state({ posts: [first, second], total: 1, hasMore: false });

    const next = feedPaginationReducer(afterRefresh, { type: "remove", postId: "a" });

    expect(next.posts).toEqual([second]);
    expect(next.total).toBe(1);
  });
});

describe("the load-more phase", () => {
  it("offers the next batch while there is one", () => {
    expect(feedLoadMorePhase({ hasMore: true, status: "idle" })).toBe("ready");
  });

  it("reports loading before anything else", () => {
    expect(feedLoadMorePhase({ hasMore: true, status: "loading" })).toBe("loading");
    expect(feedLoadMorePhase({ hasMore: false, status: "loading" })).toBe("loading");
  });

  it("reports an error instead of a false end of feed", () => {
    expect(feedLoadMorePhase({ hasMore: true, status: "error" })).toBe("error");
  });

  it("ends only when the backend confirmed it", () => {
    expect(feedLoadMorePhase({ hasMore: false, status: "idle" })).toBe("end");
  });

  it("loads ten posts at a time", () => {
    expect(FEED_PAGE_SIZE).toBe(10);
  });
});
