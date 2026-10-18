import { z } from "zod";
import { formValue } from "@/lib/form-data";
import {
  TASK_STATUS_VALUES,
  TRIBE_TASK_DETAILS_LENGTH,
  TRIBE_TASK_TITLE_LENGTH,
} from "@/lib/constants";

/**
 * Task validation.
 *
 * Mirrors the CHECK constraints on `tribe_tasks` in
 * supabase/migrations/0007_tribe_workspace.sql. Two rules cannot be expressed
 * here and live in the `tribe_tasks_validate_references` trigger instead: the
 * project must belong to the same tribe, and the assignee must be an active
 * member of it.
 */

export const taskIdSchema = z.uuid("That task reference is not valid.");

/** An optional uuid field: `""` (nothing chosen) becomes null. */
const optionalId = z
  .union([z.uuid("That reference is not valid."), z.literal("")])
  .transform((value) => (value === "" ? null : value));

const optionalText = z
  .string()
  .trim()
  .max(TRIBE_TASK_DETAILS_LENGTH.max, `Keep the notes under ${TRIBE_TASK_DETAILS_LENGTH.max} characters.`)
  .transform((value) => (value.length === 0 ? null : value));

const optionalDate = z
  .union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-10-18.")])
  .transform((value) => (value === "" ? null : value));

export const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(TRIBE_TASK_TITLE_LENGTH.min, "Describe the task in at least 3 characters.")
    .max(TRIBE_TASK_TITLE_LENGTH.max, "Keep the task under 120 characters."),
  details: optionalText,
  status: z.enum(TASK_STATUS_VALUES),
  assigneeId: optionalId,
  projectId: optionalId,
  dueOn: optionalDate,
});

export type TaskInput = z.infer<typeof taskSchema>;

export const taskStatusSchema = z.enum(TASK_STATUS_VALUES);

export type TaskFormDefaults = {
  title: string;
  details: string | null;
  status: string;
  assigneeId: string | null;
  projectId: string | null;
  dueOn: string | null;
};

export function taskFormValues(formData: FormData) {
  return {
    title: formValue(formData, "title"),
    details: formValue(formData, "details"),
    status: formValue(formData, "status") || "todo",
    assigneeId: formValue(formData, "assigneeId"),
    projectId: formValue(formData, "projectId"),
    dueOn: formValue(formData, "dueOn"),
  };
}
