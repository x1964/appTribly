/**
 * Redirect helpers.
 *
 * Any value that arrives from a query string and is later used as a redirect
 * target is attacker-controlled. These helpers only ever return a same-origin
 * absolute path, which prevents an open redirect through `?next=` or `?redirect=`.
 */

/**
 * The product's home: where a member lands after authentication when they did
 * not ask for a specific page. The dashboard is still a real page, but it is no
 * longer the default destination.
 */
const DEFAULT_DESTINATION = "/feed";

export function isSafeInternalPath(value: string | null | undefined): boolean {
  if (!value) return false;
  if (!value.startsWith("/")) return false;
  // `//evil.com` and `/\evil.com` are treated as protocol-relative URLs.
  if (value.startsWith("//") || value.startsWith("/\\")) return false;
  return true;
}

/** Returns the requested internal path, or the fallback when it is unsafe. */
export function safeRedirectPath(
  value: string | string[] | null | undefined,
  fallback: string = DEFAULT_DESTINATION,
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!isSafeInternalPath(candidate)) return fallback;
  return candidate as string;
}

export const DEFAULT_AUTH_DESTINATION = DEFAULT_DESTINATION;
