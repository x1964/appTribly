import { afterEach, describe, expect, it } from "vitest";
import { allowAttempt, clearAttempts, resetRateLimits } from "@/lib/rate-limit";

const RULE = { limit: 3, windowMs: 1_000 };

afterEach(() => {
  resetRateLimits();
});

describe("allowAttempt", () => {
  it("allows attempts up to the limit and refuses the next one", () => {
    expect(allowAttempt("caller-a", RULE, 0)).toBe(true);
    expect(allowAttempt("caller-a", RULE, 1)).toBe(true);
    expect(allowAttempt("caller-a", RULE, 2)).toBe(true);
    expect(allowAttempt("caller-a", RULE, 3)).toBe(false);
  });

  it("frees the limit once the window has passed", () => {
    allowAttempt("caller-b", RULE, 0);
    allowAttempt("caller-b", RULE, 0);
    allowAttempt("caller-b", RULE, 0);
    expect(allowAttempt("caller-b", RULE, 999)).toBe(false);
    expect(allowAttempt("caller-b", RULE, 1_000)).toBe(true);
  });

  it("counts each key on its own", () => {
    allowAttempt("caller-c", RULE, 0);
    allowAttempt("caller-c", RULE, 0);
    allowAttempt("caller-c", RULE, 0);

    expect(allowAttempt("caller-c", RULE, 0)).toBe(false);
    expect(allowAttempt("caller-d", RULE, 0)).toBe(true);
  });

  it("forgets everything on reset", () => {
    allowAttempt("caller-e", RULE, 0);
    allowAttempt("caller-e", RULE, 0);
    allowAttempt("caller-e", RULE, 0);
    resetRateLimits();
    expect(allowAttempt("caller-e", RULE, 0)).toBe(true);
  });
});

describe("clearAttempts", () => {
  it("frees one key without touching the others", () => {
    allowAttempt("account-a", RULE, 0);
    allowAttempt("account-a", RULE, 0);
    allowAttempt("account-a", RULE, 0);
    allowAttempt("account-b", RULE, 0);
    allowAttempt("account-b", RULE, 0);
    allowAttempt("account-b", RULE, 0);

    expect(allowAttempt("account-a", RULE, 0)).toBe(false);

    // A correct password clears that account's failures only.
    clearAttempts("account-a");

    expect(allowAttempt("account-a", RULE, 0)).toBe(true);
    expect(allowAttempt("account-b", RULE, 0)).toBe(false);
  });

  it("is safe to call for a key that was never used", () => {
    expect(() => clearAttempts("never-seen")).not.toThrow();
    expect(allowAttempt("never-seen", RULE, 0)).toBe(true);
  });
});
