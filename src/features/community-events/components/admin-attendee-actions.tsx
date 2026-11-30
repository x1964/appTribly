"use client";

import { useState, useTransition } from "react";
import { Check, Copy, X } from "lucide-react";
import { setEventRegistrationStatusAction } from "../actions";
import {
  reminderLink,
  type CommunityEvent,
  type EventRegistration,
  type ReminderKind,
} from "../rules";

/**
 * Per-attendee admin controls: confirm/cancel the seat and open (or copy) the
 * two WhatsApp reminders. Links are plain `wa.me` URLs — nothing is sent
 * automatically.
 */
export function AdminAttendeeActions({
  registration,
  event,
}: {
  registration: EventRegistration;
  event: Pick<CommunityEvent, "title" | "startsAt" | "timezone" | "locationName">;
}) {
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState<ReminderKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: event.timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(event.startsAt));

  const links: Record<ReminderKind, string> = {
    day_before: reminderLink(
      "day_before",
      { name: registration.fullName, phone: registration.phone },
      { title: event.title, when, place: event.locationName },
      "ar",
    ),
    two_hours: reminderLink(
      "two_hours",
      { name: registration.fullName, phone: registration.phone },
      { title: event.title, when, place: event.locationName },
      "ar",
    ),
  };

  const toggle = () => {
    setError(null);
    startTransition(async () => {
      const result = await setEventRegistrationStatusAction(
        registration.id,
        registration.status === "confirmed" ? "cancelled" : "confirmed",
      );
      if (result.status === "error") setError(result.message ?? "Failed.");
    });
  };

  const copy = async (kind: ReminderKind) => {
    try {
      await navigator.clipboard.writeText(links[kind]);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard unavailable — the link stays selectable in the anchor.
    }
  };

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={links.day_before}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-brand-300 hover:text-brand-800"
        >
          Reminder · day before
        </a>
        <button
          type="button"
          onClick={() => copy("day_before")}
          aria-label="Copy day-before reminder link"
          className="inline-flex items-center rounded-md border border-slate-200 p-1 text-slate-500 hover:text-brand-700"
        >
          {copied === "day_before" ? <Check className="size-3" /> : <Copy className="size-3" />}
        </button>
        <a
          href={links.two_hours}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-brand-300 hover:text-brand-800"
        >
          Reminder · 2h before
        </a>
        <button
          type="button"
          onClick={() => copy("two_hours")}
          aria-label="Copy two-hour reminder link"
          className="inline-flex items-center rounded-md border border-slate-200 p-1 text-slate-500 hover:text-brand-700"
        >
          {copied === "two_hours" ? <Check className="size-3" /> : <Copy className="size-3" />}
        </button>
      </div>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 underline-offset-2 hover:text-red-700 hover:underline disabled:opacity-50"
      >
        {registration.status === "confirmed" ? <X className="size-3" /> : <Check className="size-3" />}
        {registration.status === "confirmed" ? "Cancel seat" : "Restore seat"}
      </button>
      {error ? <p className="text-[11px] text-red-700">{error}</p> : null}
    </div>
  );
}
