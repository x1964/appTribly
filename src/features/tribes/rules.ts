/**
 * Tribe membership and moderation rules.
 *
 * Pure functions so the interface can hide an action the database would refuse,
 * and so the same decision can be unit tested without a database. The database
 * re-checks every one of them (RLS policies and SECURITY DEFINER functions):
 * these helpers decide what to *show*, never what is *allowed*.
 */

export type TribeRole = "owner" | "moderator" | "member";
export type MembershipStatus = "active" | "pending";

export function isTribeRole(value: string | null | undefined): value is TribeRole {
  return value === "owner" || value === "moderator" || value === "member";
}

export function isActiveMember(role: string | null, status: string | null): boolean {
  return status === "active" && isTribeRole(role);
}

export function isPendingRequest(role: string | null, status: string | null): boolean {
  return status === "pending" && role === "member";
}

/** Owner and moderators decide who gets in. */
export function canModerate(role: string | null | undefined): boolean {
  return role === "owner" || role === "moderator";
}

/** Only the owner changes roles or hands the tribe over. */
export function canManageRoles(role: string | null | undefined): boolean {
  return role === "owner";
}

/**
 * A moderator can remove members; only the owner can remove a moderator, and
 * nobody can remove the owner (ownership must be transferred first).
 */
export function canRemoveMember(
  viewerRole: string | null | undefined,
  targetRole: string | null | undefined,
): boolean {
  if (!isTribeRole(viewerRole) || !isTribeRole(targetRole)) return false;
  if (targetRole === "owner") return false;
  if (viewerRole === "owner") return true;
  return viewerRole === "moderator" && targetRole === "member";
}

/** Owners cannot walk away: the database requires a transfer first. */
export function canLeaveTribe(role: string | null | undefined): boolean {
  return role !== "owner";
}

export function canEditTribe(role: string | null | undefined): boolean {
  return role === "owner";
}

export type JoinOutcome = "join" | "request" | "already_active" | "already_pending";

/**
 * What pressing "Join" does for this viewer, given the tribe's visibility and
 * their current membership row (if any). This mirrors `tribe_memberships_insert_self`.
 */
export function joinOutcome(
  visibility: string,
  role: string | null,
  status: string | null,
): JoinOutcome {
  if (isActiveMember(role, status)) return "already_active";
  if (isPendingRequest(role, status)) return "already_pending";
  return visibility === "public" ? "join" : "request";
}

/** Active members first (owner, moderators, members), then pending requests. */
export function memberSortWeight(role: string, status: string): number {
  const roleWeight = role === "owner" ? 0 : role === "moderator" ? 1 : 2;
  return (status === "active" ? 0 : 10) + roleWeight;
}

/**
 * Turns a tribe name into a URL slug. Returns an empty string when nothing
 * usable is left, so the form shows the "address" error instead of saving a
 * slug the database would reject.
 */
export function slugifyTribeName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  return slug.length >= 3 ? slug : "";
}
