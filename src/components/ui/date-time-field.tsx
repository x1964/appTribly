"use client";

import { useState, useSyncExternalStore } from "react";
import { Field } from "@/components/ui/form";
import { toDateTimeLocalValue, toUtcDateTimeLocalValue } from "@/lib/datetime";
import { cn } from "@/lib/utils";

/**
 * `datetime-local` input that also submits the value as a UTC ISO timestamp.
 *
 * A datetime-local value has no time zone, so sending it to the server as-is
 * would silently shift the session by the member's UTC offset. The browser knows
 * the offset, so it converts the value into a hidden `utcName` field and the
 * server only ever reads the unambiguous UTC value.
 *
 * The visible value must be the member's local wall clock, which the server
 * cannot know. `useSyncExternalStore` gives us "server snapshot vs client
 * snapshot" (the same trick as `LocalDateTime`): the server renders the UTC wall
 * clock, React re-renders with the local value right after hydration, and the
 * hidden UTC field stays correct throughout.
 */

/** Nothing to subscribe to: the value only depends on the browser's time zone. */
const subscribe = () => () => {};

export function DateTimeField({
  id,
  name,
  utcName,
  label,
  hint,
  error,
  defaultValue,
  min,
}: {
  id: string;
  name: string;
  utcName: string;
  label: string;
  hint?: string;
  error?: string;
  defaultValue?: string | null;
  min?: string;
}) {
  // Set only once the member edits the field; until then the value is derived.
  const [edited, setEdited] = useState<string | null>(null);

  const renderedDefault = useSyncExternalStore(
    subscribe,
    () => (defaultValue ? toDateTimeLocalValue(defaultValue) : ""),
    () => (defaultValue ? toUtcDateTimeLocalValue(defaultValue) : ""),
  );

  const localValue = edited ?? renderedDefault;
  const invalid =
    edited !== null && (edited.length === 0 || Number.isNaN(new Date(edited).getTime()));

  // Before any edit the exact stored instant is preserved verbatim; after an
  // edit the browser converts the local wall clock back to UTC.
  const utcValue = invalid
    ? ""
    : edited !== null
      ? new Date(edited).toISOString()
      : defaultValue
        ? new Date(defaultValue).toISOString()
        : "";

  return (
    <Field
      htmlFor={id}
      label={label}
      hint={hint}
      error={error ?? (invalid ? "That is not a valid date and time." : undefined)}
    >
      <input
        id={id}
        name={name}
        type="datetime-local"
        value={localValue}
        min={min}
        required
        aria-invalid={Boolean(error) || invalid}
        aria-describedby={error || invalid ? `${id}-error` : undefined}
        onChange={(event) => setEdited(event.target.value)}
        className={cn(
          "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30",
          (error || invalid) && "border-red-400",
        )}
      />
      <input type="hidden" name={utcName} value={utcValue} />
      <p className="text-xs text-slate-500">
        Use your own time zone — we store the exact instant and show it to everyone in theirs.
      </p>
    </Field>
  );
}
