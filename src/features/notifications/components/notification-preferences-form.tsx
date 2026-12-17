"use client";

import { useState, useTransition } from "react";
import { useI18n } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import {
  saveNotificationPreferencesAction,
} from "@/features/notifications/actions";
import type { NotificationPreferences } from "@/features/notifications/queries";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  { key: "meetupUpdates", label: "meetupUpdates", hint: "meetupUpdatesHint" },
  { key: "socialActivity", label: "socialActivity", hint: "socialActivityHint" },
  { key: "communityActivity", label: "communityActivity", hint: "communityActivityHint" },
  { key: "productUpdates", label: "productUpdates", hint: "productUpdatesHint" },
] as const;

type CategoryKey = (typeof CATEGORIES)[number]["key"];

/**
 * The four category switches on Settings → Notifications.
 *
 * State is local until Save: a switch that flipped but never reached the
 * database would be a lie the next page load corrects anyway, so nothing is
 * persisted optimistically. The server action upserts the member's own row —
 * `user_id` comes from the session, never from this form.
 */
export function NotificationPreferencesForm({
  initial,
}: {
  initial: NotificationPreferences;
}) {
  const { messages } = useI18n();
  const copy = messages.notificationSettings;
  const [values, setValues] = useState<NotificationPreferences>(initial);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, startTransition] = useTransition();

  function toggle(key: CategoryKey) {
    setValues((current) => ({ ...current, [key]: !current[key] }));
    setStatus("idle");
  }

  function save() {
    startTransition(async () => {
      const result = await saveNotificationPreferencesAction(values);
      setStatus(result.status === "success" ? "saved" : "error");
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="flex flex-col gap-3"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{copy.title}</legend>
        {CATEGORIES.map((category) => {
          const checked = values[category.key];
          const id = `notif-pref-${category.key}`;
          return (
            <label
              key={category.key}
              htmlFor={id}
              className={cn(
                "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors",
                checked
                  ? "border-brand-200 bg-brand-50/50"
                  : "border-slate-200 bg-white hover:border-slate-300",
              )}
            >
              <input
                id={id}
                type="checkbox"
                checked={checked}
                onChange={() => toggle(category.key)}
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-900">
                  {copy[category.label]}
                </span>
                <span className="mt-0.5 block text-sm text-slate-500">
                  {copy[category.hint]}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? copy.saving : copy.save}
        </Button>
        {status === "saved" ? (
          <p className="text-sm font-medium text-brand-800" role="status">
            {copy.saved}
          </p>
        ) : null}
        {status === "error" ? (
          <p className="text-sm font-medium text-red-600" role="alert">
            {copy.saveError}
          </p>
        ) : null}
      </div>
    </form>
  );
}
