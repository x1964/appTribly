"use client";

import { useActionState, useState } from "react";
import { submitCommunityEventRsvp } from "../actions";
import { MEETUP_COPY, otherLang, type MeetupCopy } from "../copy";
import {
  eventWhenLabel,
  RSVP_MAX_INTERESTS,
  RSVP_MIN_INTERESTS,
  type CommunityEvent,
  type MeetupLang,
} from "../rules";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { InterestCatalog } from "@/components/shared/interest-catalog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * The guest RSVP form: name, WhatsApp number, up to five interests. It posts to
 * a Server Action; the database is the authority on duplicates and capacity.
 * On success the form is replaced by the confirmation — the same event details
 * the attendee needs (when, where) are already on the page above it.
 */
export function RsvpForm({
  event,
  lang,
  seatsLeft,
}: {
  event: CommunityEvent;
  lang: MeetupLang;
  seatsLeft: number | null;
}) {
  const copy: MeetupCopy = MEETUP_COPY[lang];
  const [state, formAction, pending] = useActionState(
    submitCommunityEventRsvp,
    IDLE_ACTION_STATE,
  );
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (value: string) =>
    setSelected((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : current.length < RSVP_MAX_INTERESTS
          ? [...current, value]
          : current,
    );
  const remove = (value: string) =>
    setSelected((current) => current.filter((item) => item !== value));

  if (state.status === "success") {
    return (
      <div className="rounded-2xl border border-brand-200 bg-brand-50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-brand-950">{copy.successTitle}</h2>
        <p className="mt-2 text-sm leading-6 text-brand-900">
          {copy.successBody(
            eventWhenLabel(event.startsAt, event.timezone, lang),
            lang === "ar" && event.locationNameAr ? event.locationNameAr : event.locationName,
          )}
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="slug" value={event.slug} />
      <input type="hidden" name="lang" value={lang} />
      {/*
        InterestCatalog renders real `name="interests"` checkboxes, so the
        selection submits with the form — no hidden mirrors needed.
      */}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="rsvp-name" className="text-sm font-semibold text-slate-800">
          {copy.nameLabel}
        </label>
        <input
          id="rsvp-name"
          name="full_name"
          type="text"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          placeholder={copy.namePlaceholder}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
        {state.fieldErrors?.full_name ? (
          <p className="text-xs font-medium text-red-700">{state.fieldErrors.full_name}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="rsvp-phone" className="text-sm font-semibold text-slate-800">
          {copy.phoneLabel}
        </label>
        <input
          id="rsvp-phone"
          name="phone"
          type="tel"
          required
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
          placeholder={copy.phonePlaceholder}
          className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-start text-base text-slate-900 transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
        <p className="text-xs leading-5 text-slate-500">{copy.phoneHint}</p>
        {state.fieldErrors?.phone ? (
          <p className="text-xs font-medium text-red-700">{state.fieldErrors.phone}</p>
        ) : null}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-slate-800">{copy.interestsLabel}</legend>
        <p className="text-xs leading-5 text-slate-500">{copy.interestsHint}</p>
        <InterestCatalog
          selected={selected}
          onToggle={toggle}
          onRemove={remove}
          max={RSVP_MAX_INTERESTS}
          min={RSVP_MIN_INTERESTS}
          locale={lang}
        />
        {state.fieldErrors?.interests ? (
          <p className="text-xs font-medium text-red-700">{state.fieldErrors.interests}</p>
        ) : null}
      </fieldset>

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}

      <Button type="submit" size="lg" disabled={pending || seatsLeft === 0} className="w-full">
        {pending ? copy.submittingLabel : copy.ctaAttend}
      </Button>
      {seatsLeft === 0 ? (
        <p className="text-center text-xs font-medium text-slate-500">{copy.seatsFull}</p>
      ) : null}
    </form>
  );
}

export function RsvpLangToggle({ slug, lang }: { slug: string; lang: MeetupLang }) {
  const next = otherLang(lang);
  const isArabic = lang === "ar";

  return (
    <a
      href={`/meetups/${slug}?lang=${next}`}
      className="group inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition-all hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800 hover:shadow-md"
      hrefLang={next}
    >
      <span className="text-base leading-none">
        {isArabic ? "🇬🇧" : "🇪🇬"}
      </span>
      <span className="font-semibold">
        {isArabic ? "English" : "العربية"}
      </span>
      <svg
        className="size-3 transition-transform group-hover:translate-x-0.5"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 5l7 7-7 7"
        />
      </svg>
    </a>
  );
}

/**
 * WhatsApp share for the event link. The URL is read at click time so the
 * shared text always carries the address the attendee is actually on.
 */
export function ShareEventButton({ label, text }: { label: string; text: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        const share = `${text}\n${window.location.href}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(share)}`, "_blank", "noopener");
      }}
      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:border-brand-300 hover:text-brand-800"
    >
      {label}
    </button>
  );
}
