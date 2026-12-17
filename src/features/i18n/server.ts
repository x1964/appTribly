import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { getViewer } from "@/features/auth/queries";
import {
  DEFAULT_LOCALE,
  isLocale,
  LOCALE_COOKIE,
  type Locale,
} from "@/lib/i18n";

/**
 * The interface language for this request.
 *
 * Order: the member's saved `profiles.locale` (the durable choice, so a new
 * device speaks the same language), then the `tribly_locale` cookie (the
 * signed-out hint and the value the pre-paint boot script reads), then
 * English. `getViewer()` is request-cached, so resolving the locale costs the
 * shell nothing it was not already paying for.
 *
 * Reads request state, so callers must render inside a `<Suspense>` boundary —
 * the same rule every other session read in this codebase follows.
 */
export const resolveLocale = cache(async (): Promise<Locale> => {
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;

  const viewer = await getViewer();
  const profileLocale = viewer.profile?.locale;

  if (isLocale(profileLocale)) return profileLocale;
  if (isLocale(cookieLocale)) return cookieLocale;
  return DEFAULT_LOCALE;
});
