"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessagesSquare, Trash } from "lucide-react";
import { deleteCommentAction, loadCommentsAction } from "@/features/feed/actions";
import { CommentForm } from "@/features/feed/components/comment-form";
import type { PostCommentsResult } from "@/features/feed/queries";
import { roleLabel } from "@/lib/labels";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";

/**
 * The comment thread of one post, rendered under the post itself.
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
  onTotalChange,
}: {
  /** Anchor id, so the button that opens the thread can point at it. */
  id: string;
  postId: string;
  /** Comments the page already read, or absent on a feed where they were not. */
  initial?: PostCommentsResult;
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
      className="mt-3 flex scroll-mt-24 flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4"
    >
      {mutationError ? (
        <Alert tone="error" title="That did not work">
          <p>{mutationError}</p>
        </Alert>
      ) : null}

      {result === null ? (
        <CommentsPlaceholder />
      ) : result.failed ? (
        <Alert tone="error" title="We could not load the comments">
          <p>Close this thread and open it again to retry.</p>
        </Alert>
      ) : result.comments.length === 0 ? (
        <EmptyState
          className="border-slate-200 bg-white py-8"
          icon={<MessagesSquare aria-hidden="true" className="size-6" />}
          title="No comments yet"
          description="Be the first to add something useful — a question counts."
        />
      ) : (
        <>
          {result.truncated ? (
            <Alert tone="info">
              Showing the first {result.comments.length} of {result.total} comments.
            </Alert>
          ) : null}

          <ul className="flex flex-col gap-4">
            {result.comments.map((comment) => (
              <li key={comment.id} className="flex items-start gap-3">
                <Avatar name={comment.authorDisplayName} src={comment.authorAvatarUrl} size="sm" />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <Link
                      href={`/members/${comment.authorUsername}`}
                      className="text-sm font-semibold text-slate-900 hover:text-brand-800"
                    >
                      {comment.authorDisplayName}
                    </Link>
                    <span className="text-xs text-slate-500">@{comment.authorUsername}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <LocalDateTime
                      value={comment.createdAt}
                      mode="relative"
                      className="text-xs text-slate-500"
                    />
                    <span className="text-xs text-slate-500">
                      · {roleLabel(comment.authorPrimaryRole)}
                    </span>
                  </div>

                  <p className="mt-1 text-sm leading-relaxed break-words whitespace-pre-line text-slate-700">
                    {comment.content}
                  </p>
                </div>

                {comment.isAuthor ? (
                  <ConfirmDialog
                    trigger={<span className="sr-only">Delete your comment</span>}
                    triggerVariant="ghost"
                    icon={<Trash aria-hidden="true" className="size-4" />}
                    title="Delete this comment?"
                    description="Your comment is removed from the thread. This cannot be undone."
                    confirmLabel="Delete comment"
                    pendingLabel="Deleting…"
                    action={removeComment}
                    hiddenFields={{ commentId: comment.id, postId }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="border-t border-slate-200 pt-4">
        <CommentForm postId={postId} onPosted={reload} />
      </div>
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
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3.5 w-full max-w-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}