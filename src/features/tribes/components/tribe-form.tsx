"use client";

import { useActionState, useState } from "react";
import { createTribeAction, updateTribeAction } from "@/features/tribes/actions";
import type { TribeFormDefaults } from "@/features/tribes/schemas";
import { slugifyTribeName } from "@/features/tribes/rules";
import {
  COMMUNITY_SOCIAL_PLATFORMS,
  COMMUNITY_WEBSITE_MAX_LENGTH,
  TRIBE_CATEGORIES,
  TRIBE_VISIBILITY_OPTIONS,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Create/edit community form.
 *
 * Shared by /tribes/new and the details panel in community settings, so the two
 * cannot drift. The address is prefilled from the name until the member edits it.
 *
 * Visibility is chosen here only when creating: changing it later is a separate
 * form because a password community must be given a new password at the same
 * time. On edit the current value travels as a hidden field so the shared schema
 * still validates it, while `update_community_details` deliberately ignores it.
 */
export function TribeForm({
  mode,
  tribeId,
  defaults,
  submitLabel,
}: {
  mode: "create" | "edit";
  tribeId?: string;
  defaults: TribeFormDefaults;
  submitLabel: string;
}) {
  const action = mode === "create" ? createTribeAction : updateTribeAction;
  const [state, formAction] = useActionState(action, IDLE_ACTION_STATE);

  const [name, setName] = useState(defaults.name);
  const [slug, setSlug] = useState(defaults.slug);
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [visibility, setVisibility] = useState(defaults.visibility);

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
        label="Community name"
        defaultValue={defaults.name}
        required
        maxLength={60}
        error={state.fieldErrors?.name}
        onChange={(event) => setName(event.target.value)}
        hint="Short and specific beats clever: “Sunday Walkers”, “Slow Cookers”."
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
        hint={`Your community will live at /tribes/${slugValue || "your-tribe"}`}
      />

      <TextField
        id="shortDescription"
        name="shortDescription"
        label="One-line introduction"
        defaultValue={defaults.shortDescription}
        maxLength={160}
        error={state.fieldErrors?.shortDescription}
        hint="Shown under the name on the community header. Optional."
      />

      <TextAreaField
        id="description"
        name="description"
        label="What is this community for?"
        defaultValue={defaults.description}
        required
        maxLength={2000}
        rows={6}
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

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="country"
          name="country"
          label="Country"
          defaultValue={defaults.country}
          maxLength={2}
          spellCheck={false}
          error={state.fieldErrors?.country}
          hint="Two-letter code, such as EG or GB."
        />
        <TextField
          id="city"
          name="city"
          label="City or area"
          defaultValue={defaults.city}
          maxLength={80}
          error={state.fieldErrors?.city}
          hint="Where the community is based, if it has a place."
        />
      </div>

      <TextField
        id="websiteUrl"
        name="websiteUrl"
        label="Website"
        type="url"
        defaultValue={defaults.websiteUrl}
        maxLength={COMMUNITY_WEBSITE_MAX_LENGTH}
        spellCheck={false}
        error={state.fieldErrors?.websiteUrl}
        hint="A full link starting with https://. Optional."
      />

      <fieldset className="flex flex-col gap-3 rounded-lg border border-slate-200 p-4">
        <legend className="px-1 text-sm font-medium text-slate-800">Social links</legend>
        <p className="text-xs text-slate-500">
          Only the links you fill in are shown. Each must start with https://.
        </p>
        {COMMUNITY_SOCIAL_PLATFORMS.filter((platform) => platform.value !== "website").map(
          (platform) => (
            <TextField
              key={platform.value}
              id={`social_${platform.value}`}
              name={`social_${platform.value}`}
              label={platform.label}
              type="url"
              defaultValue={defaults.socialLinks[platform.value] ?? ""}
              spellCheck={false}
              hint=""
            />
          ),
        )}
      </fieldset>

      {mode === "create" ? (
        <>
          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-medium text-slate-800">Who can join?</legend>
            {TRIBE_VISIBILITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 bg-white p-3 hover:border-slate-400"
              >
                <input
                  type="radio"
                  name="visibility"
                  value={option.value}
                  checked={visibility === option.value}
                  onChange={() => setVisibility(option.value)}
                  className="mt-0.5 size-4 border-slate-300 text-brand-600 focus:ring-brand-500/40"
                />
                <span className="leading-snug">
                  <span className="block text-sm font-medium text-slate-800">{option.label}</span>
                  <span className="block text-xs text-slate-500">{option.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {visibility === "password" ? (
            <TextField
              id="password"
              name="password"
              label="Community password"
              type="password"
              autoComplete="new-password"
              required
              maxLength={128}
              error={state.fieldErrors?.password}
              hint="At least 8 characters. Share it only with the people you want to join. You can change it later in settings."
            />
          ) : null}
        </>
      ) : (
        <input type="hidden" name="visibility" value={defaults.visibility} />
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
        <p className="text-xs text-slate-500">
          {mode === "create"
            ? "You become the owner and can hand the community over later."
            : "Changes are visible to members immediately."}
        </p>
      </div>
    </form>
  );
}
