import { describe, expect, it } from "vitest";
import { profileCompleteness, shouldFinishOnboarding } from "@/features/profiles/rules";

const COMPLETE = {
  primaryRole: "full_stack_developer",
  experienceLevel: "mid",
  bio: "I build web things.",
  interests: ["web_development"],
  collaborationGoals: ["pair_programming"],
  skillCount: 3,
};

describe("profileCompleteness", () => {
  it("marks a fully filled profile complete", () => {
    const result = profileCompleteness(COMPLETE);
    expect(result.completed).toBe(result.total);
    expect(result.percent).toBe(100);
    expect(result.isComplete).toBe(true);
    expect(result.missing).toEqual([]);
  });

  it("treats the fallback role and empty fields as missing", () => {
    const result = profileCompleteness({
      primaryRole: "other",
      experienceLevel: null,
      bio: "   ",
      interests: [],
      collaborationGoals: [],
      skillCount: 1,
    });
    expect(result.completed).toBe(0);
    expect(result.isComplete).toBe(false);
    expect(result.missing).toContain("Choose your primary role");
    expect(result.missing).toContain("Add at least 3 skills");
  });

  it("counts a partially filled profile", () => {
    const result = profileCompleteness({ ...COMPLETE, bio: null, skillCount: 0 });
    expect(result.completed).toBe(result.total - 2);
    expect(result.percent).toBe(67);
  });
});

describe("shouldFinishOnboarding", () => {
  it("accepts a profile missing at most one essential", () => {
    const six = profileCompleteness(COMPLETE);
    const five = profileCompleteness({ ...COMPLETE, bio: null });
    expect(shouldFinishOnboarding(six)).toBe(true);
    expect(shouldFinishOnboarding(five)).toBe(true);
  });

  it("rejects a profile missing more than one essential", () => {
    const four = profileCompleteness({ ...COMPLETE, bio: null, interests: [] });
    expect(shouldFinishOnboarding(four)).toBe(false);
  });
});
