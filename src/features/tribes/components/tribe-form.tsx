"use client";

import { useActionState, useState } from "react";
import { createTribeAction, updateTribeAction } from "@/features/tribes/actions";
import type { TribeFormDefaults } from "@/features/tribes/schemas";
import { slugifyTribeName } from "@/features/tribes/rules";
import { TRIBE_CATEGORIES } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TagPicker } from "@/components/shared/tag-picker";
import { IDLE_ACTION_STATE } from "@/types/domain";
import type { SkillCategoryGroup } from "@/features/skills/types";

/**
 * Create/edit tribe form.
 *
 * Shared by /tribes/new and the "Edit tribe" panel on a tribe page, so the two
 * cannot drift. The address field is prefilled from the name while the member
 * has not touched it — the slug is what the directory URL uses.
 */
export function TribeForm({
  mode,
  tribeId,
  defaults,
  tagGroups,
  maxTags,
  submitLabel,
}: {
  mode: "create" | "edit";
  tribeId?: string;
  defaults: TribeFormDefaults;
  tagGroups: SkillCategoryGroup[];
  maxTags: number;
  submitLabel: string;
}) {
  const action = mode === "create" ? createTribeAction : updateTribeAction;
  const [state, formAction] = useActionState(action, IDLE_ACTION_STATE);

  const [name, setName] = useState(defaults.name);
  const [slug, setSlug] = useState(defaults.slug);
  const [slugTouched, setSlugTouched] = useState(mode === "edit");

  const slugValue = slugTouched ? slug : slugifyTribeName(name);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {tribeId ? <input type="hidden" name="tribeId" value={tribeId} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextField
        id="name"
        name="name"
        label="Tribe name"
        defaultValue={defaults.name}
        required
        maxLength={60}
        error={state.fieldErrors?.name}
        onChange={(event) => setName(event.target.value)}
        hint="Short and specific beats clever: “Cairo TypeScript”, “Postgres Performance”."
      />

      <TextField
        id="slug"
        name="slug"
        label="Address"
        value={slugValue}
        required
        maxLength={50}
        spellCheck={false}
        error={state.fieldErrors?.slug}
        onChange={(event) => {
          setSlugTouched(true);
          setSlug(event.target.value);
        }}
        hint={`Your tribe will live at /tribes/${slugValue || "your-tribe"}`}
      />

      <TextAreaField
        id="description"
        name="description"
        label="What is this tribe for?"
        defaultValue={defaults.description}
        required
        maxLength={2000}
        error={state.fieldErrors?.description}
        hint="Say who it is for and what members do here. Minimum 20 characters."
      />

      <SelectField
        id="category"
        name="category"
        label="Category"
        options={TRIBE_CATEGORIES.map((category) => ({
          value: category.value,
          label: category.label,
        }))}
        defaultValue={defaults.category}
        required
        error={state.fieldErrors?.category}
      />

      <TagPicker
        name="tags"
        legend="Tags"
        groups={tagGroups}
        defaultSelectedSlugs={defaults.tags}
        max={maxTags}
        hint="Catalogue skills only, so tag filters in the directory stay meaningful."
        placeholder="Filter skills, for example Rust or Figma"
        error={state.fieldErrors?.tags}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-slate-800">Who can join?</legend>
        {(
          [
            {
              value: "public",
              label: "Public tribe",
              hint: "Anyone can see the tribe and join instantly.",
            },
            {
              value: "private",
              label: "Private tribe",
              hint: "Only members see the tribe. Joining sends a request to the moderators.",
            },
          ] as const
        ).map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-white p-3 hover:border-slate-400"
          >
            <input
              type="radio"
              name="visibility"
              value={option.value}
              defaultChecked={defaults.visibility === option.value}
              className="mt-0.5 size-4 border-slate-300 text-brand-600 focus:ring-brand-500/40"
            />
            <span className="leading-snug">
              <span className="block text-sm font-medium text-slate-800">{option.label}</span>
              <span className="block text-xs text-slate-500">{option.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
        <p className="text-xs text-slate-500">
          {mode === "create"
            ? "You become the owner and can hand the tribe over later."
            : "Changes are visible to members immediately."}
        </p>
      </div>
    </form>
  );
}
