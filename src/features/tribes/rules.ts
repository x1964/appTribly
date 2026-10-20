import type { TribeSummary } from "@/types/domain";

/**
 * Community membership and moderation rules.
 *
 * Pure functions so the interface can hide an action the database would refuse,
 * and so the same decision can be unit tested without a database. The database
 * re-checks every one of them (RLS policies and SECURITY DEFINER functions):
 * these helpers decide what to *show*, never what is *allowed*.
 */

export type TribeRole = "owner" | "moderator" | "member";
export type MembershipStatus = "active" | "pending" | "invited";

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

/** Active members first (owner, moderators, members), then pending requests. */
export function memberSortWeight(role: string, status: string): number {
  const roleWeight = role === "owner" ? 0 : role === "moderator" ? 1 : 2;
  return (status === "active" ? 0 : 10) + roleWeight;
}

// ---------------------------------------------------------------------------
// Visibility and invitations
// ---------------------------------------------------------------------------

/** Visibility values the product knows. Mirrors `tribes_visibility_valid`. */
export function isTribeVisibility(value: string | null | undefined): boolean {
  return value === "public" || value === "private" || value === "invite_only";
}

/** A tribe that only a moderator can let somebody into. */
export function isInviteOnly(visibility: string | null | undefined): boolean {
  return visibility === "invite_only";
}

export function isInvitedMember(role: string | null, status: string | null): boolean {
  return status === "invited" && role === "member";
}

/**
 * A tribe has four ways in, and the difference is what the *member* does: they
 * are already in, they join, they ask, or a moderator invites them.
 */
export type JoinOutcome =
  | "join"
  | "request"
  | "already_active"
  | "already_pending"
  | "invited"
  | "invitation_required";

/**
 * What pressing "Join" does for this viewer, given the tribe's visibility and
 * their current membership row (if any). This mirrors
 * `tribe_memberships_insert_self`, which accepts a self-service row for a public
 * tribe only, and a request for a private one.
 */
export function joinOutcome(
  visibility: string,
  role: string | null,
  status: string | null,
): JoinOutcome {
  if (isActiveMember(role, status)) return "already_active";
  if (isPendingRequest(role, status)) return "already_pending";
  if (isInvitedMember(role, status)) return "invited";
  if (visibility === "public") return "join";
  if (visibility === "invite_only") return "invitation_required";
  return "request";
}

/** Who may send invitations: the owner and the moderators. */
export function canInvite(role: string | null | undefined): boolean {
  return canModerate(role);
}

// ---------------------------------------------------------------------------
// Workspace tabs
// ---------------------------------------------------------------------------

export type TribeTabId = "overview" | "chat" | "members" | "projects" | "tasks" | "settings";

export type TribeTab = { id: TribeTabId; label: string; href: string };

/**
 * The tabs a viewer may use, in order. Members get the workspace; the owner gets
 * the settings tab. The database decides what each of those pages may read — this
 * only decides what is worth showing.
 */
export function tribeTabs(
  slug: string,
  viewerRole: string | null,
  viewerStatus: string | null,
): TribeTab[] {
  if (!isActiveMember(viewerRole, viewerStatus)) return [];

  const base = `/tribes/${slug}`;
  const tabs: TribeTab[] = [
    { id: "overview", label: "Overview", href: base },
    { id: "chat", label: "Chat", href: `${base}/chat` },
    { id: "members", label: "Members", href: `${base}/members` },
    { id: "projects", label: "Projects", href: `${base}/projects` },
    { id: "tasks", label: "Tasks", href: `${base}/tasks` },
  ];

  if (canEditTribe(viewerRole)) {
    tabs.push({ id: "settings", label: "Settings", href: `${base}/settings` });
  }

  return tabs;
}

/** Which tab a pathname belongs to. Nested paths (`…/chat`) belong to their tab. */
export function activeTribeTab(pathname: string, slug: string): TribeTabId {
  const base = `/tribes/${slug}`;
  if (!pathname.startsWith(base)) return "overview";

  const rest = pathname.slice(base.length).replace(/^\//, "");
  const segment = rest.split("/")[0];

  if (segment === "chat" || segment === "members" || segment === "projects" || segment === "tasks") {
    return segment;
  }
  if (segment === "settings") return "settings";
  return "overview";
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

/**
 * Orders the Discover shelf for the viewer.
 *
 * A community matches when its category is one of the categories the viewer's
 * own interests resolve to. Matching communities come first, then real member
 * count, then name. Nothing is asserted beyond that: the card's "For you" label
 * is drawn from the same `categories` set, so the reason is visible.
 */
export function rankCommunitySuggestions(
  communities: readonly TribeSummary[],
  categories: readonly string[],
  limit = 4,
): TribeSummary[] {
  const wanted = new Set(categories);
  return [...communities]
    .sort(
      (a, b) =>
        Number(wanted.has(b.category)) - Number(wanted.has(a.category)) ||
        b.memberCount - a.memberCount ||
        a.name.localeCompare(b.name),
    )
    .slice(0, Math.max(0, limit));
}

/** True when a community's category is one the viewer's interests point at. */
export function communityMatchesInterests(
  category: string,
  categories: readonly string[],
): boolean {
  return categories.includes(category);
}
