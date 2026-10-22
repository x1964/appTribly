"use server";

import { revalidatePath } from "next/cache";
import { getViewer } from "@/features/auth/queries";
import { FAVORITE_RULES } from "@/features/favorites/rules";
import {
  favoritesFormValues,
  favoritesSubmissionSchema,
} from "@/features/favorites/schemas";
import { getOwnProfileDetail } from "@/features/profiles/queries";
import { collectFieldErrors, errorState, successState, toUserMessage } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * Save one of the signed-in member's favourite lists.
 *
 * The submitted payload never carries an identity: the list that is written
 * belongs to the verified session (`viewer.userId`), and `set_profile_favorites`
 * derives the same member again from `auth.uid()`. That is why there is no
 * profile id anywhere in the form.
 *
 * One action for four kinds, because the four lists differ only in the fields
 * an entry has — and that difference is `favoritesSubmissionSchema`'s, not this
 * function's. It replaces the whole list, so an entry the member removed is
 * gone rather than left behind, and the delete and the insert happen together
 * inside the function.
 */
export async function saveFavoritesAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState(
      "Tribly is not connected to Supabase yet. Add your project credentials to .env.local (see docs/SETUP.md).",
    );
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId) {
    return errorState("Your session has expired. Sign in again and retry.");
  }

  const parsed = favoritesSubmissionSchema.safeParse(favoritesFormValues(formData));
  if (!parsed.success) {
    return {
      status: "error",
      message: "Please fix the highlighted fields.",
      fieldErrors: collectFieldErrors(parsed.error.issues),
    };
  }

  const { kind, items } = parsed.data;
  const supabase = await createSupabaseServerClient();

  const { error } = await supabase.rpc("set_profile_favorites", {
    p_kind: kind,
    // The row's own keys, snake_cased to the column names the function reads
    // with `jsonb_to_recordset`. Every key is always present: a missing one and
    // a null are the same thing to the database, and the table's shape
    // constraint is what decides whether this kind was allowed to send it.
    p_items: items.map((item) => ({
      position: item.position,
      title: item.title,
      credit: "credit" in item ? item.credit : null,
      year: "year" in item ? item.year : null,
      end_year: "endYear" in item ? item.endYear : null,
    })),
  });

  if (error) {
    return errorState(
      toUserMessage(error, "We could not save your list. Please try again."),
    );
  }

  // The card lives on the member's own profile, and the reader of it may be
  // somebody else — so the path is the profile's, not a settings page's.
  const own = await getOwnProfileDetail();
  if (own.status === "found") revalidatePath(profileHref(own.profile.username));

  const rules = FAVORITE_RULES[kind];
  return successState(items.length === 0 ? rules.clearedMessage : rules.savedMessage);
}
