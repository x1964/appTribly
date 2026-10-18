"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark, Heart, MessageCircle } from "lucide-react";
import { setPostBookmarkAction, setPostLikeAction } from "@/features/feed/actions";
import { postPath } from "@/features/feed/rules";
import { CopyLinkButton } from "@/features/feed/components/copy-link-button";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

/**
 * Like, comment, save and share for one post.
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

  // The row sits flush with the card's text, so the first control is pulled back
  // by its own horizontal padding instead of starting indented.
  const actionClass =
    "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-60";
  const activeClass = "bg-brand-50 text-brand-700 hover:bg-brand-100 hover:text-brand-800";

  return (
    <div className="flex flex-col gap-2">
      <div className="-ms-2.5 flex flex-wrap items-center gap-0.5 pt-2">
        <button
          type="button"
          onClick={toggleLike}
          aria-pressed={liked}
          disabled={pending}
          className={cn(actionClass, liked && activeClass)}
        >
          <Heart aria-hidden="true" className={cn("size-4", liked && "fill-current")} />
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

        <CopyLinkButton path={postPath(postId)} label="Share" className={cn(actionClass, "ms-auto")} />
      </div>

      {error ? (
        <Alert tone="error" className="py-2">
          {error}
        </Alert>
      ) : null}
    </div>
  );
}
