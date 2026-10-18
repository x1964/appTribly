/**
 * Best-effort rate limiting for the one endpoint an unsigned visitor can call
 * repeatedly: the username availability check.
 *
 * It is intentionally small and honest about its limits. The counters live in
 * the memory of one server process, so on a multi-instance or serverless
 * deployment each instance keeps its own window and a restart forgets them. That
 * is enough to stop a person (or a script on one connection) from enumerating
 * every username in the product, which is the abuse this guards against — not a
 * substitute for an edge/WAF limit. Nothing here is a security boundary: the
 * database's unique constraint is what actually makes usernames unique.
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

/** Drops every window. For tests, so one case cannot leak into the next. */
export function resetRateLimits(): void {
  windows.clear();
}
