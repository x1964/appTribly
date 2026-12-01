"use client";

import Link from "next/link";
import { useActionState } from "react";
import { MessageSquare, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  adminDeleteCommentAction,
  adminDeletePostAction,
} from "@/features/admin/actions";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { profileHref } from "@/lib/username";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function DeletePostButton({ postId, excerpt }: { postId: string; excerpt: string }) {
  const [state, action] = useActionState(adminDeletePostAction, INITIAL_STATE);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="postId" value={postId} />
      <SubmitButton
        size="sm"
        variant="outline"
        pendingLabel="Deleting…"
        className="text-red-700 hover:border-red-300 hover:bg-red-50"
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        Delete post
      </SubmitButton>
      <span className="sr-only">Delete post: {excerpt}</span>
      {state.status === "error" ? (
        <span role="alert" className="text-xs text-red-700">{state.message}</span>
      ) : null}
    </form>
  );
}

function DeleteCommentButton({ commentId, excerpt }: { commentId: string; excerpt: string }) {
  const [state, action] = useActionState(adminDeleteCommentAction, INITIAL_STATE);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="commentId" value={commentId} />
      <SubmitButton
        size="sm"
        variant="outline"
        pendingLabel="Deleting…"
        className="text-red-700 hover:border-red-300 hover:bg-red-50"
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        Delete
      </SubmitButton>
      <span className="sr-only">Delete comment: {excerpt}</span>
      {state.status === "error" ? (
        <span role="alert" className="text-xs text-red-700">{state.message}</span>
      ) : null}
    </form>
  );
}

/**
 * The content moderation tab: the 30 newest posts and comments with a delete
 * control on each. Deletion goes through `admin_delete_post` /
 * `admin_delete_post_comment`, which re-check the admin in the database.
 */
export function AdminContent({ controls }: AdminData) {
  if (!controls) {
    return (
      <Alert tone="info" title="Content moderation needs the latest migration">
        <p>
          Apply{" "}
          <code className="break-all font-mono text-xs">
            supabase/migrations/0058_admin_controls.sql
          </code>{" "}
          to unlock post and comment moderation, community management and the
          analytics chart. Every other section keeps working.
        </p>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Recent posts</CardTitle>
          <p className="text-sm text-slate-600">
            The 30 newest posts across the platform. Deleting a post removes its
            comments, likes and bookmarks with it.
          </p>
        </CardHeader>
        <CardContent>
          {controls.posts.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
              No posts yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {controls.posts.map((post) => (
                <li key={post.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={profileHref(post.authorUsername)}
                          className="text-sm font-medium text-slate-900 hover:text-brand-800"
                        >
                          {post.authorDisplayName}
                        </Link>
                        <span className="text-xs text-slate-400">@{post.authorUsername}</span>
                        <Badge tone="neutral">
                          {post.commentCount} comment{post.commentCount === 1 ? "" : "s"}
                        </Badge>
                        <Badge tone="neutral">
                          {post.likeCount} like{post.likeCount === 1 ? "" : "s"}
                        </Badge>
                      </div>
                      <p className="mt-1.5 line-clamp-3 text-sm leading-6 text-slate-700">
                        {post.excerpt}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatLocalDateTime(post.createdAt, "en-US")}
                      </p>
                    </div>
                    <DeletePostButton postId={post.id} excerpt={post.excerpt} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare aria-hidden="true" className="size-4 text-slate-400" />
            Recent comments
          </CardTitle>
          <p className="text-sm text-slate-600">
            The 30 newest comments. Each one links back to the post it belongs to.
          </p>
        </CardHeader>
        <CardContent>
          {controls.comments.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
              No comments yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {controls.comments.map((comment) => (
                <li key={comment.id} className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={profileHref(comment.authorUsername)}
                          className="text-sm font-medium text-slate-900 hover:text-brand-800"
                        >
                          {comment.authorDisplayName}
                        </Link>
                        <span className="text-xs text-slate-400">@{comment.authorUsername}</span>
                        <Link
                          href={`/feed/${comment.postId}`}
                          className="text-xs text-brand-700 hover:text-brand-900 hover:underline"
                        >
                          on: {comment.postExcerpt}…
                        </Link>
                      </div>
                      <p className="mt-1.5 line-clamp-3 text-sm leading-6 text-slate-700">
                        {comment.excerpt}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatLocalDateTime(comment.createdAt, "en-US")}
                      </p>
                    </div>
                    <DeleteCommentButton commentId={comment.id} excerpt={comment.excerpt} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
