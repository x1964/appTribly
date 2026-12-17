import {
  deletePostAction,
  publishPostToGlobalAction,
  removePostFromGlobalAction,
} from "@/features/feed/actions";
import { ArchivePostButton } from "@/features/feed/components/archive-post-button";
import { canManagePost } from "@/features/feed/rules";
import { Ellipsis, Globe2, Pencil, Trash } from "lucide-react";
import { FriendControl } from "@/features/friends/components/friend-control";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { FeedPost } from "@/types/domain";

/**
 * The contextual menu on a post.
 *
 * It only ever offers what the viewer is allowed to do: the author gets edit and
 * delete (both re-checked in the database), everybody else gets the relationship
 * they have with the author and report. Deleting always goes
 * through a confirmation step, because a post takes its comments and likes with
 * it.
 *
 * The relationship row is the same control the author's profile draws, fed by
 * the same derived status (`v_post_feed.author_friendship_status`, computed by
 * the database from the viewer), so the menu cannot offer to add somebody the
 * profile already calls a friend. Following is not repeated here: it is the one
 * relationship with a dedicated view of its own in the feed, and the author's
 * name in the card is already a link to the profile where it lives.
 *
 * The last row is the community distribution control (0045). It is drawn only
 * when `v_post_feed.can_manage_publication` is true — the database has already
 * decided the viewer owns or administers a public community — and the action
 * behind it re-checks that decision. `returnTo` is where the member was when
 * they acted, so the notice appears on the page they were reading.
 */
export function PostActionsMenu({
  post,
  returnTo,
  onEdit,
  onArchived,
}: {
  post: FeedPost;
  returnTo?: string;
  /** Opens the card's inline editor; only meaningful for the post's author. */
  onEdit?: () => void;
  /** Called after a successful archive/restore so the list can drop the row. */
  onArchived?: () => void;
}) {
  const canManage = canManagePost(post.isAuthor);
  const destination = returnTo ?? "/feed";
  const canPublish = post.tribeId !== null && post.canManagePublication;

  return (
    <details className="relative shrink-0">
      <summary className="flex size-8 cursor-pointer list-none items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
        <Ellipsis aria-hidden="true" className="size-4" />
        <span className="sr-only">Post actions</span>
      </summary>

      <div className="absolute end-0 z-30 mt-1 flex w-60 flex-col gap-0.5 rounded-lg border border-slate-200 bg-white p-1.5 text-start shadow-lg">
        {canPublish ? (
          <div className="mt-0.5 flex flex-col gap-0.5 border-t border-slate-100 pt-1.5">
            {post.distributionScope === "global" ? (
              <ConfirmDialog
                trigger="Remove from Global Feed"
                triggerVariant="ghost"
                triggerClassName="w-full justify-start font-normal"
                icon={<Globe2 aria-hidden="true" className="size-4" />}
                title="Remove this post from the global feed?"
                description="The post leaves Tribly's global feed immediately. It stays in this community, with its comments and likes, and members can still read it here."
                confirmLabel="Remove from global feed"
                pendingLabel="Removing…"
                variant="outline"
                action={removePostFromGlobalAction}
                hiddenFields={{ postId: post.id, returnTo: destination }}
              />
            ) : (
              <ConfirmDialog
                trigger="Publish to Global Feed"
                triggerVariant="ghost"
                triggerClassName="w-full justify-start font-normal"
                icon={<Globe2 aria-hidden="true" className="size-4" />}
                title="Publish this post to the global feed?"
                description="This community is public, so publishing makes the post eligible for Tribly's global feed, where every member can read it. It stays in the community, and you can remove it from the global feed at any time. Comments and likes are unaffected."
                confirmLabel="Publish to global feed"
                pendingLabel="Publishing…"
                action={publishPostToGlobalAction}
                hiddenFields={{ postId: post.id, returnTo: destination }}
              />
            )}
          </div>
        ) : null}

        {canManage ? (
          <>
            {onEdit ? (
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm font-normal text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                <Pencil aria-hidden="true" className="size-4" />
                Edit post
              </button>
            ) : null}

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
            {/*
              Archive is the member's own "not for me" mark (0074): reversible,
              so no confirmation, and offered on every post that is not the
              viewer's own — the author deletes instead.
            */}
            <ArchivePostButton
              postId={post.id}
              archived={post.isArchived === true}
              onDone={onArchived}
            />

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
