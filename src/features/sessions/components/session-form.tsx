"use client";

import { useActionState, useState } from "react";
import Image from "next/image";
import { Globe, MapPin, Sparkles } from "lucide-react";
import { createSessionAction, updateSessionAction } from "@/features/sessions/actions";
import type { SessionFormDefaults } from "@/features/sessions/schemas";
import {
  MAX_SESSION_TOPIC_TAGS,
  MEETUP_COVERS,
  SESSION_CAPACITY,
  SESSION_CATEGORIES,
  SESSION_CITY_LENGTH,
  SESSION_DURATION_OPTIONS,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { DateTimeField } from "@/components/ui/date-time-field";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TagPicker } from "@/components/shared/tag-picker";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE } from "@/types/domain";
import type { SkillCategoryGroup } from "@/features/skills/types";

const FORMATS = [
  {
    value: "online",
    label: "Online",
    hint: "A video call. You can share the link once the session exists.",
    icon: Globe,
  },
  {
    value: "in_person",
    label: "In person",
    hint: "A public venue or a general area — never a private address.",
    icon: MapPin,
  },
] as const;

/**
 * Create/edit coworking session form.
 *
 * The start time is submitted as an unambiguous UTC instant by `DateTimeField`;
 * everything else mirrors the SQL constraints. Location and meeting link are
 * shown only for the format they belong to, so the member is not asked to clear
 * a field the database would reject.
 */
export function SessionForm({
  mode,
  sessionId,
  defaults,
  topicGroups,
  submitLabel,
}: {
  mode: "create" | "edit";
  sessionId?: string;
  defaults: SessionFormDefaults;
  topicGroups: SkillCategoryGroup[];
  submitLabel: string;
}) {
  const action = mode === "create" ? createSessionAction : updateSessionAction;
  const [state, formAction] = useActionState(action, IDLE_ACTION_STATE);
  const [format, setFormat] = useState(defaults.format === "in_person" ? "in_person" : "online");
  const [coverKey, setCoverKey] = useState(defaults.coverKey);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      {sessionId ? <input type="hidden" name="sessionId" value={sessionId} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextField
        id="title"
        name="title"
        label="Session title"
        defaultValue={defaults.title}
        required
        maxLength={90}
        error={state.fieldErrors?.title}
        hint="Say what you will actually do: “Refactor the auth module”, “Pair on CSS grid”."
      />

      <TextAreaField
        id="description"
        name="description"
        label="What will you work on?"
        defaultValue={defaults.description}
        required
        maxLength={2000}
        error={state.fieldErrors?.description}
        hint="Set expectations for the time together. Minimum 20 characters."
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <DateTimeField
          id="startsAt"
          name="startsAt"
          utcName="startsAtUtc"
          label="Starts at"
          defaultValue={defaults.startsAt}
        />

        <SelectField
          id="durationMinutes"
          name="durationMinutes"
          label="Duration"
          options={SESSION_DURATION_OPTIONS.map((option) => ({
            value: String(option.value),
            label: option.label,
          }))}
          defaultValue={String(defaults.durationMinutes)}
          required
          error={state.fieldErrors?.durationMinutes}
        />
      </div>

      <SelectField
        id="category"
        name="category"
        label="What kind of meetup is it?"
        options={SESSION_CATEGORIES.map((category) => ({
          value: category.value,
          label: category.label,
        }))}
        defaultValue={defaults.category}
        required
        error={state.fieldErrors?.category}
        hint="Members filter by this, so pick the plan rather than a topic: a study session is not the same plan as a games night."
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="text-sm font-medium text-slate-800">How will you meet?</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {FORMATS.map((option) => {
            const Icon = option.icon;
            const selected = format === option.value;
            return (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 hover:border-slate-400",
                  selected ? "border-brand-500 ring-1 ring-brand-500/30" : "border-slate-300",
                )}
              >
                <input
                  type="radio"
                  name="format"
                  value={option.value}
                  checked={selected}
                  onChange={() => setFormat(option.value)}
                  className="mt-0.5 size-4 border-slate-300 text-brand-600 focus:ring-brand-500/40"
                />
                <span className="leading-snug">
                  <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                    <Icon aria-hidden="true" className="size-4 text-slate-500" />
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">{option.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {format === "in_person" ? (
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            id="city"
            name="city"
            label="City or area"
            defaultValue={defaults.city}
            required
            maxLength={SESSION_CITY_LENGTH.max}
            error={state.fieldErrors?.city}
            hint="The area members browse by, not your address. For example: Manchester, or Kreuzberg, Berlin."
          />

          <TextField
            id="locationText"
            name="locationText"
            label="Public place"
            defaultValue={defaults.locationText}
            required
            maxLength={240}
            error={state.fieldErrors?.locationText}
            hint="A café, library, park or similar. Private addresses are rejected for everyone's safety."
          />

          <fieldset className="flex flex-col gap-3 sm:col-span-2">
            <legend className="text-sm font-medium text-slate-800">Cover picture</legend>
            <p className="text-xs text-slate-500">
              Pick one of the illustrations Tribly ships. “Activity illustration” uses the picture that
              matches the kind of meetup, and a card without one still has a finished fallback.
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <label
                className={cn(
                  "flex cursor-pointer flex-col gap-2 rounded-lg border bg-white p-2 text-xs font-medium text-slate-700 hover:border-slate-400 focus-within:ring-2 focus-within:ring-brand-500/40",
                  coverKey === "" ? "border-brand-500 ring-1 ring-brand-500/30" : "border-slate-300",
                )}
              >
                <input
                  type="radio"
                  name="coverKey"
                  value=""
                  checked={coverKey === ""}
                  onChange={() => setCoverKey("")}
                  className="sr-only"
                />
                <span className="flex aspect-[4/3] items-center justify-center rounded-md bg-gradient-to-br from-brand-50 via-white to-slate-100 text-brand-700">
                  <Sparkles aria-hidden="true" className="size-6" />
                </span>
                Activity illustration
              </label>

              {MEETUP_COVERS.map((cover) => (
                <label
                  key={cover.value}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 rounded-lg border bg-white p-2 text-xs font-medium text-slate-700 hover:border-slate-400 focus-within:ring-2 focus-within:ring-brand-500/40",
                    coverKey === cover.value
                      ? "border-brand-500 ring-1 ring-brand-500/30"
                      : "border-slate-300",
                  )}
                >
                  <input
                    type="radio"
                    name="coverKey"
                    value={cover.value}
                    checked={coverKey === cover.value}
                    onChange={() => setCoverKey(cover.value)}
                    className="sr-only"
                  />
                  <span className="flex aspect-[4/3] items-center justify-center rounded-md bg-slate-50">
                    <Image
                      src={cover.src}
                      alt=""
                      width={96}
                      height={96}
                      className="size-12 object-contain"
                    />
                  </span>
                  {cover.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      ) : (
        <TextField
          id="meetingUrl"
          name="meetingUrl"
          type="url"
          inputMode="url"
          label={mode === "create" ? "Meeting link (optional)" : "Replace the meeting link (optional)"}
          defaultValue={mode === "create" ? defaults.meetingUrl : ""}
          maxLength={500}
          spellCheck={false}
          error={state.fieldErrors?.meetingUrl}
          hint="Leave it empty to add the link later. Only the host and the members who joined can see it."
        />
      )}

      <TextField
        id="capacity"
        name="capacity"
        type="number"
        inputMode="numeric"
        label="How many people can join?"
        defaultValue={String(defaults.capacity)}
        required
        min={SESSION_CAPACITY.min}
        max={SESSION_CAPACITY.max}
        error={state.fieldErrors?.capacity}
        hint={`Between ${SESSION_CAPACITY.min} and ${SESSION_CAPACITY.max}. Small groups stay useful.`}
      />

      <TagPicker
        name="topicTags"
        legend="Topics"
        groups={topicGroups}
        defaultSelectedSlugs={defaults.topicTags}
        max={MAX_SESSION_TOPIC_TAGS}
        hint="Catalogue skills only, so members can filter sessions by what they care about."
        placeholder="Filter topics, for example Postgres or Testing"
        error={state.fieldErrors?.topicTags}
      />

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
        <SubmitButton pendingLabel="Saving…">{submitLabel}</SubmitButton>
        <p className="text-xs text-slate-500">
          {mode === "create"
            ? "Members can join until every seat is taken or the meetup starts."
            : "Changes are visible to everyone who joined. They are not notified automatically."}
        </p>
      </div>
    </form>
  );
}
