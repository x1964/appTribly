"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import {
  commentFormValues,
  commentIdSchema,
  commentSchema,
  postFormValues,
  postIdSchema,
  postSchema,
} from "@/features/feed/schemas";
import { getPostComments } from "@/features/feed/queries";
import { resolveSkillSlugs } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PostCommentsResult } from "@/features/feed/queries";
import type { ActionState } from "@/types/domain";

/**
 * Community feed Server Actions.
 *
 * The caller is always re-derived from the verified session and travels into the
 * database as `author_id` / `user_id`; a tampered form can therefore only ever
 * write as itself. Everything else — who may edit or delete a post, who may
 * attribute one to a tribe, whether a post is visible to the caller at all — is
 * re-checked by the policies in supabase/migrations/0004_post_feed.sql, so the
 * interface and the database can never disagree about a member's rights.
 *
 * Likes and bookmarks deliberately do *not* revalidate the feed: the control
 * holds its own optimistic state and adopts the authoritative count the action
 * returns, which avoids a needless re-render of the whole list on every tap.
 */

function invalid(error: ZodError): ActionState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: collectFieldErrors(error.issues),
  };
}

function notConfigured(): ActionState {
  return errorState(
    "Tribly is not connected to Supabase yet. Add your project credentials to .env.local (see docs/SETUP.md).",
  );
}

async function requireViewerId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer.status === "ready" ? viewer.userId : null;
}

const SESSION_EXPIRED = "Your session has expired. Sign in again and retry.";

/** The state a like or bookmark control needs to correct itself after a failure. */
export type EngagementResult = {
  status: "success" | "error";
  message?: string;
  /** Authoritative on/off state after the mutation, when it could be read back. */
  active?: boolean;
  /** Authoritative like count after the mutation, when it could be read back. */
  count?: number;
};

// ---------------------------------------------------------------------------
// Publishing, editing, deleting
// ---------------------------------------------------------------------------

export async function createPostAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState(SESSION_EXPIRED);

  const parsed = postSchema.safeParse(postFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const input = parsed.data;
  const catalogue = await getSkillCatalogue();
  const topics = resolveSkillSlugs(catalogue, input.topicTags);
  if (!topics) {
    return fieldErrorState({
      topicTags: "One of the selected topics is not in the skill catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: userId,
      content: input.content,
      topic_tags: topics.slugs,
      tribe_id: input.tribeId,
      focus_duration_minutes: input.focusMinutes,
    })
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not publish your post. Please try again."));
  }
  if (!data) return errorState("We could not publish your post. Please try again.");

  // Re-rendering the feed here is what keeps it current for everyone else: the
  // new post shows in Latest and on the author's profile, which is why the
  // success message says where it is. For You never shows a member their own
  // posts, so on that view the notice is the whole confirmation.
  revalidatePath("/feed");
  revalidatePath(`/feed/${data.id}`);

  return successState("Your post is live. You will find it in Latest and on your profile.");
}

export async function updatePostAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState(SESSION_EXPIRED);

  const postId = postIdSchema.safeParse(formData.get("postId"));
  if (!postId.success) return errorState("That post reference is not valid.");

  const parsed = postSchema.safeParse(postFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const input = parsed.data;
  const catalogue = await getSkillCatalogue();
  const topics = resolveSkillSlugs(catalogue, input.topicTags);
  if (!topics) {
    return fieldErrorState({
      topicTags: "One of the selected topics is not in the skill catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("posts")
    .update({
      content: input.content,
      topic_tags: topics.slugs,
      tribe_id: input.tribeId,
    })
    .eq("id", postId.data)
    .eq("author_id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not save your changes. Please try again."));
  }
  if (!data) return errorState("Only the author can edit a post.");

  revalidatePath("/feed");
  revalidatePath(`/feed/${postId.data}`);

  return successState("Your post is updated.");
}

/** Author-only. Deleting a post cascades to its likes, comments and bookmarks. */
export async function deletePostAction(formData: FormData): Promise<void> {
  const postId = postIdSchema.safeParse(formData.get("postId"));
  if (!postId.success) redirect("/feed?error=post-not-found");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("posts")
    .delete()
    .eq("id", postId.data)
    .eq("author_id", userId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    const code = error ? "NOT_AUTHORIZED" : "post-not-found";
    revalidatePath(`/feed/${postId.data}`);
    redirect(`/feed/${postId.data}?error=${code}`);
  }

  revalidatePath("/feed");
  redirect("/feed?notice=post-deleted");
}

// ---------------------------------------------------------------------------
// Engagement: likes and private bookmarks
// ---------------------------------------------------------------------------

async function readLikeState(postId: string): Promise<{ liked: boolean; count: number } | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_post_feed")
    .select("is_liked, like_count")
    .eq("id", postId)
    .maybeSingle();

  if (error || !data) return null;
  return { liked: data.is_liked, count: data.like_count };
}

export async function setPostLikeAction(input: {
  postId: string;
  liked: boolean;
}): Promise<EngagementResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Tribly is not connected to Supabase yet. See docs/SETUP.md.",
    };
  }

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const postId = postIdSchema.safeParse(input.postId);
  if (!postId.success) return { status: "error", message: "That post reference is not valid." };

  const supabase = await createSupabaseServerClient();

  if (input.liked) {
    const { error } = await supabase
      .from("post_likes")
      .insert({ post_id: postId.data, user_id: userId });

    // 23505 means the like is already there, which is the requested end state.
    if (error && error.code !== "23505") {
      return {
        status: "error",
        message: toUserMessage(error, "We could not save your like. Please try again."),
      };
    }
  } else {
    const { error } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", postId.data)
      .eq("user_id", userId);

    if (error) {
      return {
        status: "error",
        message: toUserMessage(error, "We could not remove your like. Please try again."),
      };
    }
  }

  const authoritative = await readLikeState(postId.data);
  return {
    status: "success",
    active: authoritative?.liked ?? input.liked,
    count: authoritative?.count,
  };
}

export async function setPostBookmarkAction(input: {
  postId: string;
  bookmarked: boolean;
}): Promise<EngagementResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Tribly is not connected to Supabase yet. See docs/SETUP.md.",
    };
  }

  const userId = await requireViewerId();
  if (!userId) return { status: "error", message: SESSION_EXPIRED };

  const postId = postIdSchema.safeParse(input.postId);
  if (!postId.success) return { status: "error", message: "That post reference is not valid." };

  const supabase = await createSupabaseServerClient();

  if (input.bookmarked) {
    const { error } = await supabase
      .from("post_bookmarks")
      .insert({ post_id: postId.data, user_id: userId });

    if (error && error.code !== "23505") {
      return {
        status: "error",
        message: toUserMessage(error, "We could not save that post. Please try again."),
      };
    }
  } else {
    const { error } = await supabase
      .from("post_bookmarks")
      .delete()
      .eq("post_id", postId.data)
      .eq("user_id", userId);

    if (error) {
      return {
        status: "error",
        message: toUserMessage(error, "We could not remove that bookmark. Please try again."),
      };
    }
  }

  return { status: "success", active: input.bookmarked };
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

export async function createCommentAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState(SESSION_EXPIRED);

  const values = commentFormValues(formData);
  const postId = postIdSchema.safeParse(values.postId);
  if (!postId.success) return errorState("That post reference is not valid.");

  const parsed = commentSchema.safeParse({ content: values.content });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("post_comments").insert({
    post_id: postId.data,
    author_id: userId,
    content: parsed.data.content,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not post your comment. Please try again."));
  }

  revalidatePath(`/feed/${postId.data}`);
  revalidatePath("/feed");

  return successState("Comment added.");
}

/**
 * A member may delete their own comment and nobody else's.
 *
 * Returns its outcome instead of redirecting. The thread that calls this lives
 * inside a post on the feed, and bouncing the reader onto the post's own page to
 * watch their comment disappear would lose them their place. The thread re-reads
 * the list from the answer, so the row goes when the database says it went.
 */
export async function deleteCommentAction(formData: FormData): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const commentId = commentIdSchema.safeParse(formData.get("commentId"));
  const postId = postIdSchema.safeParse(formData.get("postId"));
  if (!commentId.success || !postId.success) {
    return errorState("That comment reference is not valid.");
  }

  const userId = await requireViewerId();
  if (!userId) return errorState(SESSION_EXPIRED);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("post_comments")
    .delete()
    .eq("id", commentId.data)
    .eq("author_id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not delete that comment. Please try again."));
  }
  if (!data) return errorState("Only the author can delete a comment.");

  // The post's own page and any other page showing the count should not keep
  // serving the one we just removed.
  revalidatePath(`/feed/${postId.data}`);
  revalidatePath("/feed");

  return successState("Your comment is deleted.");
}

/**
 * Reads one post's first page of comments.
 *
 * Exists because the thread under a post is opened on demand: a page of ten
 * posts does not load ten threads nobody asked for, so the list arrives when a
 * member actually opens one. The read itself is the same `getPostComments` the
 * post's own page runs, through the same RLS-scoped client, so the two can never
 * show a different set of comments — and the caller's session is re-derived
 * here, exactly as it would be for a write.
 */
export async function loadCommentsAction(postId: string): Promise<PostCommentsResult> {
  const nothing: PostCommentsResult = {
    comments: [],
    total: 0,
    truncated: false,
    failed: true,
  };

  if (!isSupabaseConfigured()) return nothing;

  const userId = await requireViewerId();
  if (!userId) return nothing;

  const parsed = postIdSchema.safeParse(postId);
  if (!parsed.success) return nothing;

  return getPostComments(parsed.data);
}
