import "server-only";

import { cache } from "react";
import { getViewer, getViewerUserId } from "@/features/auth/queries";
import {
  profileCompleteness,
  profileSetupNudge,
  zodiacFromSign,
  type ProfileSetupNudge,
} from "@/features/profiles/rules";
import { isFriendshipStatus } from "@/features/friends/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/supabase/storage";
import type { ProfileDetailResult } from "@/features/profiles/types";
import type { FollowState, FriendshipState, ProfileDetail } from "@/types/domain";
import type { Tables } from "@/types/database.types";

/**
 * Profile reads.
 *
 * Everything runs through the member's RLS-scoped client, so a query here can
 * only ever return rows the signed-in member is allowed to see: the visibility
 * rules for profiles (public / unlisted / private, plus blocks) are enforced by
 * the database, not by these functions.
 *
 * `cache()` shares one lookup per request between the layout and the page.
 */

function mapProfileDetail(row: Tables<"v_profile_detail">, viewerId: string | null): ProfileDetail {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarUrl: avatarPublicUrl(row.avatar_path),
    bio: row.bio,
    interests: row.interests,
    collaborationGoals: row.collaboration_goals,
    city: row.city,
    visibility: row.profile_visibility,
    createdAt: row.created_at,
    isSelf: viewerId !== null && viewerId === row.id,
    // 0037. Only the admin-managed database approval can set this true.
    // Older deployments omit the view column and therefore never show a badge.
    isVerified: row.is_verified === true,
    // 0014. Absent on a database without the identity columns, where the view has
    // no such field at all: `select *` simply does not return it, so these are
    // undefined rather than null and the `?? null` is what keeps the type honest.
    occupation: row.occupation ?? null,
    country: row.country ?? null,
    // 0048: the view carries the derived sign, never the date.
    zodiac: zodiacFromSign(row.zodiac ?? null),
  };
}

/**
 * The viewer's own birth date for the account editor.
 *
 * `authenticated` has no SELECT privilege on `profiles.birth_date` (0048), so
 * this is the one read path: a definer function that returns `auth.uid()`'s own
 * value. A database without 0048 answers with an error, which is treated as "no
 * date stored" rather than as a failed page.
 */
export async function getViewerBirthDate(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("viewer_birth_date");

  if (error) {
    console.error("[profiles] failed to read the viewer's birth date:", error.message);
    return null;
  }

  return typeof data === "string" && data.length > 0 ? data : null;
}

/**
 * The viewer's own relationship to this profile.
 *
 * Lives here rather than in `features/follows/` because it is a column of the
 * same `v_profile_detail` row the page has already read — a second query would
 * re-read one view to answer a question the first read already carried.
 */
function mapFollowState(row: Tables<"v_profile_detail">): FollowState {
  return {
    isFollowedByViewer: row.is_followed_by_viewer,
    followerCount: row.follower_count,
    followingCount: row.following_count,
  };
}

/**
 * The viewer's own friendship with this profile.
 *
 * Same argument as the follow state above: it is a column of the row the page
 * has already read, so a second query would re-read one view to answer a
 * question the first read already carried. The status itself is computed by the
 * database (`public.friendship_status`, 0011), never here.
 */
function mapFriendshipState(row: Tables<"v_profile_detail">): FriendshipState {
  return {
    status: isFriendshipStatus(row.friendship_status) ? row.friendship_status : "none",
    friendCount: row.friend_count,
  };
}

async function loadProfileDetail(
  match: { column: "username" | "id"; value: string },
): Promise<ProfileDetailResult> {
  const viewerId = await getViewerUserId();
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase
    .from("v_profile_detail")
    .select("*")
    .eq(match.column, match.value)
    .maybeSingle();

  if (error) {
    console.error("[profiles] failed to load a profile:", error.message);
    return { status: "error" };
  }

  if (!data) return { status: "missing" };

  // `select *` returns whatever the view really holds. `avatar_path` is only there
  // once 0005 is applied, and the generated type cannot know that, so this is the
  // one place that reads the shape the database actually returned.
  const picturesAvailable = "avatar_path" in data;
  // Same question for 0009: without it the view has no follow columns at all, and
  // a zeroed count would be a claim the database cannot support.
  const followState = "follower_count" in data ? mapFollowState(data) : null;
  // And once more for 0011. An unrecognised status is treated as "none" — the
  // same thing the database's own helper answers for a pair it knows nothing
  // about — rather than as a status this build has no button for.
  const friendshipState = "friendship_status" in data ? mapFriendshipState(data) : null;

  return {
    status: "found",
    profile: mapProfileDetail(data, viewerId),
    picturesAvailable,
    followState,
    friendshipState,
  };
}

/**
 * One profile by username.
 *
 * A private profile, a blocked member and a username that does not exist all
 * look the same here — RLS simply returns no row — and the page turns that into
 * a single "not available" screen, so the response cannot be used to probe
 * which accounts exist.
 */
export const getProfileByUsername = cache(
  async (username: string): Promise<ProfileDetailResult> => {
    const normalised = username.trim().toLowerCase();
    if (!normalised) return { status: "missing" };
    return loadProfileDetail({ column: "username", value: normalised });
  },
);

/** The signed-in member's own profile detail. */
export const getOwnProfileDetail = cache(async (): Promise<ProfileDetailResult> => {
  const viewerId = await getViewerUserId();
  if (!viewerId) return { status: "missing" };
  return loadProfileDetail({ column: "id", value: viewerId });
});

/**
 * The setup nudge for the notification bell, or null when there is nothing to say.
 *
 * Reads the viewer and their own profile through the two request-cached
 * lookups, so the bell, the sidebar and the page still share one session read and
 * at most one profile read. A member who has finished onboarding costs one
 * property access on the already-loaded `profiles` row and no extra query at all;
 * the profile-detail read only happens for somebody who has not.
 */
export const getProfileSetupNudge = cache(async (): Promise<ProfileSetupNudge | null> => {
  const viewer = await getViewer();
  const profile = viewer.profile;

  // The top bar draws a bell only for a member whose profile row exists
  // (`toShellUser` returns null without one), so a missing row is not a question
  // this function can be asked — and the row is created by the sign-up trigger,
  // not by the interface.
  if (viewer.status !== "ready" || !profile) return null;

  const onboardingCompleted = Boolean(profile.onboarding_completed_at);
  // Answered from the already-loaded row, so a member who has finished costs no
  // query at all.
  if (onboardingCompleted) return null;

  // One read, and only for a member who has not finished. A read that fails is not
  // evidence that nothing has been filled in, so the card then states no number
  // rather than an invented "0 of 2" (`profileSetupNudge` takes null for that).
  const own = await getOwnProfileDetail();
  const completeness =
    own.status === "found"
      ? profileCompleteness({
          bio: own.profile.bio,
          interests: own.profile.interests,
        })
      : null;

  return profileSetupNudge({ onboardingCompleted, completeness });
});
