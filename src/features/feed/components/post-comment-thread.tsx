"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircleOff, Trash } from "lucide-react";
import { deleteCommentAction, loadCommentsAction } from "@/features/feed/actions";
import { CommentForm } from "@/features/feed/components/comment-form";
import { PostTimestamp } from "@/features/feed/components/post-timestamp";
import type { PostCommentsResult } from "@/features/feed/queries";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/feedback";
import { profileHref } from "@/lib/username";

/**
 * The comment thread of one post, rendered under the post itself.
 *
 * Laid out flush with the card, not in a panel of its own: the avatar sits on
 * the same left edge as the post's own avatar and there is no box around any of
 * it, so the thread reads as the post continuing rather than as a second,
 * unrelated card. That is the design reference in `docs/design-references/`.
 *
 * The composer comes first, above the replies. Opening the thread is usually a
 * decision to say something, and putting the box at the top means replying never
 * costs a scroll to the bottom of a long thread. The replies are read on the way
 * past it.
 *
 * Two ways in, because the same thread has to serve two pages:
 *
 *   * the feed and a profile pass no `initial`, so the thread reads its own first
 *     page the moment it is opened. That is the point of it being a client
 *     component: a page of ten posts does not load ten threads nobody asked for,
 *     and the read happens on the tap that wants it.
 *   * a post's own page already has the comments, so it passes them as `initial`
 *     and the thread renders them with no round trip and no spinner on a page
 *     whose entire subject is the post.
 *
 * Whatever the source, the list on screen belongs to this component. Posting or
 * deleting re-reads through the same `loadCommentsAction` the first read used, so
 * what is shown is what the database returned rather than a guess assembled in
 * the browser — and the count beside the comment button is corrected from the
 * same answer.
 *
 * `result` being null is the only loading state there is: it means "the read has
 * not answered yet", which is true exactly once, at the start.
 */
export function PostCommentThread({
  id,
  postId,
  initial,
  renderedAt,
  commentsDisabled = false,
  onTotalChange,
}: {
  /** Anchor id, so the button that opens the thread can point at it. */
  id: string;
  postId: string;
  /** Comments the page already read, or absent on a feed where they were not. */
  initial?: PostCommentsResult;
  /** The post card's render time, for the comments drawn with it on the server. */
  renderedAt?: number;
  /** True when the author turned comments off: existing replies stay readable. */
  commentsDisabled?: boolean;
  /** Reports the authoritative count back, for the button that opened the thread. */
  onTotalChange?: (total: number) => void;
}) {
  const [result, setResult] = useState<PostCommentsResult | null>(initial ?? null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  /**
   * The read, shared by the first load and every reload so there is one place
   * that decides what the thread is looking at. It deliberately does not set
   * state itself: `onTotalChange` is the parent's `useState` setter and stable,
   * so this callback can be depended on without re-running anything.
   */
  const read = useCallback(() => loadCommentsAction(postId), [postId]);

  // Runs once. A thread handed server-rendered comments has nothing to read; one
  // without reads exactly once, however often the parent re-renders.
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (initial) return;

    let cancelled = false;
    void (async () => {
      const next = await read();
      if (cancelled) return;
      setResult(next);
      if (!next.failed) onTotalChange?.(next.total);
    })();

    return () => {
      cancelled = true;
    };
  }, [initial, read, onTotalChange]);

  /** Re-reads the thread after a comment was added or removed. */
  const reload = useCallback(async () => {
    const next = await read();
    setResult(next);
    if (!next.failed) onTotalChange?.(next.total);
  }, [read, onTotalChange]);

  /**
   * Deleting goes through the same confirm step as everywhere else, then re-reads
   * the thread. The action no longer navigates: on a feed, being thrown onto a
   * post's own page to watch your comment disappear would lose the reader their
   * place.
   */
  const removeComment = useCallback(
    async (formData: FormData) => {
      const outcome = await deleteCommentAction(formData);
      if (outcome.status === "error") {
        setMutationError(outcome.message ?? "We could not delete that comment.");
        return;
      }
      setMutationError(null);
      await reload();
    },
    [reload],
  );

  return (
    <div
      id={id}
      className="mt-3 flex animate-reveal scroll-mt-24 flex-col gap-4"
    >
      {mutationError ? (
        <Alert tone="error" title="That did not work">
          <p>{mutationError}</p>
        </Alert>
      ) : null}

      {commentsDisabled ? (
        <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
          <MessageCircleOff aria-hidden="true" className="size-4 shrink-0" />
          Comments are off for this post.
        </p>
      ) : (
        <CommentForm postId={postId} onPosted={reload} />
      )}

      {result === null ? (
        <CommentsPlaceholder />
      ) : result.failed ? (
        <Alert tone="error" title="We could not load the comments">
          <p>Close this thread and open it again to retry.</p>
        </Alert>
      ) : result.comments.length === 0 ? (
        <p className="text-sm text-slate-500">No comments yet. Yours would be the first.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-4">
            {result.comments.map((comment) => (
              <li key={comment.id} className="flex items-start gap-3">
                <Avatar
                  name={comment.authorDisplayName}
                  src={comment.authorAvatarUrl}
                  size="sm"
                  className="ring-1 ring-slate-900/5"
                />

                <div className="min-w-0 flex-1">
                  {/*
                    Name and comment are one paragraph, the way a reply reads in
                    the design reference: the writer is a lead-in to what they
                    said, not a heading above it. `whitespace-pre-line` keeps the
                    line breaks the writer typed, so a two-line comment does not
                    silently close up.
                  */}
                  <p className="text-sm leading-relaxed break-words whitespace-pre-line text-slate-700">
                    <Link
                      href={profileHref(comment.authorUsername)}
                      className="font-semibold text-slate-900 decoration-slate-300 underline-offset-2 hover:text-brand-800 hover:underline"
                    >
                      {comment.authorDisplayName}
                    </Link>{" "}
                    {comment.content}
                  </p>

                  {/*
                    The relative time, and the delete step on your own comment.
                    The author's role and handle are deliberately absent for the
                    same reason the post byline leaves them out: they belong on
                    the profile, and a thread is not the place to re-list them on
                    every line.

                    The age is the post's own `PostTimestamp`, so a reply reads
                    `22h` where the post above it reads `22h` — the design
                    reference in `docs/design-references/` draws them alike, and
                    one shared component is the only way they stay alike.
                  */}
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <PostTimestamp value={comment.createdAt} renderedAt={renderedAt} />

                    {comment.isAuthor ? (
                      <ConfirmDialog
                        trigger={<span className="sr-only">Delete your comment</span>}
                        icon={<Trash aria-hidden="true" className="size-3.5" />}
                        triggerVariant="ghost"
                        triggerSize="sm"
                        triggerClassName="h-8 gap-0 px-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        title="Delete this comment?"
                        description="Your comment is removed from the thread. This cannot be undone."
                        confirmLabel="Delete comment"
                        pendingLabel="Deleting…"
                        action={removeComment}
                        hiddenFields={{ commentId: comment.id, postId }}
                      />
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {result.truncated ? (
            <p className="text-xs text-slate-500">
              Showing the first {result.comments.length} of {result.total} comments.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Two grey rows, sized like the comments they stand in for. */
function CommentsPlaceholder() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {[0, 1].map((row) => (
        <div key={row} className="flex items-start gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-full max-w-sm" />
            <Skeleton className="h-3 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}
