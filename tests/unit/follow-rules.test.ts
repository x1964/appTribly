import { describe, expect, it } from "vitest";
import {
  canFollow,
  followButtonAccessibleLabel,
  followButtonLabel,
  followCountsSummary,
} from "@/features/follows/rules";

/**
 * The follow rules are presentation rules: what the control says and whether it
 * is drawn at all. Authorization lives in the database (0009_follows.sql), and
 * these tests deliberately assert only the wording they own.
 */

describe("who gets a follow control", () => {
  it("offers no follow button on a member's own profile", () => {
    expect(canFollow(true)).toBe(false);
  });

  it("offers it on everybody else's profile", () => {
    expect(canFollow(false)).toBe(true);
  });
});

describe("follow button wording", () => {
  it("reads Follow before, and Following after", () => {
    expect(followButtonLabel(false)).toBe("Follow");
    expect(followButtonLabel(true)).toBe("Following");
  });

  it("names the member and the effect for a screen reader", () => {
    expect(followButtonAccessibleLabel(false, "Lina Haddad")).toContain("Follow Lina Haddad");
    expect(followButtonAccessibleLabel(false, "Lina Haddad")).toContain("Following view");
    expect(followButtonAccessibleLabel(true, "Lina Haddad")).toBe("Stop following Lina Haddad");
  });
});

describe("follow counts", () => {
  it("states both real counts, including zero", () => {
    expect(followCountsSummary(0, 0)).toBe("0 followers · 0 following");
  });

  it("uses the singular for one follower, and never pluralises following", () => {
    expect(followCountsSummary(1, 1)).toBe("1 follower · 1 following");
    expect(followCountsSummary(2, 0)).toBe("2 followers · 0 following");
  });
});
