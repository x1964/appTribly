/**
 * A small sliding-window limiter for one process.
 *
 * The provider search route is the only place Tribly spends somebody else's
 * quota. A signed-in member may search often enough to be useful and not often
 * enough to exhaust YouTube's daily allowance, so the count is per member and
 * per minute. This is not a security boundary — the database and the provider
 * are — and it deliberately does not try to be distributed: a second server
 * instance has its own window, which is an honest limit for an MVP.
 */
export function createRequestLimiter(limit: number, windowMs: number) {
  const windows = new Map<string, number[]>();

  return {
    /** Record one request for `key` and answer whether it is inside the window. */
    allow(key: string, now: number = Date.now()): boolean {
      const cutoff = now - windowMs;
      const recent = (windows.get(key) ?? []).filter((stamp) => stamp > cutoff);

      if (recent.length >= limit) {
        windows.set(key, recent);
        return false;
      }

      recent.push(now);
      windows.set(key, recent);
      return true;
    },

    /** Only used by tests, so a process can start a fresh window. */
    reset(): void {
      windows.clear();
    },
  };
}
