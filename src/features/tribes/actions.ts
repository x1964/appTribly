"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import {
  affiliationSchema,
  communityAssetSchema,
  galleryCaptionSchema,
  galleryImageSchema,
  inviteUsernameSchema,
  joinPasswordSchema,
  memberIdSchema,
  tribeDetailsSchema,
  tribeFormValues,
  tribeIdSchema,
  tribeMemberFormValues,
  tribeMemberRoleSchema,
  tribePrivacyFormValues,
  tribePrivacySchema,
  tribeSchema,
} from "@/features/tribes/schemas";
import { isInviteOnly, isTribeVisibility } from "@/features/tribes/rules";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
import {
  COMMUNITY_ASSET_BUCKET,
  COMMUNITY_GALLERY_BUCKET,
  COMMUNITY_GALLERY_FILE_EXTENSIONS,
  COMMUNITY_ASSET_FILE_EXTENSIONS,
  type CommunityAssetMimeType,
  type CommunityGalleryMimeType,
} from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Tribe Server Actions.
 *
 * Two kinds of action live here:
 *
 *  - form actions returning `ActionState`, for the interactive flows (create,
 *    edit, join, leave) where the member should see the error in place;
 *  - moderation actions that finish with a redirect carrying a notice code, for
 *    the one-click owner/moderator controls on the tribe page.
 *
 * In both cases the actor's identity comes from the verified session and every
 * mutation is re-checked by RLS or by a SECURITY DEFINER function in the
 * database — a submitted `tribeId`/`userId` is a *target*, never a permission.
 */

function invalid(error: ZodError): ActionState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: collectFieldErrors(error.issues),
  };
}

async function requireViewerId(): Promise<string | null> {
  const viewer = await getViewer();
  return viewer.status === "ready" ? viewer.userId : null;
}

function notConfigured(): ActionState {
  return errorState(
    "Tribly is not connected to Supabase yet. Add your project credentials to .env.local (see docs/SETUP.md).",
  );
}

/** Resolves a tribe slug for a post-action redirect. */
async function tribeSlugFor(tribeId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("tribes").select("slug").eq("id", tribeId).maybeSingle();
  return data?.slug ?? null;
}

function feedbackSuffix(params: { notice?: string; error?: string }): string {
  const search = new URLSearchParams();
  if (params.notice) search.set("notice", params.notice);
  if (params.error) search.set("error", params.error);
  const query = search.toString();
  return query ? `?${query}` : "";
}

/** Revalidates every surface a tribe change is visible on. */
function revalidateTribe(slug?: string) {
  revalidatePath("/tribes");
  revalidatePath("/dashboard");
  // "layout" also revalidates the workspace tabs below the slug (chat, members,
  // projects, tasks), which a membership change affects as much as the overview.
  if (slug) revalidatePath(`/tribes/${slug}`, "layout");
}

// ---------------------------------------------------------------------------
// Create / edit
// ---------------------------------------------------------------------------

export async function createTribeAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = tribeSchema.safeParse(tribeFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: slug, error } = await supabase.rpc("create_community", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_description: parsed.data.description,
    p_short_description: parsed.data.shortDescription ?? "",
    p_category: parsed.data.category,
    p_visibility: parsed.data.visibility,
    p_country: parsed.data.country ?? "",
    p_city: parsed.data.city ?? "",
    p_website_url: parsed.data.websiteUrl ?? "",
    p_social_links: parsed.data.socialLinks,
    p_password: parsed.data.visibility === "password" ? parsed.data.password : "",
  });

  if (error) {
    if (error.code === "23505") {
      return fieldErrorState({
        slug: "That address is already taken. Try a different one.",
      });
    }
    return errorState(toUserMessage(error, "We could not create the community. Please try again."));
  }

  const createdSlug = slug || parsed.data.slug;
  revalidateTribe(createdSlug);
  redirect(`/tribes/${createdSlug}?notice=tribe-created`);
}

export async function updateTribeAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That tribe reference is not valid.");

  const parsed = tribeDetailsSchema.safeParse(tribeFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: slug, error } = await supabase.rpc("update_community_details", {
    p_tribe_id: tribeId.data,
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_description: parsed.data.description,
    p_short_description: parsed.data.shortDescription ?? "",
    p_category: parsed.data.category,
    p_country: parsed.data.country ?? "",
    p_city: parsed.data.city ?? "",
    p_website_url: parsed.data.websiteUrl ?? "",
    p_social_links: parsed.data.socialLinks,
  });

  if (error) {
    if (error.code === "23505") {
      return fieldErrorState({ slug: "That address is already taken. Try a different one." });
    }
    return errorState(toUserMessage(error, "We could not update the community. Please try again."));
  }

  if (!slug) return errorState("We could not update the community. Please try again.");

  revalidateTribe(slug);
  redirect(`/tribes/${slug}?notice=tribe-updated`);
}

/** Owner/admin: visibility and, when needed, the join password. */
export async function updateTribePrivacyAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That community reference is not valid.");

  const parsed = tribePrivacySchema.safeParse(tribePrivacyFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_community_privacy", {
    p_tribe_id: tribeId.data,
    p_visibility: parsed.data.visibility,
    p_password: parsed.data.visibility === "password" ? parsed.data.password : "",
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not update the privacy setting."));
  }

  const slug = await tribeSlugFor(tribeId.data);
  revalidateTribe(slug ?? undefined);
  return successState("Privacy updated. Existing members keep their access.");
}

/**
 * Owner/admin: store the object key of a picture the browser has already
 * uploaded. The key must begin with the community id, which the database checks
 * again, so this cannot point at another community's object.
 */
export async function setCommunityAssetAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That community reference is not valid.");

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return fieldErrorState({ image: "Choose a picture first." });
  }

  const kind = communityAssetSchema.shape.kind.safeParse(formData.get("kind"));
  if (!kind.success) return errorState("That picture kind is not valid.");

  const image = communityAssetSchema.safeParse({ kind: kind.data, size: file.size, type: file.type });
  if (!image.success) return invalid(image.error);

  const extension =
    COMMUNITY_ASSET_FILE_EXTENSIONS[file.type as CommunityAssetMimeType] ?? "jpg";
  const token = crypto.randomUUID().replaceAll("-", "").slice(0, 24);
  const path = `${tribeId.data}/${token}.${extension}`;

  const supabase = await createSupabaseServerClient();
  const { error: uploadError } = await supabase.storage
    .from(COMMUNITY_ASSET_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadError) {
    return errorState(toUserMessage(uploadError, "We could not upload that picture. Please try again."));
  }

  const { error } = await supabase.rpc("set_community_asset", {
    p_tribe_id: tribeId.data,
    p_kind: image.data.kind,
    p_path: path,
  });

  if (error) {
    await supabase.storage.from(COMMUNITY_ASSET_BUCKET).remove([path]);
    return errorState(toUserMessage(error, "We could not save that picture."));
  }

  const slug = await tribeSlugFor(tribeId.data);
  revalidateTribe(slug ?? undefined);
  return successState("Community picture updated.");
}

/** Any active member: add a picture to the private community gallery. */
export async function addCommunityGalleryImageAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That community reference is not valid.");

  const file = formData.get("image");
  if (!(file instanceof File) || file.size === 0) {
    return fieldErrorState({ image: "Choose a picture first." });
  }

  const image = galleryImageSchema.safeParse({ size: file.size, type: file.type });
  if (!image.success) return invalid(image.error);

  const caption = galleryCaptionSchema.safeParse(formData.get("caption") ?? "");
  if (!caption.success) return invalid(caption.error);

  const extension =
    COMMUNITY_GALLERY_FILE_EXTENSIONS[file.type as CommunityGalleryMimeType] ?? "jpg";
  const token = crypto.randomUUID().replaceAll("-", "").slice(0, 24);
  const path = `${tribeId.data}/${userId}/${token}.${extension}`;

  const supabase = await createSupabaseServerClient();
  const { error: uploadError } = await supabase.storage
    .from(COMMUNITY_GALLERY_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadError) {
    return errorState(toUserMessage(uploadError, "We could not upload that picture. Please try again."));
  }

  const { error } = await supabase.from("community_gallery_items").insert({
    tribe_id: tribeId.data,
    author_id: userId,
    object_path: path,
    caption: caption.data.trim().length > 0 ? caption.data.trim() : null,
  });

  if (error) {
    await supabase.storage.from(COMMUNITY_GALLERY_BUCKET).remove([path]);
    return errorState(toUserMessage(error, "We could not add that picture. Please try again."));
  }

  const slug = await tribeSlugFor(tribeId.data);
  revalidateTribe(slug ?? undefined);
  return successState("Picture added to the gallery.");
}

/**
 * Owner only: delete the community and everything that hangs off it.
 *
 * The database function is the authorization boundary: it re-derives the caller
 * from `auth.uid()`, refuses anybody but the owner, and removes the rows that
 * cascade. This action exists for the two things SQL cannot do for us:
 *
 *  - it reads the community first, so the redirect on failure can still point at
 *    a settings page that exists, and
 *  - it removes the Storage objects through the Storage API while the community
 *    still exists. The storage policies are written against a live community, and
 *    a public cover URL would otherwise keep resolving after deletion.
 *
 * Only the objects this app records are removed: the current cover and avatar and
 * the gallery rows. Storage failures are logged and do not block the deletion —
 * losing the community is worse than leaving an object behind, and the database
 * itself is already gone at that point.
 */
export async function deleteCommunityAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/tribes?error=not-configured");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) redirect("/tribes?error=NOT_AUTHORIZED");

  const supabase = await createSupabaseServerClient();
  const { data: tribe } = await supabase
    .from("tribes")
    .select("slug, owner_id, cover_path, avatar_path")
    .eq("id", tribeId.data)
    .maybeSingle();

  if (!tribe) redirect("/tribes?error=community-not-found");

  const settingsPath = `/tribes/${tribe.slug}/settings`;

  if (tribe.owner_id !== userId) redirect(`${settingsPath}?error=NOT_AUTHORIZED`);

  const assetPaths = [tribe.cover_path, tribe.avatar_path].filter(
    (path): path is string => typeof path === "string" && path.length > 0,
  );

  if (assetPaths.length > 0) {
    const { error: assetError } = await supabase.storage
      .from(COMMUNITY_ASSET_BUCKET)
      .remove(assetPaths);

    if (assetError) {
      console.error("[communities] deleting cover/avatar objects failed:", assetError.message);
    }
  }

  const { data: gallery } = await supabase
    .from("community_gallery_items")
    .select("object_path")
    .eq("tribe_id", tribeId.data);

  const galleryPaths = (gallery ?? []).map((item) => item.object_path);

  if (galleryPaths.length > 0) {
    const { error: galleryError } = await supabase.storage
      .from(COMMUNITY_GALLERY_BUCKET)
      .remove(galleryPaths);

    if (galleryError) {
      console.error("[communities] deleting gallery objects failed:", galleryError.message);
    }
  }

  const { error } = await supabase.rpc("delete_community", { p_tribe_id: tribeId.data });

  if (error) {
    console.error("[communities] delete failed:", error.message);
    const named = matchNamedErrorName(error.message);
    redirect(`${settingsPath}?error=${named ?? "community-delete-failed"}`);
  }

  revalidateTribe(tribe.slug);
  revalidatePath("/feed");
  revalidatePath("/friends");
  redirect("/tribes?notice=community-deleted");
}

/** Author or moderator: remove a gallery picture and its object. */
export async function removeCommunityGalleryImageAction(formData: FormData): Promise<void> {
  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  const itemId = tribeIdSchema.safeParse(formData.get("itemId"));
  if (!tribeId.success || !itemId.success) redirect("/tribes?error=NOT_AUTHORIZED");

  const slug = await tribeSlugFor(tribeId.data);
  const path = slug ? `/tribes/${slug}` : "/tribes";
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("community_gallery_items")
    .delete()
    .eq("id", itemId.data)
    .eq("tribe_id", tribeId.data)
    .select("object_path")
    .maybeSingle();

  if (error || !data) {
    revalidateTribe(slug ?? undefined);
    redirect(`${path}?error=${error ? "community-gallery-upload-failed" : "NOT_AUTHORIZED"}`);
  }

  await supabase.storage.from(COMMUNITY_GALLERY_BUCKET).remove([data.object_path]);
  revalidateTribe(slug ?? undefined);
  redirect(`${path}/gallery?notice=community-gallery-removed`);
}

/** Manager: link another visible community on the Tribes tab. */
export async function addCommunityAffiliationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const parsed = affiliationSchema.safeParse({
    tribeId: formData.get("tribeId"),
    affiliateSlug: formData.get("affiliateSlug"),
  });
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data: affiliate, error: lookupError } = await supabase
    .from("tribes")
    .select("id, name")
    .eq("slug", parsed.data.affiliateSlug)
    .maybeSingle();

  if (lookupError) {
    return errorState(toUserMessage(lookupError, "We could not look up that community."));
  }
  if (!affiliate) return errorState("No community with that address is visible to you.");

  const { error } = await supabase.from("community_affiliations").insert({
    tribe_id: parsed.data.tribeId,
    affiliated_tribe_id: affiliate.id,
    created_by: userId,
  });

  if (error) {
    if (error.code === "23505") return errorState("Those communities are already linked.");
    if (error.code === "23514") return errorState("A community cannot link to itself.");
    return errorState(toUserMessage(error, "We could not link that community."));
  }

  const slug = await tribeSlugFor(parsed.data.tribeId);
  revalidateTribe(slug ?? undefined);
  return successState(`${affiliate.name} is now linked on the Tribes tab.`);
}

/** Manager: remove a community link. */
export async function removeCommunityAffiliationAction(formData: FormData): Promise<void> {
  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  const affiliateId = tribeIdSchema.safeParse(formData.get("affiliateId"));
  if (!tribeId.success || !affiliateId.success) redirect("/tribes?error=NOT_AUTHORIZED");

  const slug = await tribeSlugFor(tribeId.data);
  const path = slug ? `/tribes/${slug}/tribes` : "/tribes";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("community_affiliations")
    .delete()
    .eq("tribe_id", tribeId.data)
    .eq("affiliated_tribe_id", affiliateId.data);

  revalidateTribe(slug ?? undefined);
  redirect(
    error
      ? `${path}?error=${matchNamedErrorName(error.message) ?? "community-affiliation-failed"}`
      : `${path}?notice=community-affiliation-removed`,
  );
}

// ---------------------------------------------------------------------------
// Joining and leaving
// ---------------------------------------------------------------------------

export async function joinTribeAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That tribe reference is not valid.");

  const supabase = await createSupabaseServerClient();

  // The status is derived from the stored visibility, never from the form: the
  // insert policy only accepts an immediate "active" row for a public tribe.
  const { data: tribe, error: tribeError } = await supabase
    .from("tribes")
    .select("visibility, slug")
    .eq("id", tribeId.data)
    .maybeSingle();

  if (tribeError) return errorState(toUserMessage(tribeError, "We could not load that tribe."));
  if (!tribe) return errorState("That tribe no longer exists.");

  // An invite-only tribe has no self-service row at all. Saying so here gives a
  // readable answer instead of the permission error the policy would raise.
  if (isInviteOnly(tribe.visibility)) {
    return errorState(
      "This community is invite only. A moderator has to invite you before you can join.",
    );
  }

  if (!isTribeVisibility(tribe.visibility)) {
    return errorState("That community has an invalid privacy setting. Ask the owner to fix it.");
  }

  if (tribe.visibility === "password") {
    const password = joinPasswordSchema.safeParse(formData.get("password"));
    if (!password.success) return invalid(password.error);

    const { error: passwordError } = await supabase.rpc("join_community_with_password", {
      p_tribe_id: tribeId.data,
      p_password: password.data,
    });

    if (passwordError) {
      return errorState(
        toUserMessage(passwordError, "We could not join that community. Please try again."),
      );
    }

    revalidateTribe(tribe.slug);
    return successState("You joined the community.");
  }

  const { error } = await supabase.from("tribe_memberships").insert({
    tribe_id: tribeId.data,
    user_id: userId,
    role: "member",
    status: tribe.visibility === "public" ? "active" : "pending",
  });

  if (error) {
    if (error.code === "23505") {
      return errorState("You are already part of this tribe.");
    }
    return errorState(toUserMessage(error, "We could not complete that. Please try again."));
  }

  revalidateTribe(tribe.slug);
  return successState(
    tribe.visibility === "public"
      ? "You joined the tribe."
      : "Request sent. The moderators will review it.",
  );
}

export async function leaveTribeAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That tribe reference is not valid.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_memberships")
    .delete()
    .eq("tribe_id", tribeId.data)
    .eq("user_id", userId)
    .select("status")
    .maybeSingle();

  if (error) return errorState(toUserMessage(error, "We could not complete that."));
  if (!data) {
    return errorState(
      "Nothing was removed. Owners cannot leave their own tribe — transfer ownership first.",
    );
  }

  revalidateTribe();
  return successState(
    data.status === "pending" ? "Your join request was withdrawn." : "You left the tribe.",
  );
}

// ---------------------------------------------------------------------------
// Moderation (owner and moderators)
// ---------------------------------------------------------------------------

async function runMembershipFunction(
  formData: FormData,
  call: (
    tribeId: string,
    userId: string,
  ) => Promise<{ error: { message: string; code?: string } | null }>,
  successNotice: string,
): Promise<never> {
  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const values = tribeMemberFormValues(formData);
  const tribeId = tribeIdSchema.safeParse(values.tribeId);
  const memberId = memberIdSchema.safeParse(values.userId);

  if (!tribeId.success || !memberId.success) redirect("/tribes?error=NOT_AUTHORIZED");

  const slug = await tribeSlugFor(tribeId.data);
  const path = slug ? `/tribes/${slug}` : "/tribes";

  const { error } = await call(tribeId.data, memberId.data);

  if (error) {
    revalidateTribe(slug ?? undefined);
    const code = matchNamedErrorName(error.message) ?? "action-failed";
    redirect(`${path}${feedbackSuffix({ error: code })}`);
  }

  revalidateTribe(slug ?? undefined);
  redirect(`${path}${feedbackSuffix({ notice: successNotice })}`);
}

export async function approveTribeMembershipAction(formData: FormData): Promise<void> {
  await runMembershipFunction(
    formData,
    async (tribeId, userId) =>
      await (await createSupabaseServerClient()).rpc("approve_tribe_membership", {
        p_tribe_id: tribeId,
        p_user_id: userId,
      }),
    "member-approved",
  );
}

export async function rejectTribeMembershipAction(formData: FormData): Promise<void> {
  await runMembershipFunction(
    formData,
    async (tribeId, userId) =>
      await (await createSupabaseServerClient()).rpc("reject_tribe_membership", {
        p_tribe_id: tribeId,
        p_user_id: userId,
      }),
    "member-declined",
  );
}

export async function removeTribeMemberAction(formData: FormData): Promise<void> {
  await runMembershipFunction(
    formData,
    async (tribeId, userId) =>
      await (await createSupabaseServerClient()).rpc("remove_tribe_member", {
        p_tribe_id: tribeId,
        p_user_id: userId,
      }),
    "member-removed",
  );
}

export async function setTribeMemberRoleAction(formData: FormData): Promise<void> {
  const values = tribeMemberFormValues(formData);
  const role = tribeMemberRoleSchema.safeParse(values.role);

  if (!role.success) {
    const tribeId = tribeIdSchema.safeParse(values.tribeId);
    const slug = tribeId.success ? await tribeSlugFor(tribeId.data) : null;
    const path = slug ? `/tribes/${slug}` : "/tribes";
    redirect(`${path}${feedbackSuffix({ error: "INVALID_ROLE" })}`);
  }

  await runMembershipFunction(
    formData,
    async (tribeId, userId) =>
      await (await createSupabaseServerClient()).rpc("set_tribe_member_role", {
        p_tribe_id: tribeId,
        p_user_id: userId,
        p_role: role.data,
      }),
    "member-role-updated",
  );
}

export async function transferTribeOwnershipAction(formData: FormData): Promise<void> {
  await runMembershipFunction(
    formData,
    async (tribeId, userId) =>
      await (await createSupabaseServerClient()).rpc("transfer_tribe_ownership", {
        p_tribe_id: tribeId,
        p_new_owner_id: userId,
      }),
    "ownership-transferred",
  );
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

/**
 * Invites an existing member by username (owner or moderator).
 *
 * The username is the *target*, never a permission: the function behind this
 * re-checks the caller's role and can only ever create a row with the `member`
 * role.
 */
export async function inviteTribeMemberAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That tribe reference is not valid.");

  const username = inviteUsernameSchema.safeParse(formData.get("username"));
  if (!username.success) return invalid(username.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("invite_tribe_member", {
    p_tribe_id: tribeId.data,
    p_username: username.data,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not send that invitation. Please try again."));
  }

  const slug = await tribeSlugFor(tribeId.data);
  revalidateTribe(slug ?? undefined);
  return successState("Invitation sent. They will see it on their dashboard.");
}

/** Cancels an invitation that has not been answered (owner or moderator). */
export async function withdrawTribeInvitationAction(formData: FormData): Promise<void> {
  await runMembershipFunction(
    formData,
    async (tribeId, userId) =>
      await (await createSupabaseServerClient()).rpc("withdraw_tribe_invitation", {
        p_tribe_id: tribeId,
        p_user_id: userId,
      }),
    "tribe-invitation-withdrawn",
  );
}

/**
 * The invitee answers their own invitation. The accepting member comes from the
 * verified session inside the database function, so a tampered form cannot
 * accept an invitation addressed to somebody else.
 */
export async function respondTribeInvitationAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) return notConfigured();

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That tribe reference is not valid.");

  const accept = formData.get("accept") === "true";

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("respond_tribe_invitation", {
    p_tribe_id: tribeId.data,
    p_accept: accept,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not answer that invitation."));
  }

  const slug = await tribeSlugFor(tribeId.data);
  revalidateTribe(slug ?? undefined);
  revalidatePath("/feed");

  return successState(
    accept
      ? "You joined the tribe. Say hello in the chat."
      : "Invitation declined. No one is told why.",
  );
}
