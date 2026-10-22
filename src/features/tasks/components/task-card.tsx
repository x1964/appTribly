import Link from "next/link";
import { CalendarClock, Pencil, Trash2 } from "lucide-react";
import { deleteTribeTaskAction } from "@/features/tasks/actions";
import { TaskForm } from "@/features/tasks/components/task-form";
import { formatCalendarDate } from "@/lib/datetime";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { LocalDateTime } from "@/components/shared/local-date-time";
import type { TribeTask } from "@/types/domain";
import type { TaskFormDefaults } from "@/features/tasks/schemas";
import { profileHref } from "@/lib/username";

/**
 * One task on the board.
 *
 * The whole board is editable by the community's members, which is the point of a
 * small team's board; `overdue` is computed on the server and passed down, so the
 * badge cannot flicker between two clocks on the same screen.
 */
export function TaskCard({
  task,
  tribeId,
  members,
  projects,
  canDelete,
  overdue,
}: {
  task: TribeTask;
  tribeId: string;
  members: { userId: string; displayName: string; username: string }[];
  projects: { id: string; title: string }[];
  canDelete: boolean;
  overdue: boolean;
}) {
  const defaults: TaskFormDefaults = {
    title: task.title,
    details: task.details,
    status: task.status,
    assigneeId: task.assigneeId,
    projectId: task.projectId,
    dueOn: task.dueOn,
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-medium text-slate-900">{task.title}</h3>
        {overdue ? <Badge tone="danger">Overdue</Badge> : null}
      </div>

      {task.details ? (
        <p className="text-xs leading-relaxed whitespace-pre-line text-slate-600">{task.details}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {task.projectTitle ? (
          <Badge tone="neutral">{task.projectTitle}</Badge>
        ) : (
          <span className="text-slate-400">No project</span>
        )}

        {task.assigneeId ? (
          <span className="flex items-center gap-1.5">
            <Avatar name={task.assigneeDisplayName ?? "Member"} src={task.assigneeAvatarUrl} size="sm" />
            {task.assigneeUsername ? (
              <Link href={profileHref(task.assigneeUsername)} className="hover:text-brand-800">
                {task.assigneeDisplayName ?? task.assigneeUsername}
              </Link>
            ) : (
              <span>Member</span>
            )}
            {task.isAssignedToViewer ? <span className="text-slate-400">you</span> : null}
          </span>
        ) : (
          <span className="text-slate-400">Unassigned</span>
        )}

        <span className="flex items-center gap-1">
          <CalendarClock aria-hidden="true" className="size-3.5" />
          {task.dueOn ? `Due ${formatCalendarDate(task.dueOn)}` : "No due date"}
        </span>
      </div>

      <details className="rounded-md border border-slate-200 bg-slate-50/60 p-2">
        <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
          <Pencil aria-hidden="true" className="size-3.5" />
          Edit this task
        </summary>

        <div className="pt-3">
          <TaskForm
            mode="edit"
            tribeId={tribeId}
            taskId={task.id}
            defaults={defaults}
            members={members}
            projects={projects}
            submitLabel="Save task"
          />
        </div>

        <p className="pt-3 text-[11px] text-slate-400">
          Added <LocalDateTime value={task.createdAt} mode="relative" />
        </p>

        {canDelete ? (
          <div className="mt-3 border-t border-slate-200 pt-3">
            <ConfirmDialog
              trigger="Delete task"
              icon={<Trash2 aria-hidden="true" className="size-4" />}
              title={`Delete ${task.title}?`}
              description="The task disappears from the board for everyone. This cannot be undone."
              confirmLabel="Delete task"
              pendingLabel="Deleting…"
              action={deleteTribeTaskAction}
              hiddenFields={{ tribeId, taskId: task.id }}
            />
          </div>
        ) : null}
      </details>
    </div>
  );
}
