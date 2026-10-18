"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, MessageCircle, ThumbsUp } from "lucide-react";
import { setPostBookmarkAction, setPostLikeAction } from "@/features/feed/actions";
import { postPath } from "@/features/feed/rules";
import { Alert } from "@/components/ui/alert";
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
 */
export function PostEngagement({
  postId,
  likeCount,
  isLiked,
  isBookmarked,
  commentCount,
}: {
  postId: string;
  likeCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
  commentCount: number;
}) {
  const [liked, setLiked] = useState(isLiked);
  const [count, setCount] = useState(likeCount);
  const [bookmarked, setBookmarked] = useState(isBookmarked);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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

  // The pills carry their own background, so they align with the card's text
  // without the negative-margin trick the old ghost buttons needed.
  const actionClass =
    "inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60";
  const activeClass = "bg-brand-100 text-brand-800 hover:bg-brand-200 hover:text-brand-900";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 pt-2.5">
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked}
          disabled={pending}
          className={cn(actionClass, liked && activeClass)}
        >
          <ThumbsUp aria-hidden="true" className={cn("size-4", liked && "fill-current")} />
          <span className="tabular-nums">{count}</span>
          <span className="sr-only">
            {liked ? "Remove your like from this post" : "Like this post"}
          </span>
        </button>

        <Link href={`${postPath(postId)}#comments`} className={actionClass}>
          <MessageCircle aria-hidden="true" className="size-4" />
          <span className="tabular-nums">{commentCount}</span>
          <span className="sr-only">
            {commentCount === 1 ? "Read 1 comment" : `Read ${commentCount} comments`}
          </span>
        </Link>

        <button
          type="button"
          onClick={toggleBookmark}
          aria-pressed={bookmarked}
          disabled={pending}
          className={cn(actionClass, bookmarked && activeClass)}
        >
          <Bookmark
            aria-hidden="true"
            className={cn("size-4", bookmarked && "fill-current")}
          />
          <span>{bookmarked ? "Saved" : "Save"}</span>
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
    </div>
  );
}
