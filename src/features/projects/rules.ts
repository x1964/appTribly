import type { TribeProject } from "@/types/domain";

/**
 * Project rules.
 *
 * Pure functions. They decide what the interface offers; the policies on
 * `tribe_projects` decide what is actually allowed, and the column grants make
 * `tribe_id` and `created_by` unwritable by anybody.
 */

/**
 * Who may edit or delete a project: the member it belongs to, the member who
 * added it, or a moderator of the tribe. Mirrors
 * `tribe_projects_update_managers` / `tribe_projects_delete_managers`.
 */
export function canManageProject(input: {
  viewerId: string;
  ownerId: string;
  createdBy: string;
  canModerate: boolean;
}): boolean {
  if (input.canModerate) return true;
  return input.viewerId === input.ownerId || input.viewerId === input.createdBy;
}

/**
 * The host of a repository link, for a readable chip. Returns null for a link
 * that does not parse rather than printing a broken value.
 */
export function repoHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** How many projects sit in each status, for the board's summary line. */
export function countProjectsByStatus(projects: readonly TribeProject[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const project of projects) {
    counts[project.status] = (counts[project.status] ?? 0) + 1;
  }
  return counts;
}
