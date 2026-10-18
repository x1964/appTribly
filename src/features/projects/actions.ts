"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import { projectFormValues, projectIdSchema, projectSchema } from "@/features/projects/schemas";
import { resolveSkillSlugs } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { getTribeSlug } from "@/features/tribes/queries";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { tribeIdSchema } from "@/features/tribes/schemas";
import type { ActionState } from "@/types/domain";

/**
 * Project Server Actions.
 *
 * Creating one redirects to the list it now appears in, so a refresh cannot
 * submit it twice. Editing returns `ActionState` because the form stays where it
 * is. Deleting redirects with a notice.
 *
 * `tribeId`, `projectId` and `ownerId` are targets. The database re-checks that
 * the caller is an active member, that the owner is too, and — through the column
 * grants — that nobody is rewriting the columns that identify the row.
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

function revalidateProjectSurfaces(slug: string) {
  revalidatePath(`/tribes/${slug}`, "layout");
  revalidatePath("/tribes");
}

export async function createTribeProjectAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState("Tribly is not connected to Supabase yet. See docs/SETUP.md.");
  }

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  if (!tribeId.success) return errorState("That tribe reference is not valid.");

  const parsed = projectSchema.safeParse(projectFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const catalogue = await getSkillCatalogue();
  const tech = resolveSkillSlugs(catalogue, parsed.data.techTags);
  if (!tech) {
    return fieldErrorState({
      techTags: "One of the selected technologies is not in the catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tribe_projects").insert({
    tribe_id: tribeId.data,
    title: parsed.data.title,
    summary: parsed.data.summary,
    status: parsed.data.status,
    repo_url: parsed.data.repoUrl,
    tech_tags: tech.slugs,
    owner_id: parsed.data.ownerId,
    created_by: userId,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not add the project. Please try again."));
  }

  const slug = await getTribeSlug(tribeId.data);
  if (slug) revalidateProjectSurfaces(slug);

  redirect(slug ? `/tribes/${slug}/projects?notice=project-created` : "/tribes");
}

export async function updateTribeProjectAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState("Tribly is not connected to Supabase yet. See docs/SETUP.md.");
  }

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  const projectId = projectIdSchema.safeParse(formData.get("projectId"));
  if (!tribeId.success || !projectId.success) {
    return errorState("That project reference is not valid.");
  }

  const parsed = projectSchema.safeParse(projectFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const catalogue = await getSkillCatalogue();
  const tech = resolveSkillSlugs(catalogue, parsed.data.techTags);
  if (!tech) {
    return fieldErrorState({
      techTags: "One of the selected technologies is not in the catalogue. Pick them again.",
    });
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_projects")
    .update({
      title: parsed.data.title,
      summary: parsed.data.summary,
      status: parsed.data.status,
      repo_url: parsed.data.repoUrl,
      tech_tags: tech.slugs,
      owner_id: parsed.data.ownerId,
    })
    .eq("id", projectId.data)
    .eq("tribe_id", tribeId.data)
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not update the project. Please try again."));
  }

  if (!data) {
    return errorState("You cannot change this project. Ask a moderator of this tribe.");
  }

  const slug = await getTribeSlug(tribeId.data);
  if (slug) revalidateProjectSurfaces(slug);

  return successState("Project updated.");
}

export async function deleteTribeProjectAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/tribes?error=not-configured");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  const projectId = projectIdSchema.safeParse(formData.get("projectId"));
  if (!tribeId.success || !projectId.success) redirect("/tribes?error=tribe-not-found");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_projects")
    .delete()
    .eq("id", projectId.data)
    .eq("tribe_id", tribeId.data)
    .select("id")
    .maybeSingle();

  const slug = await getTribeSlug(tribeId.data);
  const base = slug ? `/tribes/${slug}/projects` : "/tribes";

  if (error || !data) {
    redirect(`${base}?error=project-not-found`);
  }

  if (slug) revalidateProjectSurfaces(slug);
  redirect(`${base}?notice=project-deleted`);
}
