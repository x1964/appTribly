import { describe, expect, it } from "vitest";
import { adminHref, parseAdminFilters, DEFAULT_ADMIN_FILTERS } from "@/features/admin/filters";
import {
  adminActionLabel,
  adminNeedsAttention,
  classifyAdminRpcError,
  isAdminFeedbackFilter,
  isAdminReportFilter,
  isAdminTab,
  openReportAgeLabel,
  reportReasonLabel,
  reportStatusLabel,
  reportSubjectHref,
  reportSubjectTypeLabel,
} from "@/features/admin/rules";

/**
 * The admin console's pure decisions: URL state, the report queue's vocabulary,
 * subject links and the attention rule. These are the parts a unit test can
 * prove; authorization and the audit trail live in the database functions and
 * are not simulated here.
 */

const NOW = new Date("2026-05-01T10:00:00.000Z");

describe("parseAdminFilters", () => {
  it("falls back to the overview for an empty or unknown query", () => {
    expect(parseAdminFilters({})).toEqual(DEFAULT_ADMIN_FILTERS);
    expect(parseAdminFilters({ tab: "nope", status: "nope", feedback: "nope" })).toEqual(
      DEFAULT_ADMIN_FILTERS,
    );
  });

  it("keeps the values the console actually renders", () => {
    expect(
      parseAdminFilters({
        tab: "safety",
        status: "reviewed",
        feedback: "unreviewed",
        member: "  omar  ",
      }),
    ).toEqual({
      tab: "safety",
      status: "reviewed",
      feedback: "unreviewed",
      memberQuery: "omar",
    });
  });

  it("takes the first value of a repeated key and sanitises the search", () => {
    const filters = parseAdminFilters({
      tab: ["members", "audit"],
      member: ["a, b(c)"],
    });
    expect(filters.tab).toBe("members");
    expect(filters.memberQuery).toBe("a b c");
  });

  it("caps a very long search term instead of passing it to the database", () => {
    const filters = parseAdminFilters({ member: "x".repeat(200) });
    expect(filters.memberQuery).toHaveLength(60);
  });
});

describe("adminHref", () => {
  it("omits values that match the defaults", () => {
    expect(adminHref(DEFAULT_ADMIN_FILTERS)).toBe("/admin");
  });

  it("round-trips a tab, a filter and a search", () => {
    expect(
      adminHref(DEFAULT_ADMIN_FILTERS, {
        tab: "members",
        memberQuery: "omar",
      }),
    ).toBe("/admin?tab=members&member=omar");
    expect(adminHref(DEFAULT_ADMIN_FILTERS, { tab: "feedback", feedback: "reviewed" })).toBe(
      "/admin?tab=feedback&feedback=reviewed",
    );
  });

  it("starts from the current filters and applies the patch", () => {
    const current = parseAdminFilters({ tab: "safety", status: "open" });
    expect(adminHref(current, { status: "dismissed" })).toBe(
      "/admin?tab=safety&status=dismissed",
    );
    expect(adminHref(current, { tab: "overview", status: "all" })).toBe("/admin");
  });
});

describe("report vocabulary", () => {
  it("labels the known reasons and humanises an unknown one", () => {
    expect(reportReasonLabel("inappropriate_content")).toBe("Inappropriate content");
    expect(reportReasonLabel("something_new")).toBe("something new");
  });

  it("labels statuses and subjects", () => {
    expect(reportStatusLabel("open")).toBe("Open");
    expect(reportStatusLabel("reviewed")).toBe("Reviewed");
    expect(reportStatusLabel("dismissed")).toBe("Dismissed");
    expect(reportStatusLabel("archived")).toBe("archived");
    expect(reportSubjectTypeLabel("profile")).toBe("Member");
    expect(reportSubjectTypeLabel("tribe")).toBe("Community");
    expect(reportSubjectTypeLabel("session")).toBe("Event");
  });
});

describe("reportSubjectHref", () => {
  const base = {
    subjectId: "6f1c2a54-0000-4000-8000-000000000001",
    subjectUsername: null,
    subjectSlug: null,
  };

  it("links a profile by username, a community by slug and an event by id", () => {
    expect(
      reportSubjectHref({ ...base, subjectType: "profile", subjectUsername: "omar" }),
    ).toBe("/omar");
    expect(
      reportSubjectHref({ ...base, subjectType: "tribe", subjectSlug: "frontend-cairo" }),
    ).toBe("/tribes/frontend-cairo");
    expect(reportSubjectHref({ ...base, subjectType: "session" })).toBe(
      `/sessions/${base.subjectId}`,
    );
  });

  it("returns no link when the subject could not be resolved", () => {
    expect(reportSubjectHref({ ...base, subjectType: "profile" })).toBeNull();
    expect(reportSubjectHref({ ...base, subjectType: "tribe" })).toBeNull();
    expect(reportSubjectHref({ ...base, subjectType: "other" })).toBeNull();
  });
});

describe("openReportAgeLabel", () => {
  it("returns null when nothing is waiting", () => {
    expect(openReportAgeLabel(null, NOW)).toBeNull();
    expect(openReportAgeLabel("not-a-date", NOW)).toBeNull();
  });

  it("uses a coarse unit, singularised at 1", () => {
    expect(openReportAgeLabel("2026-05-01T09:59:40.000Z", NOW)).toBe("less than a minute");
    expect(openReportAgeLabel("2026-05-01T09:59:00.000Z", NOW)).toBe("1 minute");
    expect(openReportAgeLabel("2026-05-01T08:30:00.000Z", NOW)).toBe("1 hour");
    expect(openReportAgeLabel("2026-04-29T10:00:00.000Z", NOW)).toBe("2 days");
  });
});

describe("adminNeedsAttention", () => {
  it("ignores metrics the deployment cannot measure", () => {
    expect(
      adminNeedsAttention({
        openReportCount: 0,
        unreviewedFeedbackCount: null,
        unacknowledgedWarningCount: null,
      }),
    ).toBe(false);
  });

  it("is true when any real queue has work", () => {
    expect(
      adminNeedsAttention({
        openReportCount: 1,
        unreviewedFeedbackCount: 0,
        unacknowledgedWarningCount: 0,
      }),
    ).toBe(true);
    expect(
      adminNeedsAttention({
        openReportCount: 0,
        unreviewedFeedbackCount: 0,
        unacknowledgedWarningCount: 2,
      }),
    ).toBe(true);
  });
});

describe("adminActionLabel", () => {
  it("names the actions the console writes", () => {
    expect(adminActionLabel("report.reviewed")).toBe("Reviewed a report");
    expect(adminActionLabel("profile.verified")).toBe("Verified a profile");
    expect(adminActionLabel("warning.issued")).toBe("Sent a member warning");
    expect(adminActionLabel("feedback.reopened")).toBe("Reopened a feedback note");
    expect(adminActionLabel("member.suspended")).toBe("Suspended a member");
    expect(adminActionLabel("community.deleted")).toBe("Deleted a community");
  });

  it("falls back for an action a newer database might write", () => {
    expect(adminActionLabel("member.banned")).toBe("member · banned");
  });
});

describe("filter guards", () => {
  it("accepts only the known values", () => {
    expect(isAdminTab("audit")).toBe(true);
    expect(isAdminTab("settings")).toBe(false);
    expect(isAdminReportFilter("open")).toBe(true);
    expect(isAdminReportFilter(null)).toBe(false);
    expect(isAdminFeedbackFilter("unreviewed")).toBe(true);
    expect(isAdminFeedbackFilter("closed")).toBe(false);
  });
});

describe("classifyAdminRpcError", () => {
  it("treats a refusal as a permission answer, not a deployment one", () => {
    expect(classifyAdminRpcError({ code: "42501", message: "permission denied" })).toBe("denied");
    expect(classifyAdminRpcError({ message: "NOT_AUTHORIZED" })).toBe("denied");
  });

  it("separates an absent function from a present one with a missing dependency", () => {
    expect(classifyAdminRpcError({ code: "PGRST202" })).toBe("missing-function");
    expect(classifyAdminRpcError({ code: "42P01", message: "undefined_table" })).toBe(
      "missing-dependency",
    );
    expect(classifyAdminRpcError({ code: "42703" })).toBe("missing-dependency");
    expect(classifyAdminRpcError({ code: "42883" })).toBe("missing-dependency");
  });

  it("does not hide an unexplained failure behind a migration hint", () => {
    expect(classifyAdminRpcError({ code: "57014", message: "canceling statement" })).toBe("failed");
    expect(classifyAdminRpcError({ message: "fetch failed" })).toBe("failed");
    expect(classifyAdminRpcError(null)).toBeNull();
  });
});
