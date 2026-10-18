"use client";

import { useActionState, useId } from "react";
import { createTribeTaskAction, updateTribeTaskAction } from "@/features/tasks/actions";
import type { TaskFormDefaults } from "@/features/tasks/schemas";
import { TASK_STATUSES } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Create/edit a task.
 *
 * One component for both. The assignee and project pickers are real selects of
 * the tribe's own members and projects, and the database refuses anything else —
 * a task cannot be assigned to a stranger, and it cannot point at another
 * tribe's project.
 */
export function TaskForm({
  mode,
  tribeId,
  taskId,
  defaults,
  members,
  projects,
  submitLabel,
}: {
  mode: "create" | "edit";
  tribeId: string;
  taskId?: string;
  defaults: TaskFormDefaults;
  members: { userId: string; displayName: string; username: string }[];
  projects: { id: string; title: string }[];
  submitLabel: string;
}) {
  const action = mode === "create" ? createTribeTaskAction : updateTribeTaskAction;
  const [state, formAction, pending] = useActionState(action, IDLE_ACTION_STATE);
  // A board renders one of these per task, so every id has to be unique — a
  // repeated `id="status"` would point every label at the first task's select.
  const titleId = useId();
  const detailsId = useId();
  const assigneeId = useId();
  const projectFieldId = useId();
  const dueId = useId();
  const statusId = useId();

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="tribeId" value={tribeId} />
      {taskId ? <input type="hidden" name="taskId" value={taskId} /> : null}

      <TextField
        id={titleId}
        name="title"
        label="Task"
        placeholder="Write the onboarding copy"
        defaultValue={defaults.title}
        maxLength={120}
        required
        error={state.fieldErrors?.title}
      />

      <TextAreaField
        id={detailsId}
        name="details"
        label="Notes"
        hint="Optional. What does done look like?"
        defaultValue={defaults.details ?? ""}
        maxLength={500}
        error={state.fieldErrors?.details}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id={statusId}
          name="status"
          label="Status"
          options={TASK_STATUSES.map((status) => ({ value: status.value, label: status.label }))}
          defaultValue={defaults.status}
          required
          error={state.fieldErrors?.status}
        />

        <TextField
          id={dueId}
          name="dueOn"
          label="Due date"
          type="date"
          defaultValue={defaults.dueOn ?? ""}
          error={state.fieldErrors?.dueOn}
        />

        <SelectField
          id={assigneeId}
          name="assigneeId"
          label="Who is doing it?"
          placeholder="Nobody yet"
          options={members.map((member) => ({
            value: member.userId,
            label: `${member.displayName} (@${member.username})`,
          }))}
          defaultValue={defaults.assigneeId ?? ""}
          error={state.fieldErrors?.assigneeId}
        />

        <SelectField
          id={projectFieldId}
          name="projectId"
          label="Project"
          placeholder="Not part of a project"
          options={projects.map((project) => ({ value: project.id, label: project.title }))}
          defaultValue={defaults.projectId ?? ""}
          error={state.fieldErrors?.projectId}
        />
      </div>

      {state.status === "error" && !state.fieldErrors ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <SubmitButton pendingLabel="Saving…" disabled={pending}>
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}
