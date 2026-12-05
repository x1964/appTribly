"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import {
  commentFormValues,
  commentIdSchema,
  commentSchema,
  feedPageRequestSchema,
  postFormValues,
  postIdSchema,
  postImageFileSchema,
  postImageFiles,
  postKeptImageIds,
  postSchema,
} from "@/features/feed/schemas";
import { getPostComments, searchFeedPageAfter } from "@/features/feed/queries";
import type { FeedCursor, FeedPageResult } from "@/features/feed/pagination";
import { PRODUCT_ERRORS } from "@/lib/notices";
import { postImageObjectPath, isMissingPostImagesError } from "@/features/feed/rules";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { safeRedirectPath } from "@/lib/redirects";
import {
  POST_IMAGE_BUCKET,
  POST_IMAGE_MAX_COUNT,
  type PostImageMimeType,
} from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PostCommentsResult } from "@/features/feed/queries";
import type { ActionState, FeedTab } from "@/types/domain";
import type { Database } from "@/types/database.types";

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
// Pictures
// ---------------------------------------------------------------------------

/**
 * Reads whatever was thrown as an error the message helpers understand.
 *
 * The upload path can fail with a driver error, with a plain `Error` or with
 * nothing at all, and the member is owed a sentence in every case.
 */
function thrownError(error: unknown): { message?: string; code?: string } | null {
  if (!error || typeof error !== "object" || !("message" in error)) return null;

  const candidate = error as { message?: unknown; code?: unknown };
  return {
    message: typeof candidate.message === "string" ? candidate.message : undefined,
    code: typeof candidate.code === "string" ? candidate.code : undefined,
  };
}

/**
 * True when the project has not applied the migration that adds the pictures.
 *
 * The check is a code, never the error text: PostgREST says a relation it
 * cannot find in two ways — `PGRST205` and the Postgres code `42P01` behind it
 * — and both mean the same thing here.
 */
async function picturesAreAvailable(
  supabase: SupabaseClient<Database>,
): Promise<boolean> {
  const { error } = await supabase.from("post_images").select("id").limit(1);
  if (!error) return true;

  return !isMissingPostImagesError(error);
}

/**
 * Removes objects from the picture bucket.
 *
 * Called when the rows that named them are already gone, and when an upload
 * failed half way: an object without a row is invisible, so a leftover one
 * costs storage and nothing else. The failure is logged rather than raised —
 * the member's post is what matters, and it is already written.
 */
async function removePostImages(
  supabase: SupabaseClient<Database>,
  paths: readonly string[],
): Promise<void> {
  if (paths.length === 0) return;

  const { error } = await supabase.storage.from(POST_IMAGE_BUCKET).remove([...paths]);
  if (error) {
    console.error("[feed] failed to remove post images:", error.message);
  }
}

/**
 * Uploads the pictures of a post into the member's own folder.
 *
 * The objects go in first and the rows come after: a row without an object
 * would draw a broken picture, while an object without a row is invisible. If an
 * upload fails half way, the objects that did make it are removed again, so a
 * failed attempt leaves nothing behind.
 *
 * Throws when an upload fails; the caller cleans up and reports.
 */
async function uploadPostImages(
  supabase: SupabaseClient<Database>,
  userId: string,
  files: readonly File[],
): Promise<string[]> {
  const paths: string[] = [];

  try {
    for (const file of files) {
      const mime = file.type as PostImageMimeType;
      const path = postImageObjectPath(userId, globalThis.crypto.randomUUID(), mime);

      if (!path) {
        throw new Error("POST_IMAGE_TYPE_UNSUPPORTED");
      }

      const { error } = await supabase.storage
        .from(POST_IMAGE_BUCKET)
        .upload(path, file, { contentType: mime, upsert: false });

      if (error) {
        throw error;
      }

      paths.push(path);
    }
  } catch (error) {
    await removePostImages(supabase, paths);
    throw error;
  }

  return paths;
}

/**
 * The friendly checks on the pictures a post was offered.
 *
 * The count and the size are the interface's job; the bucket and the database
 * refuse anything else afterwards, so a request that skips this is still safe.
 */
function validatePostImages(
  files: readonly File[],
): { ok: true } | { ok: false; message: string } {
  if (files.length > POST_IMAGE_MAX_COUNT) {
    return {
      ok: false,
      message: `A post can carry up to ${POST_IMAGE_MAX_COUNT} pictures.`,
    };
  }

  for (const file of files) {
    const parsed = postImageFileSchema.safeParse({ size: file.size, type: file.type });
    if (!parsed.success) {
      return {
        ok: false,
        message:
          parsed.error.issues[0]?.message ?? "That picture cannot be attached to a post.",
      };
    }
  }

  return { ok: true };
}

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
  // A post shared with a community is visible to that community; the selector's
  // other audiences are single-purpose and never combined with a tribe. The
  // database enforces the same pair in `posts_audience_tribe_valid`.
  const audience = input.tribeId ? "everyone" : input.audience;

  const files = postImageFiles(formData);
  const images = validatePostImages(files);
  if (!images.ok) return fieldErrorState({ image: images.message });

  const supabase = await createSupabaseServerClient();

  // The pictures are uploaded before the post is written, so a failed upload
  // never leaves a post behind with a picture on it that cannot be shown.
  let paths: string[] = [];
  if (files.length > 0) {
    if (!(await picturesAreAvailable(supabase))) {
      return errorState(toUserMessage({ message: "POST_IMAGE_MIGRATION_MISSING" }));
    }

    try {
      paths = await uploadPostImages(supabase, userId, files);
    } catch (error) {
      console.error("[feed] post image upload failed:", error);
      return errorState(
        toUserMessage(
          thrownError(error),
          "We could not attach your picture. Please try again.",
        ),
      );
    }
  }

  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: userId,
      content: input.content,
      tribe_id: input.tribeId,
      focus_duration_minutes: input.focusMinutes,
      audience,
      comments_disabled: input.commentsDisabled,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    console.error("[feed] post insert failed:", error?.code, error?.message);
    await removePostImages(supabase, paths);
    return errorState(toUserMessage(error, "We could not publish your post. Please try again."));
  }

  if (paths.length > 0) {
    const { error: imageError } = await supabase.from("post_images").insert(
      paths.map((path, index) => ({
        post_id: data.id,
        author_id: userId,
        object_path: path,
        position: index,
      })),
    );

    if (imageError) {
      // The post is live but its pictures are not: take the post down again
      // rather than leave a row pointing at an object nobody can name.
      console.error("[feed] post image row failed:", imageError.message);
      await supabase.from("posts").delete().eq("id", data.id);
      await removePostImages(supabase, paths);
      return errorState(
        toUserMessage(imageError, "We could not attach your picture. Please try again."),
      );
    }
  }

  // Re-rendering the feed here is what keeps it current for everyone else. A
  // community post does not appear in Global — the database holds it inside its
  // community until a manager publishes it — so the community's own pages are
  // revalidated as well.
  revalidatePath("/feed");
  if (input.tribeId) revalidatePath("/tribes", "layout");

  return successState(
    input.tribeId
      ? "Your post is live in this community. Its managers can share it to the global feed."
      : "Your post is live. You will find it in Global and on your profile.",
  );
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
  const audience = input.tribeId ? "everyone" : input.audience;

  const files = postImageFiles(formData);
  const images = validatePostImages(files);
  if (!images.ok) return fieldErrorState({ image: images.message });

  // The pictures that are staying on the post. The editor sends the ids of the
  // ones it did not remove; everything else is taken off.
  const keptIds = postKeptImageIds(formData);

  const supabase = await createSupabaseServerClient();

  // The pictures on a post live in a table that a project without the migration
  // does not have. One cheap read decides whether the pictures of this post can
  // be changed at all.
  const picturesAvailable = await picturesAreAvailable(supabase);

  if (files.length > 0 && !picturesAvailable) {
    return errorState(toUserMessage({ message: "POST_IMAGE_MIGRATION_MISSING" }));
  }

  // The new pictures are uploaded before anything is changed, so a failed
  // upload leaves the post exactly as it was.
  let paths: string[] = [];
  if (files.length > 0) {
    try {
      paths = await uploadPostImages(supabase, userId, files);
    } catch (error) {
      console.error("[feed] post image upload failed:", error);
      return errorState(
        toUserMessage(
          thrownError(error),
          "We could not attach your picture. Please try again.",
        ),
      );
    }
  }

  // One call decides the whole set: what stays, what goes and what is added.
  // The function re-derives the caller from `auth.uid()` and refuses a post
  // that is not the member's own.
  if (picturesAvailable) {
    const { data: removed, error: replaceError } = await supabase.rpc("replace_post_images", {
      p_post: postId.data,
      p_keep: keptIds,
      p_new_paths: paths,
    });

    if (replaceError) {
      console.error("[feed] replacing post images failed:", replaceError.message);
      await removePostImages(supabase, paths);
      return errorState(
        toUserMessage(replaceError, "We could not change your pictures. Please try again."),
      );
    }

    // The rows are gone; now the objects they named.
    await removePostImages(supabase, (removed as string[] | null) ?? []);
  }

  const { data, error } = await supabase
    .from("posts")
    .update({
      content: input.content,
      tribe_id: input.tribeId,
      audience,
      comments_disabled: input.commentsDisabled,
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
  if (input.tribeId) revalidatePath("/tribes", "layout");

  return successState("Your post is updated.");
}

/** Author-only. Deleting a post cascades to its likes, comments and bookmarks. */
export async function deletePostAction(formData: FormData): Promise<void> {
  const postId = postIdSchema.safeParse(formData.get("postId"));
  if (!postId.success) redirect("/feed?error=post-not-found");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const supabase = await createSupabaseServerClient();

  // The rows of the pictures go with the post, so their keys are read first.
  const { data: images } = await supabase
    .from("post_images")
    .select("object_path")
    .eq("post_id", postId.data);

  const { data, error } = await supabase
    .from("posts")
    .delete()
    .eq("id", postId.data)
    .eq("author_id", userId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    const code = error ? "NOT_AUTHORIZED" : "post-not-found";
    revalidatePath("/feed");
    redirect(`/feed?error=${code}`);
  }

  // The objects go with the rows, so the bucket does not keep what the post no
  // longer names.
  await removePostImages(supabase, (images ?? []).map((row) => row.object_path));

  revalidatePath("/feed");
  // `removed` is a validated post id, not wording: the feed's client list drops
  // that card from the pages it has already appended before the fresh server
  // render arrives.
  redirect(`/feed?notice=post-deleted&removed=${postId.data}`);
}

// ---------------------------------------------------------------------------
// Publishing a community post to the global feed
// ---------------------------------------------------------------------------

/**
 * Adds a machine code to a safe internal destination without losing the query
 * string the page was already on (a community's paging, for example).
 */
function feedbackPath(path: string, params: { notice?: string; error?: string }): string {
  const separator = path.includes("?") ? "&" : "?";
  const search = new URLSearchParams();
  if (params.notice) search.set("notice", params.notice);
  if (params.error) search.set("error", params.error);
  return `${path}${separator}${search.toString()}`;
}

function returnDestination(formData: FormData): string {
  const raw = formData.get("returnTo");
  return safeRedirectPath(typeof raw === "string" ? raw : null, "/feed");
}

/**
 * Approves one community post for the global feed.
 *
 * The action only *asks*: `publish_post_to_global()` re-derives the caller from
 * `auth.uid()`, checks that they own or administer a still-public community and
 * writes the approval. A member or a moderator who submits this form directly is
 * refused by the database, and no message from the interface changes that.
 */
export async function publishPostToGlobalAction(formData: FormData): Promise<void> {
  const destination = returnDestination(formData);
  const postId = postIdSchema.safeParse(formData.get("postId"));
  if (!postId.success) {
    redirect(feedbackPath(destination, { error: "POST_NOT_FOUND" }));
  }

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("publish_post_to_global", {
    p_post_id: postId.data,
  });

  if (error) {
    console.error("[feed] publishing a post to the global feed failed:", error.message);
    redirect(
      feedbackPath(destination, {
        error: matchNamedErrorName(error.message) ?? "NOT_AUTHORIZED",
      }),
    );
  }

  revalidatePath("/feed");
  revalidatePath("/tribes", "layout");

  redirect(feedbackPath(destination, { notice: "post-published-to-global" }));
}

/**
 * Revokes a community post's global-feed approval. The post, its comments and
 * its likes stay exactly where they were; only distribution changes.
 */
export async function removePostFromGlobalAction(formData: FormData): Promise<void> {
  const destination = returnDestination(formData);
  const postId = postIdSchema.safeParse(formData.get("postId"));
  if (!postId.success) {
    redirect(feedbackPath(destination, { error: "POST_NOT_FOUND" }));
  }

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_post_from_global", {
    p_post_id: postId.data,
  });

  if (error) {
    console.error("[feed] removing a post from the global feed failed:", error.message);
    redirect(
      feedbackPath(destination, {
        error: matchNamedErrorName(error.message) ?? "NOT_AUTHORIZED",
      }),
    );
  }

  revalidatePath("/feed");
  revalidatePath("/tribes", "layout");

  redirect(feedbackPath(destination, { notice: "post-removed-from-global" }));
}

// ---------------------------------------------------------------------------
// Loading a later page of the feed
// ---------------------------------------------------------------------------

/**
 * The next batch of feed posts after a cursor.
 *
 * This is the only read in the product that is triggered directly by a client
 * component, so it repeats the guards of a write: Supabase must be configured,
 * the caller is re-derived from the verified session, and the request is parsed
 * against the same `FeedTab` union the page uses. The query itself stays in
 * `queries.ts` and runs through the cookie-bound RLS client, so a batch can
 * never show a post the viewer could not have seen on the first page.
 *
 * Failures come back as data rather than as a thrown error: the list keeps every
 * post it already has and offers a retry, instead of React replacing the route
 * with an error screen.
 */
export async function loadMoreFeedPostsAction(input: {
  tab: FeedTab;
  cursor: FeedCursor;
}): Promise<FeedPageResult> {
  const failure = (message: string): FeedPageResult => ({
    status: "error",
    items: [],
    nextCursor: null,
    hasMore: false,
    remaining: null,
    message,
  });

  if (!isSupabaseConfigured()) {
    return failure(PRODUCT_ERRORS["feed-load-more"].message);
  }

  const userId = await requireViewerId();
  if (!userId) return failure(SESSION_EXPIRED);

  const parsed = feedPageRequestSchema.safeParse(input);
  if (!parsed.success) {
    return failure(PRODUCT_ERRORS["feed-load-more"].message);
  }

  const result = await searchFeedPageAfter(parsed.data.tab, parsed.data.cursor);
  if (result.failed) {
    return failure(PRODUCT_ERRORS["feed-load-more"].message);
  }

  return {
    status: "success",
    items: result.items,
    nextCursor: result.nextCursor,
    hasMore: result.hasMore,
    remaining: result.remaining,
  };
}

// ---------------------------------------------------------------------------
// Engagement: likes and private bookmarks
// ---------------------------------------------------------------------------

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

  if (!(await requireViewerId())) return { status: "error", message: SESSION_EXPIRED };

  const postId = postIdSchema.safeParse(input.postId);
  if (!postId.success) return { status: "error", message: "That post reference is not valid." };

  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.rpc("set_post_like", {
    p_post_id: postId.data,
    p_liked: input.liked,
  });

  if (error) {
    console.error("[feed] like mutation failed:", error.code, error.message);
    return {
      status: "error",
      message: toUserMessage(error, "We could not update your like. Please try again."),
    };
  }

  const authoritative = data?.[0];
  return {
    status: "success",
    active: authoritative?.active ?? input.liked,
    count: authoritative?.like_count,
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
      console.error("[feed] bookmark insert failed:", error.code, error.message);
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
      console.error("[feed] bookmark delete failed:", error.code, error.message);
      return {
        status: "error",
        message: toUserMessage(error, "We could not remove that bookmark. Please try again."),
      };
    }
  }

  return { status: "success", active: input.bookmarked };
}

/**
 * Archive or restore one post for the viewer (0074).
 *
 * Same shape as the bookmark mutation: a single-row insert or delete on a
 * table whose RLS only ever lets the caller touch their own mark, so there is
 * no composite write and no definer function needed. The feed views do the
 * hiding; this action only records the mark.
 */
export async function setPostArchiveAction(input: {
  postId: string;
  archived: boolean;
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

  if (input.archived) {
    const { error } = await supabase
      .from("post_archives")
      .insert({ post_id: postId.data, user_id: userId });

    if (error && error.code !== "23505") {
      console.error("[feed] archive insert failed:", error.code, error.message);
      return {
        status: "error",
        message: toUserMessage(error, "We could not archive that post. Please try again."),
      };
    }
  } else {
    const { error } = await supabase
      .from("post_archives")
      .delete()
      .eq("post_id", postId.data)
      .eq("user_id", userId);

    if (error) {
      console.error("[feed] archive delete failed:", error.code, error.message);
      return {
        status: "error",
        message: toUserMessage(error, "We could not restore that post. Please try again."),
      };
    }
  }

  revalidatePath("/feed");
  revalidatePath("/tribes", "layout");

  return { status: "success", active: input.archived };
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

  // The policy below refuses the row too. This read exists so the member sees a
  // sentence rather than a generic permission error when the author has turned
  // comments off; it is not what makes the rule true.
  const { data: post } = await supabase
    .from("v_post_feed")
    .select("comments_disabled")
    .eq("id", postId.data)
    .maybeSingle();

  if (post?.comments_disabled) {
    return errorState(toUserMessage({ message: "COMMENTS_DISABLED" }));
  }

  const { error } = await supabase.from("post_comments").insert({
    post_id: postId.data,
    author_id: userId,
    content: parsed.data.content,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not post your comment. Please try again."));
  }

  revalidatePath("/feed");
  revalidatePath("/tribes", "layout");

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

  // Any other page showing the count should not keep serving the one we just
  // removed.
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
