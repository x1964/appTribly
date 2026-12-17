"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/auth/queries";
import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { errorState, successState } from "@/lib/errors";
import { isLocale, LOCALE_COOKIE } from "@/lib/i18n";
import type { ActionState } from "@/types/domain";

/**
 * Persists the interface language.
 *
 * Two writes, one choice: the `tribly_locale` cookie is what the pre-paint boot
 * script and signed-out pages read (it must stay readable by the browser, so
 * it is deliberately not httpOnly), and `profiles.locale` is the durable copy a
 * signed-in member carries to their other devices. The profile write is a
 * single-row update of the caller's own row — RLS decides whether it lands,
 * and the cookie is set either way so the switch feels instant.
 */
export async function setLocaleAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const locale = formData.get("locale");
  if (!isLocale(locale)) {
    return errorState("Pick a language.");
  }

  const cookieStore = await cookies();
  cookieStore.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  const viewer = await getViewer();
  if (viewer.userId && isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({ locale })
      .eq("id", viewer.userId);
    if (error) {
      // The cookie already took effect; a failed profile write only means the
      // choice will not follow the member to another device. Say so honestly.
      return errorState(
        "Language saved on this device, but could not be saved to your profile.",
      );
    }
  }

  revalidatePath("/", "layout");
  return successState("Language updated.");
}
