"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getViewer } from "@/features/auth/queries";
import {
  circleAlbumCaptionSchema,
  circleEditFormValues,
  circleFormValues,
  circleIdSchema,
  createCircleSchema,
  updateCircleSchema,
} from "@/features/circles/schemas";
import { circleAlbumPath, circlePath, circleJoinPath } from "@/features/circles/rules";
import { CONNECTIONS_HREF } from "@/features/friends/rules";
import {
  CIRCLE_ALBUM_BUCKET,
  CIRCLE_ALBUM_FILE_EXTENSIONS,
  CIRCLE_ALBUM_MAX_BYTES,
  CIRCLE_ALBUM_MIME_TYPES,
  type CircleAlbumMimeType,
} from "@/lib/constants";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { getRequestOrigin } from "@/lib/request-origin";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Circle Server Actions.
 *
 * The caller is never part of a payload that decides who may act: every write
 * calls a SECURITY DEFINER function that re-derives the caller from `auth.uid()`
 * (`create_circle`, `update_circle`, `remove_circle_member`, `leave_circle`,
 * `join_circle_by_token`, `circle_share_token`). A tampered request can only
 * ever act on a circle the member owns or belongs to — the database says so.
 *
 * Reads and writes of the shared album happen through the member's own RLS
 * client: the bucket is private and the Storage policies ask the same
 * membership question the table policies ask.
 */

export type CircleLinkResult =
  | { status: "ok"; url: string }
  | { status: "error"; message: string };

export type CircleInviteActionState = ActionState & { inviteUrl?: string };

const NOT_CONFIGURED = "Tribly is not connected to Supabase yet. See docs/SETUP.md.";
const SESSION_EXPIRED = "Your session has expired. Sign in again and retry.";

export async function createCircleAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState("Tribly is not connected to Supabase yet.");
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session expired. Sign in again to create a circle.");
  }

  const parsed = createCircleSchema.safeParse(circleFormValues(formData));
  if (!parsed.success) {
    return fieldErrorState(collectFieldErrors(parsed.error.issues));
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("create_circle", {
    p_name: parsed.data.name,
    p_description: parsed.data.description,
    p_color: parsed.data.color,
    p_icon: parsed.data.icon,
    p_member_ids: parsed.data.memberIds,
  });

  if (error) {
    console.error("[circles] create failed:", error.message);
    return errorState(
      toUserMessage(error, "We could not create that circle. Please try again."),
    );
  }

  revalidatePath(CONNECTIONS_HREF);
  redirect(`${CONNECTIONS_HREF}?notice=circle-created`);
}

/** The owner renames the circle and rewrites its line, colour and symbol. */
export async function updateCircleAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState(NOT_CONFIGURED);

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return errorState(SESSION_EXPIRED);

  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  if (!circleId.success) return errorState("That circle reference is not valid.");

  const parsed = updateCircleSchema.safeParse(circleEditFormValues(formData));
  if (!parsed.success) return fieldErrorState(collectFieldErrors(parsed.error.issues));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_circle", {
    p_circle: circleId.data,
    p_name: parsed.data.name,
    p_description: parsed.data.description,
    p_color: parsed.data.color,
    p_icon: parsed.data.icon,
  });

  if (error) {
    console.error("[circles] update failed:", error.message);
    return errorState(toUserMessage(error, "We could not update that circle. Please try again."));
  }

  revalidatePath(circlePath(circleId.data));
  revalidatePath(circleAlbumPath(circleId.data));
  revalidatePath(CONNECTIONS_HREF);
  return successState("Circle updated.");
}

/**
 * The owner's invite link, created the first time it is asked for.
 *
 * Deliberately an action and not a page read: `circle_share_token` inserts the
 * link row on first use, and a GET must not write. The button that needs it
 * calls this, copies the answer, and the token never enters the server render of
 * a page nobody asked to share.
 */
export async function getCircleInviteLinkAction(circleId: string): Promise<CircleLinkResult> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: SESSION_EXPIRED };
  }

  const parsed = circleIdSchema.safeParse(circleId);
  if (!parsed.success) return { status: "error", message: "That circle reference is not valid." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("circle_share_token", { p_circle: parsed.data });

  if (error || !data) {
    return {
      status: "error",
      message: toUserMessage(error, "We could not create that invite link. Please try again."),
    };
  }

  const origin = await getRequestOrigin();
  return { status: "ok", url: `${origin}${circleJoinPath(data)}` };
}

/** Replaces the invite link; the previous link stops working immediately. */
export async function rotateCircleShareLinkAction(
  _previous: CircleInviteActionState,
  formData: FormData,
): Promise<CircleInviteActionState> {
  if (!isSupabaseConfigured()) return { status: "error", message: NOT_CONFIGURED };

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return { status: "error", message: SESSION_EXPIRED };
  }

  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  if (!circleId.success) {
    return { status: "error", message: "That circle reference is not valid." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("rotate_circle_share_token", {
    p_circle: circleId.data,
  });

  if (error || !data) {
    return {
      status: "error",
      message: toUserMessage(error, "We could not replace that link. Please try again."),
    };
  }

  const origin = await getRequestOrigin();
  revalidatePath(circlePath(circleId.data));
  return {
    status: "success",
    message: "New link created. The previous one no longer works.",
    inviteUrl: `${origin}${circleJoinPath(data)}`,
  };
}

/** The owner removes somebody from the circle. */
export async function removeCircleMemberAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState(NOT_CONFIGURED);

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return errorState(SESSION_EXPIRED);

  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  const memberId = circleIdSchema.safeParse(formData.get("memberId"));

  if (!circleId.success || !memberId.success) {
    return errorState("That member reference is not valid.");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_circle_member", {
    p_circle: circleId.data,
    p_member: memberId.data,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not remove that member. Please try again."));
  }

  revalidatePath(circlePath(circleId.data));
  revalidatePath(CONNECTIONS_HREF);
  return successState("Member removed from the circle.");
}

/** A member leaves a circle; the owner is told to delete it instead. */
export async function leaveCircleAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${CONNECTIONS_HREF}?error=not-configured`);

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    redirect(`${CONNECTIONS_HREF}?error=NOT_AUTHENTICATED`);
  }

  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  if (!circleId.success) redirect(`${CONNECTIONS_HREF}?error=circle-not-found`);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("leave_circle", { p_circle: circleId.data });

  if (error) {
    redirect(
      `${circlePath(circleId.data)}?error=${encodeURIComponent(
        matchNamedErrorName(error.message) ?? "circle-leave-failed",
      )}`,
    );
  }

  revalidatePath(CONNECTIONS_HREF);
  revalidatePath(circlePath(circleId.data));
  redirect(`${CONNECTIONS_HREF}?notice=circle-left`);
}

export async function deleteCircleAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) {
    redirect(`${CONNECTIONS_HREF}?error=not-configured`);
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    redirect(`${CONNECTIONS_HREF}?error=NOT_AUTHENTICATED`);
  }

  const parsed = circleIdSchema.safeParse(formData.get("circleId"));
  if (!parsed.success) {
    redirect(`${CONNECTIONS_HREF}?error=circle-not-found`);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_circle", { p_circle: parsed.data });

  if (error) {
    console.error("[circles] delete failed:", error.message);
    const named = matchNamedErrorName(error.message);
    redirect(
      `${circlePath(parsed.data)}?error=${encodeURIComponent(named ?? "circle-delete-failed")}`,
    );
  }

  revalidatePath(CONNECTIONS_HREF);
  redirect(`${CONNECTIONS_HREF}?notice=circle-deleted`);
}

/**
 * Join the circle an invite link points at.
 *
 * The token is the only input. `join_circle_by_token` re-derives the joiner
 * from `auth.uid()`, so the form cannot name somebody else, and it is idempotent:
 * opening a link for a circle already joined just takes the member there.
 */
export async function joinCircleByTokenAction(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "").trim();
  const joinPath = circleJoinPath(token);

  if (!isSupabaseConfigured()) redirect(`${joinPath}?error=not-configured`);

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    redirect(`/login?next=${encodeURIComponent(joinPath)}`);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("join_circle_by_token", { p_token: token });

  if (error || !data) {
    const named = error ? matchNamedErrorName(error.message) : null;
    redirect(`${joinPath}?error=${encodeURIComponent(named ?? "CIRCLE_LINK_INVALID")}`);
  }

  revalidatePath(CONNECTIONS_HREF);
  revalidatePath(circlePath(data));
  redirect(`${circlePath(data)}?notice=circle-joined`);
}

/** Add one picture to the shared album. */
export async function uploadCircleAlbumItemAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return errorState(NOT_CONFIGURED);

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) return errorState(SESSION_EXPIRED);

  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  if (!circleId.success) return errorState("That circle reference is not valid.");

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return fieldErrorState({ image: "Choose a picture to add." });
  }

  const mime = file.type as CircleAlbumMimeType;
  if (!CIRCLE_ALBUM_MIME_TYPES.includes(mime)) {
    return fieldErrorState({ image: "Use a JPEG, PNG or WebP picture." });
  }

  if (file.size > CIRCLE_ALBUM_MAX_BYTES) {
    return fieldErrorState({ image: "That picture is larger than 8 MB. Choose a smaller one." });
  }

  const caption = circleAlbumCaptionSchema.safeParse(formData.get("caption") ?? "");
  if (!caption.success) {
    return fieldErrorState(collectFieldErrors(caption.error.issues));
  }

  const extension = CIRCLE_ALBUM_FILE_EXTENSIONS[mime];
  const objectPath = `${circleId.data}/${viewer.userId}/${globalThis.crypto.randomUUID()}.${extension}`;

  const supabase = await createSupabaseServerClient();
  const { error: uploadError } = await supabase.storage
    .from(CIRCLE_ALBUM_BUCKET)
    .upload(objectPath, file, { contentType: mime, upsert: false });

  if (uploadError) {
    console.error("[circles] album upload failed:", uploadError.message);
    return errorState(
      toUserMessage(uploadError, "We could not add that picture. Please try again."),
    );
  }

  const { error: insertError } = await supabase.from("circle_album_items").insert({
    circle_id: circleId.data,
    author_id: viewer.userId,
    object_path: objectPath,
    caption: caption.data.length > 0 ? caption.data : null,
  });

  if (insertError) {
    console.error("[circles] album row failed:", insertError.message);
    // The object was stored but the row was not: remove it, so the bucket never
    // holds a picture the album cannot name.
    await supabase.storage.from(CIRCLE_ALBUM_BUCKET).remove([objectPath]);
    return errorState(
      toUserMessage(insertError, "We could not add that picture. Please try again."),
    );
  }

  revalidatePath(circleAlbumPath(circleId.data));
  return successState("Picture added to the album.");
}

/** Remove one picture: its uploader, or the circle's owner (decided by RLS). */
export async function deleteCircleAlbumItemAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect(`${CONNECTIONS_HREF}?error=not-configured`);

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    redirect(`${CONNECTIONS_HREF}?error=NOT_AUTHENTICATED`);
  }

  const circleId = circleIdSchema.safeParse(formData.get("circleId"));
  const itemId = circleIdSchema.safeParse(formData.get("itemId"));
  if (!circleId.success || !itemId.success) {
    redirect(`${CONNECTIONS_HREF}?error=circle-not-found`);
  }

  const albumPath = circleAlbumPath(circleId.data);
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("circle_album_items")
    .delete()
    .eq("id", itemId.data)
    .eq("circle_id", circleId.data)
    .select("object_path")
    .maybeSingle();

  if (error || !data) {
    redirect(
      `${albumPath}?error=${encodeURIComponent(
        error ? matchNamedErrorName(error.message) ?? "circle-album-upload-failed" : "circle-album-failed",
      )}`,
    );
  }

  const { error: storageError } = await supabase.storage
    .from(CIRCLE_ALBUM_BUCKET)
    .remove([data.object_path]);

  if (storageError) {
    console.error("[circles] album object removal failed:", storageError.message);
  }

  revalidatePath(albumPath);
  redirect(`${albumPath}?notice=circle-album-deleted`);
}
