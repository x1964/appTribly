"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import { taskFormValues, taskIdSchema, taskSchema } from "@/features/tasks/schemas";
import { getTribeSlug } from "@/features/tribes/queries";
import { tribeIdSchema } from "@/features/tribes/schemas";
import { collectFieldErrors, errorState, successState, toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Task Server Actions.
 *
 * Creating one redirects to the board; editing returns `ActionState` because the
 * form sits inside the task card; deleting redirects with a notice.
 *
 * `created_by` is always the verified caller, so a task cannot be attributed to
 * somebody else. `assigneeId` and `projectId` are targets: the
 * `tribe_tasks_validate_references` trigger refuses an assignee outside the tribe
 * and a project belonging to a different one.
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

function revalidateTaskSurfaces(slug: string) {
  revalidatePath(`/tribes/${slug}`, "layout");
  revalidatePath("/dashboard");
}

export async function createTribeTaskAction(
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

  const parsed = taskSchema.safeParse(taskFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tribe_tasks").insert({
    tribe_id: tribeId.data,
    project_id: parsed.data.projectId,
    title: parsed.data.title,
    details: parsed.data.details,
    status: parsed.data.status,
    assignee_id: parsed.data.assigneeId,
    due_on: parsed.data.dueOn,
    created_by: userId,
  });

  if (error) {
    return errorState(toUserMessage(error, "We could not add the task. Please try again."));
  }

  const slug = await getTribeSlug(tribeId.data);
  if (slug) revalidateTaskSurfaces(slug);

  redirect(slug ? `/tribes/${slug}/tasks?notice=task-created` : "/tribes");
}

export async function updateTribeTaskAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState("Tribly is not connected to Supabase yet. See docs/SETUP.md.");
  }

  const userId = await requireViewerId();
  if (!userId) return errorState("Your session has expired. Sign in again and retry.");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  const taskId = taskIdSchema.safeParse(formData.get("taskId"));
  if (!tribeId.success || !taskId.success) {
    return errorState("That task reference is not valid.");
  }

  const parsed = taskSchema.safeParse(taskFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_tasks")
    .update({
      project_id: parsed.data.projectId,
      title: parsed.data.title,
      details: parsed.data.details,
      status: parsed.data.status,
      assignee_id: parsed.data.assigneeId,
      due_on: parsed.data.dueOn,
    })
    .eq("id", taskId.data)
    .eq("tribe_id", tribeId.data)
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(toUserMessage(error, "We could not save the task. Please try again."));
  }

  if (!data) return errorState("You are no longer a member of this tribe.");

  const slug = await getTribeSlug(tribeId.data);
  if (slug) revalidateTaskSurfaces(slug);

  return successState("Task updated.");
}

export async function deleteTribeTaskAction(formData: FormData): Promise<void> {
  if (!isSupabaseConfigured()) redirect("/tribes?error=not-configured");

  const userId = await requireViewerId();
  if (!userId) redirect("/login");

  const tribeId = tribeIdSchema.safeParse(formData.get("tribeId"));
  const taskId = taskIdSchema.safeParse(formData.get("taskId"));
  if (!tribeId.success || !taskId.success) redirect("/tribes?error=tribe-not-found");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribe_tasks")
    .delete()
    .eq("id", taskId.data)
    .eq("tribe_id", tribeId.data)
    .select("id")
    .maybeSingle();

  const slug = await getTribeSlug(tribeId.data);
  const base = slug ? `/tribes/${slug}/tasks` : "/tribes";

  if (error || !data) redirect(`${base}?error=task-not-found`);

  if (slug) revalidateTaskSurfaces(slug);
  redirect(`${base}?notice=task-deleted`);
}
