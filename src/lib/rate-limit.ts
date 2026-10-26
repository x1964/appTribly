/**
 * Best-effort rate limiting for the few endpoints an unsigned visitor can call
 * repeatedly: the username availability check, sign-in and the password reset
 * request.
 *
 * It is intentionally small and honest about its limits. The counters live in
 * the memory of one server process, so on a multi-instance or serverless
 * deployment each instance keeps its own window and a restart forgets them. That
 * is enough to stop a person (or a script on one connection) from enumerating
 * every username in the product, or from trying a long list of passwords against
 * one account, which is the abuse this guards against — not a substitute for an
 * edge/WAF limit. Nothing here is a security boundary: the database's unique
 * constraint is what makes usernames unique, and Supabase Auth is what decides
 * whether a password is correct (it applies its own limits, which this cannot
 * replace).
 */

export type RateLimitRule = {
  /** Attempts allowed inside one window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
};

type Window = { count: number; resetAt: number };

/** Above this many tracked keys, expired windows are pruned on write. */
const MAX_TRACKED_KEYS = 4096;

const windows = new Map<string, Window>();

/**
 * Records one attempt for `key` and says whether it is allowed.
 *
 * `now` is a parameter so the rule can be tested without waiting; callers pass
 * nothing and get the real clock.
 */
export function allowAttempt(key: string, rule: RateLimitRule, now: number = Date.now()): boolean {
  const current = windows.get(key);

  if (!current || current.resetAt <= now) {
    if (windows.size >= MAX_TRACKED_KEYS) prune(now);
    windows.set(key, { count: 1, resetAt: now + rule.windowMs });
    return true;
  }

  if (current.count >= rule.limit) return false;

  current.count += 1;
  return true;
}

function prune(now: number): void {
  for (const [key, window] of windows) {
    if (window.resetAt <= now) windows.delete(key);
  }
}

/**
 * Forgets one key's window.
 *
 * Used when the attempt succeeded: a member who mistypes a password once or
 * twice and then gets it right should not carry the failures around for the rest
 * of the window. It never widens a window that is already open for a different
 * reason — the caller passes exactly the key it counted.
 */
export function clearAttempts(key: string): void {
  windows.delete(key);
}

/** Drops every window. For tests, so one case cannot leak into the next. */
export function resetRateLimits(): void {
  windows.clear();
}
