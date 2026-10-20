import { describe, expect, it } from "vitest";
import {
  canActOnMember,
  reportReasonLabel,
  reportStatusLabel,
  reportSubjectLabel,
} from "@/features/safety/rules";

describe("canActOnMember", () => {
  it("requires a signed-in viewer and a different target", () => {
    expect(canActOnMember("a", "b")).toBe(true);
    expect(canActOnMember("a", "a")).toBe(false);
    expect(canActOnMember(null, "b")).toBe(false);
    expect(canActOnMember("a", null)).toBe(false);
    expect(canActOnMember("a", undefined)).toBe(false);
  });
});

describe("report labels", () => {
  it("maps reason and status values to readable labels", () => {
    expect(reportReasonLabel("harassment")).toBe("Harassment or abuse");
    expect(reportReasonLabel("scam")).toBe("Scam or fraud");
    expect(reportStatusLabel("open")).toBe("Open");
    expect(reportStatusLabel("reviewed")).toBe("Reviewed");
  });

  it("humanises unknown values instead of showing snake_case", () => {
    expect(reportReasonLabel("something_new")).toBe("Something New");
    expect(reportStatusLabel("escalated")).toBe("escalated");
  });

  it("falls back for empty values", () => {
    expect(reportReasonLabel(null)).toBe("Not specified");
    expect(reportStatusLabel(null)).toBe("Unknown");
  });

  it("labels report subjects", () => {
    expect(reportSubjectLabel("profile")).toBe("Member");
    expect(reportSubjectLabel("tribe")).toBe("Community");
    expect(reportSubjectLabel("session")).toBe("Session");
    expect(reportSubjectLabel(null)).toBe("Report");
  });
});
