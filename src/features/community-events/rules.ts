import { INTEREST_OPTIONS } from "@/lib/constants";

/**
 * Pure rules for public community events and their RSVP registrations.
 *
 * Everything here is deliberately free of I/O so the phone normalisation, the
 * WhatsApp link shape and the reminder wording are unit-testable. The database
 * re-checks the same rules inside `register_for_community_event` — these
 * functions exist so the form can fail fast and the admin screen can render
 * links without a round trip.
 */

export type CommunityEventStatus = "draft" | "published" | "cancelled" | "completed";

export type CommunityEvent = {
  id: string;
  slug: string;
  title: string;
  titleAr: string | null;
  description: string | null;
  descriptionAr: string | null;
  /** ISO instant. */
  startsAt: string;
  timezone: string;
  locationName: string;
  locationNameAr: string | null;
  locationDetail: string | null;
  capacity: number;
  status: CommunityEventStatus;
};

export type EventRegistration = {
  id: string;
  fullName: string;
  /** Normalised digits-only Egyptian mobile (201XXXXXXXXXX). */
  phone: string;
  interests: string[];
  status: "confirmed" | "cancelled";
  registeredAt: string;
};

export type MeetupLang = "ar" | "en";

// ---------------------------------------------------------------------------
// Phone numbers
// ---------------------------------------------------------------------------

const EGYPTIAN_MOBILE = /^20(10|11|12|15)[0-9]{8}$/;

/**
 * Normalises an Egyptian WhatsApp number to digits-only international form
 * (`201XXXXXXXXXX`), mirroring `normalize_event_phone` in migration 0056.
 * Returns null when the input is not an Egyptian mobile number.
 */
export function normalizeEgyptianPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.replace(/[^0-9]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^01[0-9]{9}$/.test(digits)) digits = `20${digits.slice(1)}`;
  return EGYPTIAN_MOBILE.test(digits) ? digits : null;
}

/** True when the raw input already normalises to a valid Egyptian mobile. */
export function isEgyptianPhone(input: string | null | undefined): boolean {
  return normalizeEgyptianPhone(input) !== null;
}

// ---------------------------------------------------------------------------
// WhatsApp links and reminders
// ---------------------------------------------------------------------------

export type ReminderKind = "day_before" | "two_hours";

/**
 * Builds a `wa.me` link. The message is percent-encoded by `URLSearchParams`
 * so Arabic text survives intact.
 */
export function whatsappLink(phoneDigits: string, message: string): string {
  const params = new URLSearchParams({ text: message });
  return `https://wa.me/${phoneDigits}?${params.toString()}`;
}

const REMINDER_COPY: Record<
  MeetupLang,
  Record<
    ReminderKind,
    (input: { name: string; event: { title: string; when: string; place: string } }) => string
  >
> = {
  ar: {
    day_before: ({ name: n, event }) =>
      `أهلاً ${n} ❤️ بنفكرك بميعاد طلعة ${event.title} في ${event.place} يوم ${event.when}. مستنيينك!`,
    two_hours: ({ name: n, event }) =>
      `أهلاً ${n} 👋 طلعة ${event.title} بعد ساعتين في ${event.place}. الميعاد: ${event.when}. مستنيينك!`,
  },
  en: {
    day_before: ({ name: n, event }) =>
      `Hi ${n} ❤️ just a reminder about ${event.title} in ${event.place} on ${event.when}. See you there!`,
    two_hours: ({ name: n, event }) =>
      `Hi ${n} 👋 ${event.title} starts in two hours in ${event.place}. Details: ${event.when}. See you there!`,
  },
};

/**
 * The pre-filled reminder text. `when` is the already-formatted local date and
 * time, `place` the venue — both passed in so this function never touches a
 * clock or a locale itself.
 */
export function reminderMessage(
  kind: ReminderKind,
  attendeeName: string,
  event: { title: string; when: string; place: string },
  lang: MeetupLang = "ar",
): string {
  const name = attendeeName.trim().split(/\s+/)[0] || attendeeName.trim();
  return REMINDER_COPY[lang][kind]({ name, event });
}

export function reminderLink(
  kind: ReminderKind,
  attendee: { name: string; phone: string },
  event: { title: string; when: string; place: string },
  lang: MeetupLang = "ar",
): string {
  return whatsappLink(attendee.phone, reminderMessage(kind, attendee.name, event, lang));
}

// ---------------------------------------------------------------------------
// Dates and seats
// ---------------------------------------------------------------------------

const DATE_FORMAT: Record<MeetupLang, Intl.DateTimeFormatOptions> = {
  ar: {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  },
  en: {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  },
};

const ARABIC_LOCALE = "ar-EG-u-nu-latn";
const ENGLISH_LOCALE = "en-GB";

/**
 * The event moment in the event's own timezone, formatted for the page. Latin
 * digits inside Arabic (`nu-latn`) keep phone numbers, dates and times
 * copy-pasteable for an Egyptian audience that mixes both scripts.
 */
export function eventWhenLabel(
  startsAt: string,
  timezone: string,
  lang: MeetupLang,
): string {
  const instant = new Date(startsAt);
  if (Number.isNaN(instant.getTime())) return startsAt;
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? ARABIC_LOCALE : ENGLISH_LOCALE, {
      ...DATE_FORMAT[lang],
      timeZone: timezone || "Africa/Cairo",
    }).format(instant);
  } catch {
    return instant.toISOString();
  }
}

/** Short zone name for the event, e.g. "EET" or "GMT+2". */
export function eventZoneLabel(timezone: string, startsAt: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: timezone || "Africa/Cairo",
      timeZoneName: "short",
    }).formatToParts(new Date(startsAt));
    return parts.find((part) => part.type === "timeZoneName")?.value ?? null;
  } catch {
    return null;
  }
}

/** Confirmed seats still available; never negative. */
export function seatsLeft(confirmed: number, capacity: number): number {
  return Math.max(0, capacity - confirmed);
}

/**
 * The honest seat line for the public page: a real count when the read
 * succeeded, `null` when it did not (the caller renders nothing rather than a
 * guessed number).
 */
export function seatsLabelFor(confirmed: number | null, capacity: number): string | null {
  if (confirmed === null) return null;
  const left = seatsLeft(confirmed, capacity);
  return left === 0 ? "full" : `${left}`;
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

/** RSVP conversion as a whole percentage; null when there were no views. */
export function conversionPercent(views: number, registrations: number): number | null {
  if (views <= 0) return null;
  return Math.round((registrations / views) * 1000) / 10;
}

// ---------------------------------------------------------------------------
// Interests
// ---------------------------------------------------------------------------

export const RSVP_MAX_INTERESTS = 5;
export const RSVP_MIN_INTERESTS = 1;

const INTEREST_LABEL = new Map<string, string>(
  INTEREST_OPTIONS.map((option) => [option.value, option.label]),
);

/** Display label for a stored interest value; unknown values are humanised. */
export function interestDisplayLabel(value: string): string {
  return INTEREST_LABEL.get(value) ?? value.replace(/_/g, " ");
}

/**
 * Aggregates registration interests into `{ value, count }` rows, most popular
 * first — the "most popular interests" the admin dashboard asks for.
 */
export function popularInterests(
  registrations: ReadonlyArray<{ interests: string[] }>,
  limit = 10,
): { value: string; label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const registration of registrations) {
    for (const value of registration.interests) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, label: interestDisplayLabel(value), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

function csvCell(value: string): string {
  // Quote every cell and double embedded quotes — attendee names are free text.
  return `"${value.replace(/"/g, '""')}"`;
}

/**
 * The attendee export. Columns are exactly what the admin needs to contact
 * people on WhatsApp; nothing else is stored, so nothing else is exported.
 */
export function registrationsCsv(
  registrations: ReadonlyArray<EventRegistration>,
  event: Pick<CommunityEvent, "title" | "startsAt">,
): string {
  const header = ["name", "whatsapp", "interests", "status", "registered_at"];
  const lines = registrations.map((registration) =>
    [
      registration.fullName,
      registration.phone,
      registration.interests.map(interestDisplayLabel).join("; "),
      registration.status,
      registration.registeredAt,
    ]
      .map(csvCell)
      .join(","),
  );
  return [
    `# ${event.title} — ${event.startsAt}`,
    header.map(csvCell).join(","),
    ...lines,
  ].join("\r\n");
}
