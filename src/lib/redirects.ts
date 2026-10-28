/**
 * Redirect helpers.
 *
 * Any value that arrives from a query string and is later used as a redirect
 * target is attacker-controlled. These helpers only ever return a same-origin
 * absolute path, which prevents an open redirect through `?next=` or `?redirect=`.
 */

/**
 * The product's home: where a member lands after authentication when they did
 * not ask for a specific page. The feed is the first screen a member sees, so a
 * finished session opens on posts rather than on the member directory.
 */
const DEFAULT_DESTINATION = "/feed";

export function isSafeInternalPath(value: string | null | undefined): value is string {
  if (!value) return false;
  if (!value.startsWith("/")) return false;
  // `//evil.com` is a protocol-relative URL. A backslash is worse: URL parsers
  // treat it as a path separator for special schemes, so `/\evil.com` parses as
  // `https://evil.com/`. Control characters can also be stripped by a parser
  // and turn a "path" into another host. Reject both anywhere in the value.
  if (value.startsWith("//")) return false;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return false;
  return true;
}

/** Returns the requested internal path, or the fallback when it is unsafe. */
export function safeRedirectPath(
  value: string | string[] | null | undefined,
  fallback: string = DEFAULT_DESTINATION,
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!isSafeInternalPath(candidate)) return fallback;
  return candidate;
}

export const DEFAULT_AUTH_DESTINATION = DEFAULT_DESTINATION;
