import type { FeedPost, FeedTab } from "@/types/domain";

/**
 * Feed pagination.
 *
 * The feed is a live, chronological list, so the next batch is read with a
 * **keyset cursor** rather than an offset: `(created_at, id)` of the last post a
 * member has seen. An offset would repeat or skip rows as soon as somebody posts
 * above the reader, while a cursor is anchored to the row itself.
 *
 * The cursor is deliberately an exact pair of stored values, not a computed
 * timestamp. `created_at` can carry microseconds and normalising it to
 * milliseconds would open a window in which a post could be skipped.
 *
 * Everything in this module is pure so the list's behaviour can be tested
 * without a browser or a database. The server query lives in `queries.ts`; the
 * client container in `components/feed-stream.tsx`.
 */

/** Ten posts per batch: enough to fill a screen without a wall of text. */
export const FEED_PAGE_SIZE = 10;

export type FeedCursor = {
  /** `v_post_feed.created_at`, exactly as the database returned it. */
  createdAt: string;
  /** Tie-breaker for two posts written in the same instant. */
  id: string;
};

/** The serialisable answer a Server Action returns for one "Load more" click. */
export type FeedPageResult = {
  status: "success" | "error";
  items: FeedPost[];
  nextCursor: FeedCursor | null;
  hasMore: boolean;
  /**
   * Exact count of posts after the request cursor, including this batch.
   * It lets the client keep "Showing X of Y posts" honest without a second
   * count request.
   */
  remaining: number | null;
  message?: string;
};

export type FeedPaginationStatus = "idle" | "loading" | "error";

export type FeedPaginationState = {
  tab: FeedTab;
  posts: FeedPost[];
  cursor: FeedCursor | null;
  hasMore: boolean;
  total: number | null;
  status: FeedPaginationStatus;
  error: string | null;
  /**
   * Correlates a response with the request that produced it. A stale answer
   * from a previous view is ignored instead of being appended to the new feed.
   */
  requestId: number;
};

export type FeedPaginationInitial = {
  tab: FeedTab;
  posts: readonly FeedPost[];
  cursor: FeedCursor | null;
  hasMore: boolean;
  total: number | null;
};

export type FeedPaginationAction =
  | { type: "request"; requestId: number }
  | {
      type: "success";
      requestId: number;
      items: readonly FeedPost[];
      nextCursor: FeedCursor | null;
      hasMore: boolean;
      remaining: number | null;
    }
  | { type: "failure"; requestId: number; message: string }
  | {
      /**
       * A fresh server render of the first page. This happens after a post is
       * published, a comment changes a count, or a route is revalidated.
       */
      type: "sync";
      tab: FeedTab;
      initialPosts: readonly FeedPost[];
      initialCursor: FeedCursor | null;
      initialHasMore: boolean;
      initialTotal: number | null;
    }
  | { type: "remove"; postId: string };

/** The cursor that resumes *after* this post. */
export function feedCursorFor(post: Pick<FeedPost, "id" | "createdAt">): FeedCursor {
  return { createdAt: post.createdAt, id: post.id };
}

/**
 * PostgREST logic tree for "strictly after this row" in `(created_at desc, id
 * desc)` order. The cursor is validated with Zod before it reaches this
 * function, and an ISO timestamp contains no comma or parenthesis, so it needs
 * no quoting.
 */
export function feedCursorFilter(cursor: FeedCursor): string {
  return `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`;
}

/**
 * Appends one batch, dropping anything already on screen.
 *
 * Existing objects are kept by reference: the same post keeps the same React
 * key, component and local interaction state (an open comment thread, an
 * optimistic like) while later batches arrive.
 */
export function mergeFeedPosts(
  current: readonly FeedPost[],
  incoming: readonly FeedPost[],
): FeedPost[] {
  const seen = new Set(current.map((post) => post.id));
  const merged = [...current];

  for (const post of incoming) {
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    merged.push(post);
  }

  return merged;
}

/**
 * Folds a freshly rendered first page into the list a member has loaded.
 *
 * New posts go on top in the server's order, posts that still exist adopt the
 * new server values, and batches the member already loaded below the first page
 * are kept untouched. Nothing is removed here: a post can leave the first page
 * because five newer posts pushed it down, not because it was deleted. Deletes
 * are handled by the explicit `remove` action.
 */
export function mergeInitialFeedPosts(
  current: readonly FeedPost[],
  incoming: readonly FeedPost[],
): FeedPost[] {
  const currentIds = new Set(current.map((post) => post.id));
  const incomingById = new Map(incoming.map((post) => [post.id, post]));
  const added = new Set<string>();
  const unseen: FeedPost[] = [];

  for (const post of incoming) {
    if (currentIds.has(post.id) || added.has(post.id)) continue;
    added.add(post.id);
    unseen.push(post);
  }

  const updated = current.map((post) => incomingById.get(post.id) ?? post);
  return [...unseen, ...updated];
}

export function initialFeedPaginationState(
  initial: FeedPaginationInitial,
): FeedPaginationState {
  return {
    tab: initial.tab,
    posts: [...initial.posts],
    cursor: initial.cursor,
    hasMore: initial.hasMore,
    total: initial.total,
    status: "idle",
    error: null,
    requestId: 0,
  };
}

export function feedPaginationReducer(
  state: FeedPaginationState,
  action: FeedPaginationAction,
): FeedPaginationState {
  switch (action.type) {
    case "request":
      // A second click (or a keyboard repeat) while a batch is in flight is not
      // a second request.
      if (state.status === "loading") return state;
      return {
        ...state,
        status: "loading",
        error: null,
        requestId: action.requestId,
      };

    case "success": {
      if (state.status !== "loading" || action.requestId !== state.requestId) {
        return state;
      }

      const posts = mergeFeedPosts(state.posts, action.items);
      // `remaining` counts this batch too. Anything already on screen is not a
      // new post, so only the batch entries the list had not seen may be added
      // on top of it.
      const total =
        action.remaining === null
          ? state.total
          : posts.length + Math.max(0, action.remaining - action.items.length);
      const exhausted = total !== null && posts.length >= total;
      const hasMore = !exhausted && action.hasMore && action.nextCursor !== null;

      return {
        ...state,
        posts,
        cursor: hasMore ? action.nextCursor : null,
        hasMore,
        total,
        status: "idle",
        error: null,
      };
    }

    case "failure":
      if (state.status !== "loading" || action.requestId !== state.requestId) {
        return state;
      }
      return { ...state, status: "error", error: action.message };

    case "sync": {
      if (action.tab !== state.tab) {
        // A different view never inherits the previous view's pages. Bumping the
        // request id also discards an answer that was still in flight.
        return {
          tab: action.tab,
          posts: [...action.initialPosts],
          cursor: action.initialCursor,
          hasMore: action.initialHasMore,
          total: action.initialTotal,
          status: "idle",
          error: null,
          requestId: state.requestId + 1,
        };
      }

      const posts = mergeInitialFeedPosts(state.posts, action.initialPosts);
      const total = action.initialTotal ?? state.total;
      const exhausted = total !== null && posts.length >= total;

      return {
        ...state,
        posts,
        total,
        hasMore: exhausted ? false : state.hasMore,
        cursor: exhausted ? null : state.cursor,
      };
    }

    case "remove": {
      const posts = state.posts.filter((post) => post.id !== action.postId);
      if (posts.length === state.posts.length) return state;

      // A `sync` may already have arrived with a count that excludes this post
      // (the delete redirect triggers one), in which case subtracting again
      // would print one post too few. When the total still covers everything on
      // screen, the deleted post is part of it and the count moves down with it.
      const total =
        state.total === null
          ? null
          : state.total >= state.posts.length
            ? Math.max(posts.length, state.total - 1)
            : state.total;

      return { ...state, posts, total };
    }
  }
}

export type FeedLoadMorePhase = "ready" | "loading" | "error" | "end";

/**
 * What the control at the bottom of the feed should be doing.
 *
 * "end" is only reached from a backend answer (`hasMore === false`) or from the
 * server-rendered page's exact count. A failed request leaves `hasMore` as it
 * was, so the member gets a retry instead of a false end-of-feed message.
 */
export function feedLoadMorePhase(
  state: Pick<FeedPaginationState, "hasMore" | "status">,
): FeedLoadMorePhase {
  if (state.status === "loading") return "loading";
  if (state.status === "error") return "error";
  return state.hasMore ? "ready" : "end";
}
