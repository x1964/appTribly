import Link from "next/link";
import { Ellipsis, Pencil, Trash } from "lucide-react";
import { deletePostAction } from "@/features/feed/actions";
import { canManagePost, postPath } from "@/features/feed/rules";
import { CopyLinkButton } from "@/features/feed/components/copy-link-button";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { FeedPost } from "@/types/domain";

/**
 * The contextual menu on a post.
 *
 * It only ever offers what the viewer is allowed to do: the author gets edit and
 * delete (both re-checked in the database), everybody else gets report and a copy
 * of the link. Deleting always goes through a confirmation step, because a post
 * takes its comments and likes with it.
 */
export function PostActionsMenu({ post }: { post: FeedPost }) {
  const canManage = canManagePost(post.isAuthor);

  return (
    <details className="relative">
      <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800">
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
              className="inline-flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-normal text-slate-700 hover:bg-slate-100"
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
          <ReportDialog
            subjectType="post"
            subjectId={post.id}
            subjectLabel="this post"
            triggerLabel="Report post"
          />
        )}
      </div>
    </details>
  );
}
