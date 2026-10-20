"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import {
  inviteUsernameSchema,
  memberIdSchema,
  tribeFormValues,
  tribeIdSchema,
  tribeMemberFormValues,
  tribeMemberRoleSchema,
  tribeSchema,
} from "@/features/tribes/schemas";
import { isInviteOnly } from "@/features/tribes/rules";
import { resolveSkillSlugs } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";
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

  const catalogue = await getSkillCatalogue();
  const tags = resolveSkillSlugs(catalogue, parsed.data.tags);
  if (!tags) {
    return fieldErrorState({
      tags: "One of the selected tags is not in the skill catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tribes").insert({
    name: parsed.data.name,
    slug: parsed.data.slug,
    description: parsed.data.description,
    category: parsed.data.category,
    tags: tags.slugs,
    visibility: parsed.data.visibility,
    owner_id: userId,
  });

  if (error) {
    if (error.code === "23505") {
      return fieldErrorState({
        slug: "That address is already taken. Try a different one.",
      });
    }
    return errorState(toUserMessage(error, "We could not create the tribe. Please try again."));
  }

  revalidateTribe(parsed.data.slug);
  redirect(`/tribes/${parsed.data.slug}?notice=tribe-created`);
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

  const parsed = tribeSchema.safeParse(tribeFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const catalogue = await getSkillCatalogue();
  const tags = resolveSkillSlugs(catalogue, parsed.data.tags);
  if (!tags) {
    return fieldErrorState({
      tags: "One of the selected tags is not in the skill catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribes")
    .update({
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.description,
      category: parsed.data.category,
      tags: tags.slugs,
      visibility: parsed.data.visibility,
    })
    .eq("id", tribeId.data)
    .eq("owner_id", userId)
    .select("slug")
    .maybeSingle();

  if (error) {
    if (error.code === "23505") {
      return fieldErrorState({ slug: "That address is already taken. Try a different one." });
    }
    return errorState(toUserMessage(error, "We could not update the tribe. Please try again."));
  }

  if (!data) return errorState("Only the community owner can change its details.");

  revalidateTribe(data.slug);
  redirect(`/tribes/${data.slug}?notice=tribe-updated`);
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
      "This tribe is invite only. A moderator has to invite you before you can join.",
    );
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
