"use client";

import { Fragment, useEffect, useReducer, useRef } from "react";
import { loadMoreFeedPostsAction } from "@/features/feed/actions";
import { FeedLoadMore } from "@/features/feed/components/feed-load-more";
import { PostCard } from "@/features/feed/components/post-card";
import { SwipeToArchive } from "@/features/feed/components/swipe-to-archive";
import { TribeRecommendationCard } from "@/features/feed/components/tribe-recommendation-card";
import {
  feedLoadMorePhase,
  feedPaginationReducer,
  initialFeedPaginationState,
  type FeedCursor,
} from "@/features/feed/pagination";
import { recommendationSlots } from "@/features/feed/rules";
import { PRODUCT_ERRORS } from "@/lib/notices";
import type { FeedPost, FeedTab, TribeSummary } from "@/types/domain";

/**
 * The feed list after the first server render.
 *
 * The first page still arrives as HTML from the server component — the list is
 * readable before a line of JavaScript runs — and this container owns only what
 * happens next: appending one real batch at a time, keeping the posts already on
 * screen, and dropping a post the member just deleted.
 *
 * Every batch is read by a Server Action through the cookie-bound RLS client.
 * Nothing is filtered, ordered or invented in the browser; the reducer knows how
 * to *merge* pages, not how to decide which posts exist.
 *
 * The two effects are the list staying honest after a server render:
 *
 *   * `sync` folds in a fresh first page after the composer, a comment or an
 *     edit revalidated the route. New posts go on top and already-loaded pages
 *     below them are left alone.
 *   * `remove` drops the post named by `?removed=` after the delete redirect.
 *     The server render has already excluded it, but the browser may still be
 *     holding the pages it appended, so the id is applied here as well.
 */
export function FeedStream({
  tab,
  initialPosts,
  initialCursor,
  initialHasMore,
  initialTotal,
  renderedAt,
  recommendations,
  fallbackPage,
  removedPostId,
}: {
  tab: FeedTab;
  initialPosts: FeedPost[];
  initialCursor: FeedCursor | null;
  initialHasMore: boolean;
  initialTotal: number | null;
  /** Server request time, so every card hydrates the same "now". */
  renderedAt: number;
  recommendations: TribeSummary[];
  /** Progressive `?page=` fallback used when JavaScript is unavailable. */
  fallbackPage: number;
  /** A post just deleted by its author, named by the redirect. */
  removedPostId: string | null;
}) {
  const [state, dispatch] = useReducer(
    feedPaginationReducer,
    { tab, posts: initialPosts, cursor: initialCursor, hasMore: initialHasMore, total: initialTotal },
    initialFeedPaginationState,
  );
  const nextRequestId = useRef(1);
  const inFlight = useRef(false);

  useEffect(() => {
    dispatch({
      type: "sync",
      tab,
      initialPosts,
      initialCursor,
      initialHasMore,
      initialTotal,
    });
  }, [tab, initialPosts, initialCursor, initialHasMore, initialTotal]);

  useEffect(() => {
    if (removedPostId) dispatch({ type: "remove", postId: removedPostId });
  }, [removedPostId]);

  function loadMore() {
    const cursor = state.cursor;
    // One batch at a time. The button is disabled while loading as well, but a
    // keyboard repeat can fire before the re-render, so the guard is here too.
    if (inFlight.current || state.status === "loading" || !state.hasMore || cursor === null) {
      return;
    }

    inFlight.current = true;
    const requestId = nextRequestId.current;
    nextRequestId.current += 1;
    dispatch({ type: "request", requestId });

    void loadMoreFeedPostsAction({ tab: state.tab, cursor })
      .then((result) => {
        if (result.status === "success") {
          dispatch({
            type: "success",
            requestId,
            items: result.items,
            nextCursor: result.nextCursor,
            hasMore: result.hasMore,
            remaining: result.remaining,
          });
          return;
        }

        dispatch({
          type: "failure",
          requestId,
          message: result.message ?? PRODUCT_ERRORS["feed-load-more"].message,
        });
      })
      .catch(() => {
        // A dropped connection is a retry, not a new empty feed.
        dispatch({
          type: "failure",
          requestId,
          message: PRODUCT_ERRORS["feed-load-more"].message,
        });
      })
      .finally(() => {
        inFlight.current = false;
      });
  }

  const phase = feedLoadMorePhase(state);
  // Community suggestions between posts make no sense inside the Archived
  // view — that list is a management surface, not a discovery one.
  const recommendationByPost =
    state.tab === "archived"
      ? new Map<number, number>()
      : recommendationSlots(state.posts.length, recommendations.length);

  return (
    <>
      <ul className="flex flex-col gap-4">
        {state.posts.map((post, index) => {
          const recommendation = recommendationByPost.get(index);

          const dropPost = () => dispatch({ type: "remove", postId: post.id });
          const canArchive = !post.isAuthor && post.isArchived !== true;
          const card = (
            <PostCard
              post={post}
              renderedAt={renderedAt}
              returnTo={state.tab === "global" ? "/feed" : `/feed?tab=${state.tab}`}
              onArchived={dropPost}
            />
          );

          return (
            <Fragment key={post.id}>
              <li>
                {canArchive ? (
                  <SwipeToArchive postId={post.id} enabled onArchived={dropPost}>
                    {card}
                  </SwipeToArchive>
                ) : (
                  card
                )}
              </li>
              {recommendation !== undefined ? (
                <li>
                  <TribeRecommendationCard tribe={recommendations[recommendation]} />
                </li>
              ) : null}
            </Fragment>
          );
        })}
      </ul>

      <FeedLoadMore
        phase={phase}
        shown={state.posts.length}
        total={state.total}
        error={state.error}
        fallback={{ tab: state.tab, page: fallbackPage }}
        onLoadMore={loadMore}
      />
    </>
  );
}
