import Link from "next/link";
import { MessagesSquare, Trash } from "lucide-react";
import { deleteCommentAction } from "@/features/feed/actions";
import { CommentForm } from "@/features/feed/components/comment-form";
import type { PostCommentsResult } from "@/features/feed/queries";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { roleLabel } from "@/lib/labels";

/**
 * The comment thread of one post.
 *
 * The list is capped at one page and says so when it is: a post with more
 * comments than that shows the newest ones with an explicit count, rather than
 * loading everything and pretending it is short. Deleting your own comment asks
 * first, and the database decides whether it was yours to delete.
 */
export function PostComments({
  postId,
  comments,
  total,
  truncated,
  failed,
}: { postId: string } & PostCommentsResult) {
  return (
    <section id="comments" className="flex scroll-mt-24 flex-col gap-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-slate-900">
        <MessagesSquare aria-hidden="true" className="size-5 text-brand-700" />
        {total === 1 ? "1 comment" : `${total} comments`}
      </h2>

      {failed ? (
        <Alert tone="error" title="We could not load the comments">
          <p>Refresh the page to try again.</p>
        </Alert>
      ) : comments.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare aria-hidden="true" className="size-6" />}
          title="No comments yet"
          description="Be the first to add something useful — a question counts."
        />
      ) : (
        <>
          {truncated ? (
            <Alert tone="info">
              Showing the first {comments.length} of {total} comments.
            </Alert>
          ) : null}

          <ul className="flex flex-col gap-4">
            {comments.map((comment) => (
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

                  <p className="mt-1 text-sm leading-relaxed whitespace-pre-line break-words text-slate-700">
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
                    action={deleteCommentAction}
                    hiddenFields={{ commentId: comment.id, postId }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </>
      )}

      <CommentForm postId={postId} />
    </section>
  );
}
