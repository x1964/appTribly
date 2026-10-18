import { TASK_STATUSES } from "@/lib/constants";
import type { TribeTask } from "@/types/domain";

/**
 * Task rules.
 *
 * Pure functions. They decide how the board is laid out and which controls are
 * offered; `tribe_tasks` and its triggers decide what is allowed.
 */

/** The board columns, in workflow order. */
export function taskColumns(): { status: string; label: string }[] {
  return TASK_STATUSES.map((status) => ({ status: status.value, label: status.label }));
}

/** Groups tasks into the three columns, keeping each column's own order. */
export function groupTasksByStatus(
  tasks: readonly TribeTask[],
): { status: string; label: string; tasks: TribeTask[] }[] {
  return taskColumns().map((column) => ({
    ...column,
    tasks: tasks.filter((task) => task.status === column.status),
  }));
}

/**
 * Who may delete a task: the member who created it, or a moderator. Mirrors
 * `tribe_tasks_delete_manager`. Any active member may *edit* one (a board is
 * shared), so this only guards deletion.
 */
export function canDeleteTask(input: {
  viewerId: string;
  createdBy: string;
  canModerate: boolean;
}): boolean {
  return input.canModerate || input.viewerId === input.createdBy;
}

/** The calendar day of an instant, in the zone the code is running in. */
function localDay(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * True when a due date has passed.
 *
 * `due_on` is a calendar date, not an instant, so this compares two `YYYY-MM-DD`
 * strings: no timezone arithmetic, no off-by-one at midnight. Callers pass the
 * result down rather than computing it in a component, so the server and the
 * browser cannot disagree about it.
 */
export function isOverdue(dueOn: string | null | undefined, now: Date = new Date()): boolean {
  if (!dueOn) return false;
  return dueOn < localDay(now);
}
