"use client";

import { useActionState, useId } from "react";
import { createTribeProjectAction, updateTribeProjectAction } from "@/features/projects/actions";
import type { ProjectFormDefaults } from "@/features/projects/schemas";
import { PROJECT_STATUSES } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TagPicker } from "@/components/shared/tag-picker";
import { IDLE_ACTION_STATE } from "@/types/domain";
import type { SkillCategoryGroup } from "@/features/skills/types";

/**
 * Create/edit a project.
 *
 * One component for both, like the tribe form, so the two cannot drift. Creating
 * redirects to the project list; editing stays put and reports success in place.
 *
 * The owner picker is a real `<select>` of the tribe's active members: a project
 * always belongs to somebody in the tribe, and the database refuses an owner who
 * is not one (the `tribe_projects_validate_owner` trigger).
 */
export function ProjectForm({
  mode,
  tribeId,
  projectId,
  defaults,
  owners,
  tagGroups,
  maxTags,
  submitLabel,
}: {
  mode: "create" | "edit";
  tribeId: string;
  projectId?: string;
  defaults: ProjectFormDefaults;
  owners: { userId: string; displayName: string; username: string }[];
  tagGroups: SkillCategoryGroup[];
  maxTags: number;
  submitLabel: string;
}) {
  const action = mode === "create" ? createTribeProjectAction : updateTribeProjectAction;
  const [state, formAction, pending] = useActionState(action, IDLE_ACTION_STATE);
  const titleId = useId();
  const summaryId = useId();
  const repoId = useId();
  const ownerId = useId();

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="tribeId" value={tribeId} />
      {projectId ? <input type="hidden" name="projectId" value={projectId} /> : null}

      <TextField
        id={titleId}
        name="title"
        label="Project name"
        placeholder="Tribly mobile client"
        defaultValue={defaults.title}
        maxLength={80}
        required
        error={state.fieldErrors?.title}
      />

      <TextAreaField
        id={summaryId}
        name="summary"
        label="What is it?"
        hint="What the project is for and where it stands. Ten characters minimum."
        placeholder="A React Native client for Tribly, starting with the chat."
        defaultValue={defaults.summary}
        maxLength={1000}
        required
        error={state.fieldErrors?.summary}
      />

      <SelectField
        id={ownerId}
        name="ownerId"
        label="Project owner"
        hint="Who is accountable for it. They can always edit it."
        options={owners.map((owner) => ({
          value: owner.userId,
          label: `${owner.displayName} (@${owner.username})`,
        }))}
        defaultValue={defaults.ownerId}
        required
        error={state.fieldErrors?.ownerId}
      />

      <SelectField
        id="status"
        name="status"
        label="Status"
        options={PROJECT_STATUSES.map((status) => ({
          value: status.value,
          label: status.label,
        }))}
        defaultValue={defaults.status}
        required
        error={state.fieldErrors?.status}
      />

      <TextField
        id={repoId}
        name="repoUrl"
        label="Repository link"
        hint="Optional, and must start with https://"
        placeholder="https://github.com/your-handle/your-project"
        defaultValue={defaults.repoUrl ?? ""}
        inputMode="url"
        autoComplete="off"
        error={state.fieldErrors?.repoUrl}
      />

      <TagPicker
        name="techTags"
        legend="Technologies"
        groups={tagGroups}
        defaultSelectedSlugs={defaults.techTags}
        max={maxTags}
        hint="Catalogue skills only, so project filters stay meaningful."
        placeholder="Filter skills, for example Rust or Figma"
        error={state.fieldErrors?.techTags}
      />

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
