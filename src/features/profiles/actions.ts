"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ZodError } from "zod";
import { getViewer } from "@/features/auth/queries";
import { getOwnProfileDetail } from "@/features/profiles/queries";
import {
  AVATAR_MAX_LABEL,
  avatarObjectPath,
  profileCompleteness,
  shouldFinishOnboarding,
} from "@/features/profiles/rules";
import {
  accountProfileFormValues,
  accountProfileSchema,
  avatarFileSchema,
  interestsFormValues,
  interestsSchema,
  profileFormValues,
  profileSchema,
} from "@/features/profiles/schemas";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  successState,
  toUserMessage,
} from "@/lib/errors";
import { AVATAR_BUCKET } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ActionState } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * Profile Server Actions.
 *
 * The submitted payload never carries an identity: the profile that is written
 * is always the one belonging to the verified session (`viewer.userId`), and the
 * database enforces the same rule again through RLS. That is why there is no
 * "profile id" field anywhere in the form.
 */

function invalid(error: ZodError): ActionState {
  return {
    status: "error",
    message: "Please fix the highlighted fields.",
    fieldErrors: collectFieldErrors(error.issues),
  };
}

export async function saveProfileAction(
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

  // The username the member already owns: read from their own profile row (never
  // from the form), so an unchanged legacy username stays valid while a changed
  // one has to satisfy today's rule. See `usernameSchema`.
  const own = await getOwnProfileDetail();
  const storedUsername = own.status === "found" ? own.profile.username : null;

  const parsed = profileSchema(storedUsername).safeParse(profileFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  const input = parsed.data;
  const isOnboarding = formData.get("intent") === "onboarding";

  // Interests are deliberately *not* read from this form. They are edited on
  // their own (the interest card saves through `saveInterestsAction`), so this
  // action never writes that column — which is exactly what stops saving a name
  // or a bio from blanking a member's saved interests.
  if (isOnboarding) {
    const completeness = profileCompleteness({
      bio: input.bio,
      // Read from the member's own row, not the form: the interests were saved by
      // the step before this one.
      interests: own.status === "found" ? own.profile.interests : [],
    });

    if (!shouldFinishOnboarding(completeness)) {
      return errorState(
        `Almost there — still to do: ${completeness.missing.join(", ")}.`,
      );
    }
  }

  const supabase = await createSupabaseServerClient();

  // The settings fallback predates 0014 and therefore has no country field. In
  // that case the column must not be written at all — writing null would erase a
  // value the fallback cannot show — while a form that does show the field owns
  // the stored value (including clearing it).
  const countrySubmitted = formData.has("country");

  const record = {
    display_name: input.displayName,
    username: input.username,
    bio: input.bio,
    collaboration_goals: input.collaborationGoals,
    ...(countrySubmitted ? { country: input.country } : {}),
    city: input.city,
    profile_visibility: input.profileVisibility,
    ...(isOnboarding ? { onboarding_completed_at: new Date().toISOString() } : {}),
  };

  // Update first; if the profile row is missing (an account created before the
  // schema was applied), fall back to inserting it for the same user id.
  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update(record)
    .eq("id", viewer.userId)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return errorState(
      toUserMessage(updateError, "We could not save your profile. Please try again."),
    );
  }

  if (!updated) {
    const { error: insertError } = await supabase
      .from("profiles")
      .insert({ id: viewer.userId, ...record });

    if (insertError) {
      return errorState(
        toUserMessage(insertError, "We could not create your profile. Please try again."),
      );
    }
  }

  // A location appears on the profile card, discovery, connections and tribe
  // rosters, so the whole shell is revalidated rather than a list of paths that
  // would go stale when a new surface is added.
  revalidatePath("/", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/discover");
  revalidatePath("/onboarding");
  revalidatePath("/settings/profile");
  revalidatePath(profileHref(input.username));

  if (isOnboarding) {
    // Deliberately outside any try/catch: redirect() throws a control-flow
    // signal that Next.js has to see.
    redirect("/feed?notice=onboarding-complete");
  }

  return successState("Your profile is saved.");
}

/**
 * Save the account editor (/account/edit).
 *
 * This is the product's one profile editor, so it writes the identity fields,
 * the personal details, the location, the collaboration goals and the
 * visibility. It deliberately says nothing about the member's interests — those
 * have their own action, so saving a name can never blank a pick.
 *
 * The picture is not part of this submission: it has its own form and its own
 * action (`saveAvatarAction`), so a failed profile save cannot leave an uploaded
 * object behind and a picture upload does not wait for the rest of the page.
 */
export async function saveAccountProfileAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  if (!isSupabaseConfigured()) {
    return errorState(
      "Tribly is not connected to Supabase yet. Add your project credentials to .env.local (see docs/SETUP.md).",
    );
  }

  const viewer = await getViewer();
  if (viewer.status !== "ready" || !viewer.userId || !viewer.profile) {
    return errorState("Your session has expired. Sign in again and retry.");
  }

  const today = new Date().toISOString().slice(0, 10);
  const parsed = accountProfileSchema({
    currentUsername: viewer.profile.username,
    today,
  }).safeParse(accountProfileFormValues(formData));

  if (!parsed.success) return invalid(parsed.error);

  const input = parsed.data;
  const supabase = await createSupabaseServerClient();

  const record = {
    display_name: input.displayName,
    username: input.username,
    bio: input.bio,
    occupation: input.occupation,
    birth_date: input.birthDate,
    gender: input.gender,
    country: input.country,
    city: input.city,
    collaboration_goals: input.collaborationGoals,
    profile_visibility: input.profileVisibility,
  };

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update(record)
    .eq("id", viewer.userId)
    .select("id")
    .maybeSingle();

  if (updateError) {
    return errorState(
      toUserMessage(updateError, "We could not save your profile. Please try again."),
      updateError.code === "23505" && updateError.message.includes("username")
        ? { username: "That username is already taken." }
        : undefined,
    );
  }

  if (!updated) {
    // The auth trigger creates the row, so this is only reachable on a database
    // that was initialised before the trigger existed. Create it for the same
    // verified user id rather than leaving the member stuck.
    const { error: insertError } = await supabase
      .from("profiles")
      .insert({ id: viewer.userId, ...record });

    if (insertError) {
      return errorState(
        toUserMessage(insertError, "We could not create your profile. Please try again."),
      );
    }
  }

  // Same scope as the other profile save: the canonical location is read by the
  // profile page, discovery, connections and tribe rosters.
  revalidatePath("/", "layout");
  revalidatePath("/account/edit");
  revalidatePath("/dashboard");
  revalidatePath("/discover");
  revalidatePath("/settings/profile");
  revalidatePath(profileHref(input.username));
  if (viewer.profile.username !== input.username) {
    revalidatePath(profileHref(viewer.profile.username));
  }

  return successState("Your profile is saved.");
}

/**
 * Save the onboarding interest step.
 *
 * The first thing a new member is asked is what they love, and this action writes
 * exactly one column — `profiles.interests` — for the verified session. It is
 * deliberately separate from {@link saveProfileAction}: writing only the interests
 * means the step cannot blank a bio or a username that has not been filled in
 * yet, and the member can come back to the rest of onboarding without losing
 * their picks. The identity is never taken from the payload; the row updated is
 * always the caller's own.
 */
export async function saveInterestsAction(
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

  const parsed = interestsSchema().safeParse(interestsFormValues(formData));
  if (!parsed.success) return invalid(parsed.error);

  // Onboarding and the profile editor share this action (and so share the one
  // write to `profiles.interests`); only the confirmation wording differs.
  const fromOnboarding = formData.get("intent") !== "profile";

  const supabase = await createSupabaseServerClient();
  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ interests: parsed.data.interests })
    .eq("id", viewer.userId)
    .select("id")
    .maybeSingle();

  if (error) {
    return errorState(
      toUserMessage(error, "We could not save your interests. Please try again."),
    );
  }

  if (!updated) {
    // The auth trigger creates the row, so this is only reachable on a database
    // initialised before it. The interests step cannot create a profile on its
    // own — it has no name or username — so it asks for the next step instead.
    return errorState("Finish the rest of your profile first, then pick your interests.");
  }

  revalidatePath("/onboarding");
  revalidatePath("/discover");
  revalidatePath("/account/edit");
  revalidatePath("/settings/profile");
  if (viewer.profile?.username) revalidatePath(profileHref(viewer.profile.username));

  return successState(
    fromOnboarding
      ? "Nice — now finish your profile so people can find you."
      : "Your interests are saved.",
  );
}

/* ---------------------------------------------------------------------------
 * Profile pictures
 * ------------------------------------------------------------------------ */

/**
 * A random, URL-safe segment for the object key.
 *
 * The uuid already avoids collisions; dropping the dashes keeps the key inside
 * the character class the database constraint allows, so a path can never be
 * rejected for a reason this function could have prevented.
 */
function avatarToken(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

/**
 * Storage reports its own status codes rather than Postgres SQLSTATEs, so the
 * shared `toUserMessage` mapping does not cover the failures a member can
 * actually cause.
 */
function storageErrorState(error: { message?: string; statusCode?: string }): ActionState {
  if (error.statusCode === "413") {
    return errorState(`That picture is larger than ${AVATAR_MAX_LABEL}. Try a smaller one.`);
  }
  if (error.statusCode === "403" || error.statusCode === "401") {
    return errorState("Storage refused the upload. Sign in again and retry.");
  }
  if (error.statusCode === "404") {
    // Storage answers 404 both for a missing bucket and for a missing object. The
    // object here is one this action just named, so it cannot be the missing one:
    // 404 means the `avatars` bucket does not exist, which means 0005 has not been
    // applied. Saying so beats "please try again" for a request that never will.
    return errorState(
      "Profile pictures are not switched on for this database yet — apply supabase/migrations/0005_profile_avatars.sql, then try again.",
    );
  }
  return errorState(toUserMessage(error, "We could not upload your picture. Please try again."));
}

/**
 * The picture is drawn in the shell on every page and beside the member's name
 * nearly everywhere else, so the honest scope is the whole product rather than a
 * list of paths that would go stale the moment a page is added.
 */
function revalidateAvatar(): void {
  revalidatePath("/", "layout");
}

/**
 * Save or clear the signed-in member's profile picture.
 *
 * One action with an `intent`, like the profile form itself: replacing a picture
 * and removing one end in the same place — one form state, one message, one
 * revalidation — and the editor can therefore own a single feedback area instead
 * of two that can disagree.
 *
 * Saving order matters and is the whole design: the object is written first, then
 * the row is repointed, then the previous object is deleted. A failure at any step
 * leaves the member with a picture they can still see — never a row pointing at an
 * object that does not exist, and never a stale picture at a URL that was reused.
 *
 * The identity is never taken from the payload: the folder comes from
 * `viewer.userId`, Storage only accepts writes inside the caller's own folder, and
 * the database repeats the check through `profiles_avatar_path_owned_folder`.
 */
export async function saveAvatarAction(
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

  if (formData.get("intent") === "remove") {
    return removePicture(viewer.userId);
  }

  const file = formData.get("avatar");
  if (!(file instanceof File)) {
    return fieldErrorState({ avatar: "Choose a picture to upload." });
  }

  // An empty file input still submits a zero-byte entry, so "nothing chosen" and
  // "an empty file" arrive the same way. Both mean the same thing to the member.
  if (file.size === 0) {
    return fieldErrorState({ avatar: "Choose a picture to upload." });
  }

  const parsed = avatarFileSchema.safeParse({ size: file.size, type: file.type });
  if (!parsed.success) return invalid(parsed.error);

  const path = avatarObjectPath(viewer.userId, avatarToken(), parsed.data.type);
  if (!path) {
    return fieldErrorState({ avatar: "Pictures must be a JPEG, PNG or WebP image." });
  }

  const supabase = await createSupabaseServerClient();

  // Read where the row points now: once it is repointed, nothing remembers the
  // previous key and the old object could never be cleaned up.
  const { data: current, error: readError } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", viewer.userId)
    .maybeSingle();

  if (readError) {
    return errorState(
      toUserMessage(readError, "We could not save your picture. Please try again."),
    );
  }

  const { error: uploadError } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, {
    contentType: parsed.data.type,
    // The key changes on every upload, so the object at it never does.
    cacheControl: "31536000",
    upsert: false,
  });

  if (uploadError) return storageErrorState(uploadError);

  const { data: written, error: writeError } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", viewer.userId)
    .select("id")
    .maybeSingle();

  if (writeError) {
    // The row still points at the old picture, so this object is unreachable.
    // Remove it instead of leaving an orphan in the bucket.
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    return errorState(
      toUserMessage(writeError, "We could not save your picture. Please try again."),
    );
  }

  if (!written) {
    // No profile row yet (an account created before the schema was applied).
    // There is nowhere to record the key, so the upload is undone.
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    return errorState("Save your profile details first, then add a picture.");
  }

  const previous = current?.avatar_path ?? null;
  if (previous && previous !== path) {
    // Best effort. A leftover object is invisible — nothing links to it — so this
    // is not worth failing a request that has already succeeded.
    await supabase.storage.from(AVATAR_BUCKET).remove([previous]);
  }

  revalidateAvatar();
  return successState("Your picture is saved.");
}

/**
 * Clear the member's picture (the `intent: "remove"` branch above).
 *
 * The row is cleared first and the object is deleted afterwards: if the delete
 * fails the member still has no picture, which is what they asked for, and the
 * leftover file is unreachable from the product.
 */
async function removePicture(userId: string): Promise<ActionState> {
  const supabase = await createSupabaseServerClient();

  const { data: current, error: readError } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();

  if (readError) {
    return errorState(
      toUserMessage(readError, "We could not remove your picture. Please try again."),
    );
  }

  const path = current?.avatar_path ?? null;
  if (!path) return successState("You do not have a picture to remove.");

  const { error: writeError } = await supabase
    .from("profiles")
    .update({ avatar_path: null })
    .eq("id", userId);

  if (writeError) {
    return errorState(
      toUserMessage(writeError, "We could not remove your picture. Please try again."),
    );
  }

  await supabase.storage.from(AVATAR_BUCKET).remove([path]);

  revalidateAvatar();
  return successState("Your picture is removed. Your initials are back.");
}
