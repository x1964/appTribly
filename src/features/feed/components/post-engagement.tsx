"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Bookmark, MessageCircle, ThumbsUp } from "lucide-react";
import { setPostBookmarkAction, setPostLikeAction } from "@/features/feed/actions";
import { PostCommentThread } from "@/features/feed/components/post-comment-thread";
import type { PostCommentsResult } from "@/features/feed/queries";
import { Alert } from "@/components/ui/alert";
import { TOUCH_HEIGHT } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Like, comment and save for one post. Sharing lives in the post actions menu.
 *
 * Both toggles are optimistic and *roll back* on failure: the button flips and
 * the count moves immediately, and if the Server Action reports a problem the
 * previous state is restored and the reason is shown. Nothing is ever left
 * counting a like the database refused to store.
 *
 * The counts are always the stored ones, including zero — there is no "hide the
 * count until it looks impressive" rule, and no invented number for a post that
 * nobody has reacted to yet.
 *
 * The comment button is a disclosure, not a link: the thread opens underneath the
 * post it belongs to, so reading and replying never costs the reader their place
 * in the feed. Nothing is fetched until it is opened — see `PostCommentThread`.
 */
export function PostEngagement({
  postId,
  likeCount,
  isLiked,
  isBookmarked,
  commentCount,
  commentsDisabled = false,
  initialComments,
  renderedAt,
}: {
  postId: string;
  likeCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  commentCount: number;
  /** True when the author turned comments off; the thread stays readable. */
  commentsDisabled?: boolean;
  /**
   * Comments the page already read. Their presence is also the signal that the
   * thread starts open: a page that went to the trouble of loading them is a page
   * about this post, and one that did not is a feed.
   */
  initialComments?: PostCommentsResult;
  /** The instant the post card was rendered at, passed on to the thread. */
  renderedAt: number;
}) {
  const [liked, setLiked] = useState(isLiked);
  const [count, setCount] = useState(likeCount);
  const [bookmarked, setBookmarked] = useState(isBookmarked);
  const [commentsOpen, setCommentsOpen] = useState(Boolean(initialComments));
  const [commentTotal, setCommentTotal] = useState(commentCount);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const threadId = `comments-${postId}`;
  const serverValues = useRef({ isLiked, likeCount, isBookmarked, commentCount });

  // A server revalidation (a new first page after a comment, or the sync after a
  // route refresh) hands this card fresh values. Local state starts as the
  // server's answer, so it has to adopt later answers too — otherwise a card
  // that stayed mounted through `FeedStream`'s merge keeps an older like or
  // comment count than the post beside it.
  //
  // The comparison is against the *previous server props*, not the current
  // local state: a like or bookmark succeeds without revalidating the feed, so
  // the props stay at their old values while the action's authoritative answer
  // is already on screen. Syncing on every render would undo that answer.
  useEffect(() => {
    if (pending) return;

    const previous = serverValues.current;
    if (
      previous.isLiked === isLiked &&
      previous.likeCount === likeCount &&
      previous.isBookmarked === isBookmarked &&
      previous.commentCount === commentCount
    ) {
      return;
    }

    serverValues.current = { isLiked, likeCount, isBookmarked, commentCount };
    setLiked(isLiked);
    setCount(likeCount);
    setBookmarked(isBookmarked);
    setCommentTotal(commentCount);
  }, [pending, isLiked, likeCount, isBookmarked, commentCount]);

  function toggleLike() {
    const next = !liked;
    setLiked(next);
    setCount((current) => Math.max(0, current + (next ? 1 : -1)));
    setError(null);

    startTransition(async () => {
      const result = await setPostLikeAction({ postId, liked: next });

      if (result.status === "error") {
        setLiked(!next);
        setCount((current) => Math.max(0, current + (next ? -1 : 1)));
        setError(result.message ?? "We could not save your like.");
        return;
      }

      if (typeof result.active === "boolean") setLiked(result.active);
      if (typeof result.count === "number") setCount(result.count);
    });
  }

  function toggleBookmark() {
    const next = !bookmarked;
    setBookmarked(next);
    setError(null);

    startTransition(async () => {
      const result = await setPostBookmarkAction({ postId, bookmarked: next });

      if (result.status === "error") {
        setBookmarked(!next);
        setError(result.message ?? "We could not save that bookmark.");
        return;
      }

      if (typeof result.active === "boolean") setBookmarked(result.active);
    });
  }

  // The pills match the reference: 36px tall, a soft slate fill, an 18px mark
  // and the count only when there is one to state. Save is a secondary,
  // icon-only control at the far end so the two reference pills stay the row's
  // subject while the existing bookmark feature keeps its place.
  const actionClass =
    `inline-flex ${TOUCH_HEIGHT} items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3`;
  const activeClass = "bg-brand-100 text-brand-800 hover:bg-brand-200 hover:text-brand-900";
  const saveClass =
    "ms-auto inline-flex size-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60 sm:size-9";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-nowrap items-center gap-1.5 pt-3 sm:gap-2">
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked}
          disabled={pending}
          className={cn(actionClass, liked && activeClass)}
        >
          <ThumbsUp
            aria-hidden="true"
            className={cn("size-[18px]", liked && "fill-current")}
          />
          {count > 0 ? <span className="tabular-nums">{count}</span> : null}
          <span className="sr-only">
            {liked
              ? "Remove your like from this post"
              : count > 0
                ? `Like this post, ${count} ${count === 1 ? "like" : "likes"}`
                : "Like this post, no likes yet"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCommentsOpen((open) => !open)}
          aria-expanded={commentsOpen}
          aria-controls={commentsOpen ? threadId : undefined}
          className={cn(actionClass, commentsOpen && activeClass)}
        >
          <MessageCircle
            aria-hidden="true"
            className={cn("size-[18px]", commentsOpen && "fill-current")}
          />
          {commentTotal > 0 ? (
            <span className="tabular-nums">{commentTotal}</span>
          ) : null}
          <span className="sr-only">
            {commentsOpen ? "Hide the comments" : showCommentsLabel(commentTotal)}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleBookmark}
          aria-pressed={bookmarked}
          disabled={pending}
          title={bookmarked ? "Remove from saved posts" : "Save this post"}
          className={cn(
            saveClass,
            bookmarked &&
              "bg-brand-50 text-brand-700 hover:bg-brand-100 hover:text-brand-800",
          )}
        >
          <Bookmark
            aria-hidden="true"
            className={cn("size-[18px]", bookmarked && "fill-current")}
          />
          <span className="sr-only">
            {bookmarked
              ? "Remove this post from your private saved posts"
              : "Save this post privately"}
          </span>
        </button>
      </div>

      {error ? (
        <Alert tone="error" className="py-2">
          {error}
        </Alert>
      ) : null}

      {commentsOpen ? (
        <PostCommentThread
          id={threadId}
          postId={postId}
          initial={initialComments}
          renderedAt={renderedAt}
          commentsDisabled={commentsDisabled}
          onTotalChange={setCommentTotal}
        />
      ) : null}
    </div>
  );
}

/** What the comment button says to a screen reader, matching the visible count. */
function showCommentsLabel(total: number): string {
  if (total === 0) return "Open the comments, none yet";
  return total === 1 ? "Open the comments, 1 so far" : `Open the comments, ${total} so far`;
}
