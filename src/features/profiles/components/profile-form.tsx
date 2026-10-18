"use client";

import { useActionState } from "react";
import type { ReactNode } from "react";
import { saveProfileAction } from "@/features/profiles/actions";
import type { ProfileFormDefaults } from "@/features/profiles/rules";
import type { SkillCategoryGroup } from "@/features/skills/types";
import {
  COLLABORATION_GOALS,
  EXPERIENCE_LEVELS,
  INTEREST_OPTIONS,
  MAX_PROFILE_SKILLS,
  PRIMARY_ROLES,
  PROFILE_VISIBILITY_OPTIONS,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { USERNAME_MAX_LENGTH, USERNAME_MESSAGES } from "@/lib/username";
import { Alert } from "@/components/ui/alert";
import { CheckboxGroup, SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TagPicker } from "@/components/shared/tag-picker";
import { IDLE_ACTION_STATE } from "@/types/domain";

const ROLE_OPTIONS = PRIMARY_ROLES.map((role) => ({ value: role.value, label: role.label }));
const EXPERIENCE_OPTIONS = EXPERIENCE_LEVELS.map((level) => ({
  value: level.value,
  label: level.label,
}));

/**
 * The one profile form, used by both onboarding and the profile settings page,
 * so the two flows can never drift apart. Fields are uncontrolled and rely on
 * `defaultValue`, which keeps the form snappy and means a re-render from a
 * failed action does not wipe what the member typed.
 */
export function ProfileForm({
  defaults,
  skillGroups,
  submitLabel,
  pendingLabel,
  intent = "save",
  showVisibility = true,
  footerNote,
}: {
  defaults: ProfileFormDefaults;
  skillGroups: SkillCategoryGroup[];
  submitLabel: string;
  pendingLabel?: string;
  intent?: "save" | "onboarding";
  showVisibility?: boolean;
  footerNote?: ReactNode;
}) {
  const [state, formAction] = useActionState(saveProfileAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <input type="hidden" name="intent" value={intent} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-slate-900">The basics</h2>

        <TextField
          id="displayName"
          name="displayName"
          label="Display name"
          defaultValue={defaults.displayName}
          required
          maxLength={60}
          autoComplete="name"
          error={state.fieldErrors?.displayName}
          hint="How other members see you, for example “Mona Adel”."
        />

        <TextField
          id="username"
          name="username"
          label="Username"
          defaultValue={defaults.username}
          required
          maxLength={USERNAME_MAX_LENGTH}
          autoComplete="username"
          spellCheck={false}
          error={state.fieldErrors?.username}
          hint={USERNAME_MESSAGES.fieldHint}
        />

        <TextAreaField
          id="bio"
          name="bio"
          label="Short bio"
          defaultValue={defaults.bio}
          maxLength={600}
          error={state.fieldErrors?.bio}
          hint="What you work on, what you are learning and what you would like help with."
        />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-slate-900">Where you fit</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="primaryRole"
            name="primaryRole"
            label="Primary role"
            options={ROLE_OPTIONS}
            defaultValue={defaults.primaryRole}
            required
            error={state.fieldErrors?.primaryRole}
          />

          <SelectField
            id="experienceLevel"
            name="experienceLevel"
            label="Experience level"
            options={EXPERIENCE_OPTIONS}
            defaultValue={defaults.experienceLevel}
            placeholder="Prefer not to say"
            error={state.fieldErrors?.experienceLevel}
          />
        </div>

        <TextField
          id="city"
          name="city"
          label="City or area"
          defaultValue={defaults.city}
          maxLength={80}
          error={state.fieldErrors?.city}
          hint="Optional. A city or general area only — never a full private address."
        />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-slate-900">What you are into</h2>

        <CheckboxGroup
          name="interests"
          legend="Interests"
          hint="Pick the areas you actually work in. These are used by Discover filters."
          options={INTEREST_OPTIONS}
          selected={defaults.interests}
          columns={2}
        />
        {state.fieldErrors?.interests ? (
          <p className="text-xs font-medium text-red-600">{state.fieldErrors.interests}</p>
        ) : null}

        <CheckboxGroup
          name="collaborationGoals"
          legend="How you want to collaborate"
          hint="Members see these so they know how to approach you."
          options={COLLABORATION_GOALS}
          selected={defaults.collaborationGoals}
          columns={2}
        />
        {state.fieldErrors?.collaborationGoals ? (
          <p className="text-xs font-medium text-red-600">{state.fieldErrors.collaborationGoals}</p>
        ) : null}
      </section>

      <section>
        <TagPicker
          name="skills"
          legend="Skills"
          groups={skillGroups}
          defaultSelectedSlugs={defaults.skills}
          max={MAX_PROFILE_SKILLS}
          hint="Pick from the curated catalogue so skill filters stay meaningful. Add at least three to complete your profile."
          placeholder="Filter skills, for example TypeScript or Postgres"
          error={state.fieldErrors?.skills}
        />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold text-slate-900">Links</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="portfolioUrl"
            name="portfolioUrl"
            type="url"
            inputMode="url"
            label="Portfolio or website"
            defaultValue={defaults.portfolioUrl}
            maxLength={300}
            placeholder="https://"
            error={state.fieldErrors?.portfolioUrl}
          />
          <TextField
            id="githubUrl"
            name="githubUrl"
            type="url"
            inputMode="url"
            label="GitHub profile"
            defaultValue={defaults.githubUrl}
            maxLength={300}
            placeholder="https://github.com/your-handle"
            error={state.fieldErrors?.githubUrl}
          />
        </div>
      </section>

      {showVisibility ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-slate-900">Visibility</h2>
          <div className="grid gap-2">
            {PROFILE_VISIBILITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  "border-slate-300 bg-white hover:border-slate-400",
                )}
              >
                <input
                  type="radio"
                  name="profileVisibility"
                  value={option.value}
                  defaultChecked={defaults.profileVisibility === option.value}
                  className="mt-0.5 size-4 border-slate-300 text-brand-600 focus:ring-brand-500/40"
                />
                <span className="leading-snug">
                  <span className="block text-sm font-medium text-slate-800">{option.label}</span>
                  <span className="block text-xs text-slate-500">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <SubmitButton pendingLabel={pendingLabel ?? "Saving…"}>{submitLabel}</SubmitButton>
        {footerNote ? <div className="text-xs text-slate-500">{footerNote}</div> : null}
      </div>
    </form>
  );
}
