/**
 * View access decisions.
 *
 * Kept as pure functions so the three possible outcomes of "can this request
 * render a product page?" can be unit tested without a database:
 *
 *   - setup-required   the Supabase project is not configured yet
 *   - unauthenticated  no verified session, so the member must sign in
 *   - ready            verified session (the role/ownership checks happen later,
 *                      and again in every RLS policy)
 */
export type ViewerStatus = "setup-required" | "unauthenticated" | "ready";

export type ViewerAccessInput = {
  configured: boolean;
  userId: string | null | undefined;
};

export function resolveViewerStatus({ configured, userId }: ViewerAccessInput): ViewerStatus {
  if (!configured) return "setup-required";
  if (!userId) return "unauthenticated";
  return "ready";
}

/** Only these paths may be used as a post-auth destination. */
export function loginPathFor(nextPath: string | null | undefined): string {
  if (!nextPath) return "/login";
  if (!nextPath.startsWith("/") || nextPath.startsWith("//")) return "/login";
  return `/login?next=${encodeURIComponent(nextPath)}`;
}
