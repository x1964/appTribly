import { describe, expect, it } from "vitest";
import {
  profileCompleteness,
  profileSetupNudge,
  shouldFinishOnboarding,
} from "@/features/profiles/rules";

const COMPLETE = {
  primaryRole: "full_stack_developer",
  experienceLevel: "mid",
  bio: "I build web things.",
  interests: ["photography", "reading", "hiking"],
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

  it("treats empty fields as missing and never asks for a profession", () => {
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
    expect(result.missing).toContain("Pick at least 3 interests");
    expect(result.missing).toContain("Write a short bio");
    // Interest-first: a role, skills and collaboration goals are welcome extras,
    // never prerequisites.
    expect(result.missing).not.toContain("Choose your primary role");
    expect(result.missing).not.toContain("Add at least 3 skills");
  });

  it("counts a partially filled profile", () => {
    const result = profileCompleteness({ ...COMPLETE, bio: null, skillCount: 0 });
    expect(result.completed).toBe(result.total - 1);
    expect(result.percent).toBe(50);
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

describe("the profile-setup nudge", () => {
  const empty = profileCompleteness({
    primaryRole: "other",
    experienceLevel: null,
    bio: null,
    interests: [],
    collaborationGoals: [],
    skillCount: 0,
  });

  it("says nothing once onboarding was recorded as finished", () => {
    expect(profileSetupNudge({ onboardingCompleted: true, completeness: null })).toBeNull();
    expect(profileSetupNudge({ onboardingCompleted: true, completeness: empty })).toBeNull();
  });

  it("says nothing when the essentials are already filled in", () => {
    // The same threshold the onboarding screen itself uses, so a member who
    // completed their profile from Settings is never told to finish it.
    expect(
      profileSetupNudge({ onboardingCompleted: false, completeness: profileCompleteness(COMPLETE) }),
    ).toBeNull();
    expect(
      profileSetupNudge({
        onboardingCompleted: false,
        completeness: profileCompleteness({ ...COMPLETE, bio: null }),
      }),
    ).toBeNull();
  });

  it("carries the member's own progress when there is something left to do", () => {
    const nudge = profileSetupNudge({ onboardingCompleted: false, completeness: empty });
    expect(nudge).not.toBeNull();
    expect(nudge?.progress).toEqual({ completed: 0, total: 2, percent: 0 });
  });

  it("makes no numeric claim when the profile could not be read", () => {
    // An unreadable profile detail is not an empty profile: the card still
    // appears, but never as a zeroed "0 of 6".
    const nudge = profileSetupNudge({ onboardingCompleted: false, completeness: null });
    expect(nudge).not.toBeNull();
    expect(nudge?.progress).toBeNull();
  });

  it("reads as the standing invitation, pointing at the onboarding screen", () => {
    const nudge = profileSetupNudge({ onboardingCompleted: false, completeness: empty });
    expect(nudge?.title).toBe("Tell Tribly what you love.");
    expect(nudge?.description).toBe(
      "Pick a few interests and add a short bio so the right people can find you.",
    );
    expect(nudge?.actionLabel).toBe("Continue setup");
    expect(nudge?.href).toBe("/onboarding");
  });
});
