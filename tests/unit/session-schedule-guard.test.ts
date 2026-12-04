import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Static checks for 0073_session_schedule_guard_fix.sql.
 *
 * The bug: the schedule trigger fired on every UPDATE, so detaching a past
 * event (`community_id` set null when its community is deleted) raised
 * COWORK_SESSION_START_IN_PAST and aborted the deletion. The fix scopes the
 * check to changes of the columns it actually guards.
 */

const sql = readFileSync(
  fileURLToPath(
    new URL("../../supabase/migrations/0073_session_schedule_guard_fix.sql", import.meta.url),
  ),
  "utf8",
).replace(/\r\n/g, "\n");

describe("the session schedule guard", () => {
  it("only checks when starts_at or status actually change", () => {
    expect(sql).toContain("new.starts_at is distinct from old.starts_at");
    expect(sql).toContain("new.status is distinct from old.status");
    expect(sql).toContain("new.status = 'scheduled'");
  });

  it("keeps both schedule rules and the same error names", () => {
    expect(sql).toContain("COWORK_SESSION_START_IN_PAST");
    expect(sql).toContain("COWORK_SESSION_TOO_FAR_AHEAD");
    expect(sql).toContain("interval '365 days'");
  });

  it("stays security invoker with an empty search_path", () => {
    expect(sql).toContain("security invoker");
    expect(sql).toContain("set search_path = ''");
  });
});
