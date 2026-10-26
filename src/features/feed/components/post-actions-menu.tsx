import Link from "next/link";
import { Ellipsis, Pencil, Trash } from "lucide-react";
import { deletePostAction } from "@/features/feed/actions";
import { canManagePost, postPath } from "@/features/feed/rules";
import { CopyLinkButton } from "@/features/feed/components/copy-link-button";
import { FriendControl } from "@/features/friends/components/friend-control";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { FeedPost } from "@/types/domain";

/**
 * The contextual menu on a post.
 *
 * It only ever offers what the viewer is allowed to do: the author gets edit and
 * delete (both re-checked in the database), everybody else gets the relationship
 * they have with the author, report and a copy of the link. Deleting always goes
 * through a confirmation step, because a post takes its comments and likes with
 * it.
 *
 * The relationship row is the same control the author's profile draws, fed by
 * the same derived status (`v_post_feed.author_friendship_status`, computed by
 * the database from the viewer), so the menu cannot offer to add somebody the
 * profile already calls a friend. Following is not repeated here: it is the one
 * relationship with a dedicated view of its own in the feed, and the author's
 * name in the card is already a link to the profile where it lives.
 */
export function PostActionsMenu({ post }: { post: FeedPost }) {
  const canManage = canManagePost(post.isAuthor);

  return (
    <details className="relative shrink-0">
      <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
        <Ellipsis aria-hidden="true" className="size-4" />
        <span className="sr-only">Post actions</span>
      </summary>

      <div className="absolute right-0 z-30 mt-1 flex w-60 flex-col gap-0.5 rounded-lg border border-slate-200 bg-white p-1.5 text-left shadow-lg">
        <CopyLinkButton
          path={postPath(post.id)}
          label="Copy link to post"
          className="w-full justify-start font-normal"
        />

        {canManage ? (
          <>
            <Link
              href={`${postPath(post.id)}?edit=1`}
              className="inline-flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-normal text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <Pencil aria-hidden="true" className="size-4" />
              Edit post
            </Link>

            <ConfirmDialog
              trigger="Delete post"
              triggerVariant="ghost"
              triggerClassName="w-full justify-start font-normal"
              icon={<Trash aria-hidden="true" className="size-4" />}
              title="Delete this post?"
              description="Your post, its comments and its likes are removed. This cannot be undone."
              confirmLabel="Delete post"
              pendingLabel="Deleting…"
              action={deletePostAction}
              hiddenFields={{ postId: post.id }}
            />
          </>
        ) : (
          <>
            {post.authorFriendshipStatus ? (
              <div className="mt-0.5 flex flex-col gap-0.5 border-t border-slate-100 pt-1.5">
                <FriendControl
                  userId={post.authorId}
                  displayName={post.authorDisplayName ?? "this member"}
                  isSelf={false}
                  status={post.authorFriendshipStatus}
                  variant="compact"
                />
              </div>
            ) : null}

            <ReportDialog
              subjectType="post"
              subjectId={post.id}
              subjectLabel="this post"
              triggerLabel="Report post"
            />
          </>
        )}
      </div>
    </details>
  );
}
