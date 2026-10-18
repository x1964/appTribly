import { pluralize } from "@/lib/utils";

/**
 * Following rules.
 *
 * Pure functions only: they decide what the interface says. Every authorization
 * decision is made again in the database — `follows_insert_own`,
 * `follows_delete_own` and the `is_following` / count helpers in
 * supabase/migrations/0009_follows.sql — so a tampered request cannot follow on
 * somebody else's behalf, follow a private profile, reach past a block, or
 * follow itself.
 */

/**
 * Whether a follow control is offered at all.
 *
 * Nothing stops a member from being the subject of their own page, and the
 * database refuses a self-follow outright (`follows_not_self`), so the button is
 * simply not drawn — a control that could only ever fail is not a control.
 */
export function canFollow(isSelf: boolean): boolean {
  return !isSelf;
}

/** The word on the button, in both states. */
export function followButtonLabel(isFollowing: boolean): string {
  return isFollowing ? "Following" : "Follow";
}

/** What the button says to a screen reader, which the visible word cannot. */
export function followButtonAccessibleLabel(isFollowing: boolean, displayName: string): string {
  return isFollowing
    ? `Stop following ${displayName}`
    : `Follow ${displayName} to see their posts in your Following view`;
}

/**
 * The two real counts, in one line: "12 followers · 3 following".
 *
 * Both numbers are counts of stored follow rows (`follower_count` and
 * `following_count` in 0009), so a member with no followers reads "0 followers"
 * rather than an empty space that might mean "not loaded".
 */
export function followCountsSummary(followerCount: number, followingCount: number): string {
  return `${followerCount} ${pluralize(followerCount, "follower")} · ${followingCount} following`;
}
