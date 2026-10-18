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
 * One block of the editor: a heading, a sentence explaining why the block
 * matters, and the fields themselves.
 *
 * The blocks are separate bordered cards rather than one long white sheet,
 * because on a phone they are separate things to scroll to. Each says what it
 * is for, which is the difference between a member understanding why they are
 * being asked for their experience level and guessing.
 */
function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="text-sm leading-relaxed text-slate-600">{description}</p>
      </div>
      {children}
    </section>
  );
}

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
    <form action={formAction} className="flex flex-col gap-4 sm:gap-5">
      <input type="hidden" name="intent" value={intent} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <FormSection
        title="The basics"
        description="Your name and username are how members find and recognise you."
      >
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
          autoCapitalize="none"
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
      </FormSection>

      <FormSection
        title="Where you fit"
        description="Discovery filters work from these, so they are how the right people find you."
      >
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
      </FormSection>

      <FormSection
        title="What you are into"
        description="Both of these are searchable, and members are shown why you matched."
      >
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
      </FormSection>

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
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

      <FormSection
        title="Links"
        description="Anything you would rather show than write about."
      >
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
      </FormSection>

      {showVisibility ? (
        <FormSection
          title="Visibility"
          description="Who can see this profile, and whether it shows up in discovery."
        >
          <div className="grid gap-2">
            {PROFILE_VISIBILITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                  "border-slate-300 bg-white hover:border-slate-400",
                  "has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50/70",
                )}
              >
                <input
                  type="radio"
                  name="profileVisibility"
                  value={option.value}
                  defaultChecked={defaults.profileVisibility === option.value}
                  className="mt-0.5 size-5 shrink-0 border-slate-300 text-brand-600 focus:ring-brand-500/40"
                />
                <span className="leading-snug">
                  <span className="block text-sm font-medium text-slate-800">{option.label}</span>
                  <span className="block text-xs text-slate-500">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </FormSection>
      ) : null}

      {/*
        The form is several screens long on a phone, so the save button travels
        with the member instead of sitting below the fold where it is only
        found by scrolling. It stops being sticky at `md`, which is exactly
        where the bottom navigation is retired and nothing is covering the
        bottom of the screen any more.
      */}
      <div className="sticky bottom-[calc(var(--shell-bottom-nav-height)+var(--shell-safe-bottom))] z-20 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur md:static md:flex-row md:items-center md:justify-between md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
        <SubmitButton
          pendingLabel={pendingLabel ?? "Saving…"}
          className="w-full md:w-auto"
        >
          {submitLabel}
        </SubmitButton>
        {footerNote ? <div className="text-xs text-slate-500">{footerNote}</div> : null}
      </div>
    </form>
  );
}