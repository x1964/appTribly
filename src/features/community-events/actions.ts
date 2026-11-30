"use server";

import { revalidatePath } from "next/cache";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import { isEgyptianPhone, RSVP_MAX_INTERESTS } from "./rules";
import { eventSlugSchema, rsvpSchema } from "./schemas";
import { MEETUP_COPY } from "./copy";
import type { MeetupLang } from "./rules";
import { allowAttempt } from "@/lib/rate-limit";
import { errorState, successState } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";

/**
 * Public RSVP Server Actions.
 *
 * These run without a member session — that is the point of the funnel — so
 * every rule that matters lives in the database (`register_for_community_event`
 * locks the event row, enforces capacity, dedupes the normalised phone and
 * checks the interest catalogue). The action only shapes input, rate-limits
 * the endpoint and translates the stable error names into the page's language.
 */

const RSVP_LIMIT = { limit: 20, windowMs: 10 * 60 * 1000 };

const FIELD_ERROR_COPY: Record<
  MeetupLang,
  Record<string, { message: string; field: string }>
> = {
  ar: {
    EVENT_UNAVAILABLE: { message: "الفعالية دي مش متاحة للتسجيل دلوقتي.", field: "form" },
    NAME_INVALID: { message: "اكتب اسمك بالكامل من حرفين على الأقل.", field: "full_name" },
    PHONE_INVALID: {
      message: "رقم الواتساب مش صحيح — لازم يكون رقم موبايل مصري زي 01xxxxxxxxx.",
      field: "phone",
    },
    INTERESTS_INVALID: {
      message: `اختار من 1 لـ ${RSVP_MAX_INTERESTS} اهتمامات من القايمة.`,
      field: "interests",
    },
    EVENT_FULL: { message: "للأسف المقاعد خلصت. تابع Tribly للإعلان الجاي.", field: "form" },
    ALREADY_REGISTERED: {
      message: "الرقم ده مسجل بالفعل في الفعالية دي.",
      field: "phone",
    },
  },
  en: {
    EVENT_UNAVAILABLE: { message: "This event is not open for registration.", field: "form" },
    NAME_INVALID: { message: "Enter your full name (at least 2 characters).", field: "full_name" },
    PHONE_INVALID: {
      message: "That WhatsApp number is not valid — use an Egyptian mobile like 01xxxxxxxxx.",
      field: "phone",
    },
    INTERESTS_INVALID: {
      message: `Pick between 1 and ${RSVP_MAX_INTERESTS} interests from the list.`,
      field: "interests",
    },
    EVENT_FULL: { message: "Sorry, all seats are taken. Follow Tribly for the next one.", field: "form" },
    ALREADY_REGISTERED: {
      message: "This number is already registered for this event.",
      field: "phone",
    },
  },
};

function langOf(formData: FormData): MeetupLang {
  const raw = formData.get("lang");
  return raw === "en" ? "en" : "ar";
}

function namedErrorName(message: string | null | undefined): string | null {
  if (!message) return null;
  for (const name of Object.keys(FIELD_ERROR_COPY.ar)) {
    if (message.includes(name)) return name;
  }
  return null;
}

function invalid(error: ZodError, lang: MeetupLang): ActionState {
  const copy = MEETUP_COPY[lang];
  const strings = FIELD_ERROR_COPY[lang];
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".") || "form";
    if (fieldErrors[key]) continue;
    if (key === "full_name") fieldErrors[key] = strings.NAME_INVALID.message;
    else if (key === "phone") fieldErrors[key] = strings.PHONE_INVALID.message;
    else if (key === "interests") fieldErrors[key] = strings.INTERESTS_INVALID.message;
    else fieldErrors[key] = copy.errorGeneric;
  }
  return { status: "error", message: copy.errorGeneric, fieldErrors };
}

export async function submitCommunityEventRsvp(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const lang = langOf(formData);
  const copy = MEETUP_COPY[lang];

  if (!isSupabaseConfigured()) {
    return errorState(copy.errorGeneric);
  }

  const slug = eventSlugSchema.safeParse(formData.get("slug"));
  if (!slug.success) return errorState(copy.notFoundTitle);

  // Coarse flood guard; the unique (event_id, phone) index is the real rule.
  if (!allowAttempt(`rsvp:${slug.data}`, RSVP_LIMIT)) {
    return errorState(
      lang === "ar"
        ? "محاولات كتير ورا بعض — استنى شوية وجرّب تاني."
        : "Too many attempts. Wait a moment and try again.",
    );
  }

  const interests = formData.getAll("interests").map(String);
  const parsed = rsvpSchema.safeParse({
    full_name: formData.get("full_name"),
    phone: formData.get("phone"),
    interests,
  });
  if (!parsed.success) return invalid(parsed.error, lang);

  // Fail fast on the phone shape so a typo does not become a database round
  // trip; the database normalises and re-validates authoritatively.
  if (!isEgyptianPhone(parsed.data.phone)) {
    return {
      status: "error",
      message: copy.errorGeneric,
      fieldErrors: { phone: FIELD_ERROR_COPY[lang].PHONE_INVALID.message },
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("register_for_community_event", {
    p_slug: slug.data,
    p_full_name: parsed.data.full_name,
    p_phone: parsed.data.phone,
    p_interests: parsed.data.interests,
  });

  if (error) {
    const name = namedErrorName(error.message);
    if (name) {
      const entry = FIELD_ERROR_COPY[lang][name]!;
      return {
        status: "error",
        message: entry.message,
        fieldErrors: entry.field === "form" ? undefined : { [entry.field]: entry.message },
      };
    }
    return errorState(copy.errorGeneric);
  }

  return successState(copy.successTitle);
}

/** One page view per call; the client component fires it once per session. */
export async function recordCommunityEventView(slug: string): Promise<void> {
  const parsed = eventSlugSchema.safeParse(slug);
  if (!parsed.success || !isSupabaseConfigured()) return;
  const supabase = await createSupabaseServerClient();
  await supabase.rpc("record_community_event_view", { p_slug: parsed.data });
}

// ---------------------------------------------------------------------------
// Admin actions
// ---------------------------------------------------------------------------

async function requireAdminAction(): Promise<ActionState | null> {
  const viewer = await getViewer();
  if (viewer.status !== "ready") {
    return errorState("Please sign in again and retry.");
  }
  const supabase = await createSupabaseServerClient();
  const { data: isAdmin, error } = await supabase.rpc("is_platform_admin");
  if (error || isAdmin !== true) {
    return errorState("Only a platform administrator can do that.");
  }
  return null;
}

export async function updateCommunityEventAction(
  eventId: string,
  capacity: number,
  status: string,
): Promise<ActionState> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_update_community_event", {
    p_event_id: eventId,
    p_capacity: capacity,
    p_status: status,
  });
  if (error) return errorState(error.message ?? "Could not update the event.");

  revalidatePath("/admin/events");
  revalidatePath("/meetups");
  revalidatePath("/meetups/[slug]", "page");
  return successState("Event updated.");
}

export async function setEventRegistrationStatusAction(
  registrationId: string,
  status: string,
): Promise<ActionState> {
  const denied = await requireAdminAction();
  if (denied) return denied;

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("admin_set_event_registration_status", {
    p_registration_id: registrationId,
    p_status: status,
  });
  if (error) return errorState(error.message ?? "Could not update the registration.");

  revalidatePath("/admin/events");
  return successState("Registration updated.");
}
