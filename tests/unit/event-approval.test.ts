import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Static checks for 0072_event_approval.sql.
 *
 * This reads SQL; it does not execute it. What it proves is that the approval
 * flow's invariants are written down in one place: pending is the default and
 * cannot be self-granted, only the review function publishes an event, the
 * broadcast happens inside that function, and the read model keeps an
 * event_live row only while the session is still openable.
 */

const sql = readFileSync(
  fileURLToPath(new URL("../../supabase/migrations/0072_event_approval.sql", import.meta.url)),
  "utf8",
).replace(/\r\n/g, "\n");

describe("the pending status", () => {
  it("is the default and the only new member-facing state", () => {
    expect(sql).toContain("check (status in ('pending', 'scheduled', 'cancelled'))");
    expect(sql).toContain("alter column status set default 'pending'");
  });

  it("keeps status and host_id out of a member's column grants", () => {
    expect(sql).toContain("revoke insert on public.cowork_sessions from authenticated");
    expect(sql).toContain("revoke update on public.cowork_sessions from authenticated");
    const insertGrant = sql.slice(sql.indexOf("grant insert ("), sql.indexOf(") on public.cowork_sessions to authenticated;"));
    expect(insertGrant).toContain("host_id");
    expect(insertGrant).not.toContain("status");
    expect(insertGrant).not.toContain("created_at");
    expect(insertGrant).not.toContain("updated_at");
  });

  it("forces pending on insert and allows only cancellation on update", () => {
    expect(sql).toContain("new.status := 'pending'");
    expect(sql).toContain("new.status <> 'cancelled'");
    expect(sql).toContain("SESSION_STATUS_LOCKED");
    // Migration and service contexts carry no member identity and stay free.
    expect(sql).toContain("if auth.uid() is null then");
  });
});

describe("who can see a pending event", () => {
  it("limits pending rows to the host, admins and community managers", () => {
    expect(sql).toContain("host_id = auth.uid()");
    expect(sql).toContain("public.is_platform_admin()");
    expect(sql).toContain("status = 'pending'");
    expect(sql).toContain("public.can_moderate_tribe(community_id, auth.uid())");
  });
});

describe("the review functions", () => {
  it("re-derive the admin from auth.uid() and lock the row", () => {
    expect(sql).toContain("create or replace function public.admin_pending_sessions()");
    expect(sql).toContain("create or replace function public.admin_review_session(");
    expect(sql).toContain("if not public.is_platform_admin()");
    expect(sql).toContain("for update");
    expect(sql).toContain("v_session.status <> 'pending'");
    expect(sql).toContain("SESSION_NOT_PENDING");
  });

  it("only a platform admin may publish, and approval broadcasts once", () => {
    expect(sql).toContain("set status = 'scheduled'");
    expect(sql).toContain("insert into public.notifications");
    expect(sql).toContain("select\n      p.id,\n      v_host,\n      'event_live'");
    expect(sql).toContain("p.suspended_at is null");
    expect(sql).toContain("v_session.community_id is null\n        or public.tribe_viewable_by(v_session.community_id, p.id)");
  });

  it("rejection deletes the submission and tells the host once", () => {
    expect(sql).toContain("delete from public.cowork_sessions where id = p_session_id");
    expect(sql).toContain("values (v_host, auth.uid(), 'event_rejected', null, null)");
    expect(sql).toContain("if v_host <> auth.uid() then");
  });

  it("audits both decisions and grants execute to authenticated only", () => {
    expect(sql).toContain("'session.approved'");
    expect(sql).toContain("'session.rejected'");
    expect(sql).toContain("admin_actions_target_type_valid");
    expect(sql).toContain("grant execute on function public.admin_review_session(uuid, boolean) to authenticated");
    expect(sql).toContain("revoke all on function public.admin_review_session(uuid, boolean) from public, anon");
  });
});
