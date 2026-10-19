import { describe, expect, it } from "vitest";
import {
  USERNAME_MAX_LENGTH,
  USERNAME_MESSAGES,
  USERNAME_MIN_LENGTH,
  normalizeUsername,
  planUsernameCheck,
  usernameNormalisedNote,
  usernameProblem,
  usernameProblemMessage,
  usernameWasNormalized,
} from "@/lib/username";

/**
 * The username policy, tested where it is decided. The database repeats the
 * format and uniqueness rules (0006 and `profiles_username_unique`); what is
 * checked here is the rule the product applies before asking it.
 */

describe("the username policy", () => {
  it("accepts a name of letters, numbers and underscores", () => {
    for (const value of ["kareem_dev", "kareem123", "dev_kareem", "nextjs_builder", "ada"]) {
      expect(usernameProblem(value)).toBeNull();
    }
  });

  it("holds both length bounds", () => {
    const shortest = "a".repeat(USERNAME_MIN_LENGTH);
    const longest = "a".repeat(USERNAME_MAX_LENGTH);

    expect(usernameProblem(shortest)).toBeNull();
    expect(usernameProblem(longest)).toBeNull();

    expect(usernameProblem("a".repeat(USERNAME_MIN_LENGTH - 1))).toBe("too-short");
    expect(usernameProblem("a".repeat(USERNAME_MAX_LENGTH + 1))).toBe("too-long");
    expect(usernameProblem("")).toBe("too-short");
  });

  it("rejects spaces, punctuation and the wrong separator", () => {
    expect(usernameProblem("kareem dev")).toBe("format");
    expect(usernameProblem("kareem.dev")).toBe("format");
    expect(usernameProblem("kareem-dev")).toBe("format");
    expect(usernameProblem("kareem@dev")).toBe("format");
    expect(usernameProblem("kareem/dev")).toBe("format");
    expect(usernameProblem("kareem#")).toBe("format");
  });

  it("does not allow a username to start or end with a separator", () => {
    expect(usernameProblem("_kareem")).toBe("format");
    expect(usernameProblem("kareem_")).toBe("format");
  });

  it("refuses the app's own route names", () => {
    // Only names the length rule would otherwise allow can reach the reserved
    // check. The set also carries dashed entries such as `sign-up`; those are
    // kept because a legacy slugified account could have taken one, and they are
    // reported as reserved too, so the reason reads correctly either way.
    for (const value of ["discover", "settings", "members", "tribly", "sessions", "sign-up"]) {
      expect(usernameProblem(value)).toBe("reserved");
    }

    // `friends` is the newest route (`/friends`); it must not be claimable as a
    // username, or `/members/friends` and the member's own screen would collide.
    expect(usernameProblem("friends")).toBe("reserved");
  });

  it("normalises case and padding only", () => {
    expect(normalizeUsername("  Kareem_Dev ")).toBe("kareem_dev");
    expect(normalizeUsername("kareem_dev")).toBe("kareem_dev");

    // A space in the middle is not normalised away: the member is told to fix
    // it instead of silently receiving a different username.
    expect(normalizeUsername("kareem dev")).toBe("kareem dev");
    expect(usernameProblem(normalizeUsername("Kareem dev"))).toBe("format");
  });

  it("reports normalisation rather than hiding it", () => {
    expect(usernameWasNormalized("  Kareem_Dev ", "kareem_dev")).toBe(true);
    expect(usernameWasNormalized("kareem_dev", "kareem_dev")).toBe(false);
    expect(usernameNormalisedNote("kareem_dev")).toContain("kareem_dev");
  });

  it("has wording for every reason", () => {
    for (const problem of ["too-short", "too-long", "format", "reserved"] as const) {
      expect(usernameProblemMessage(problem).length).toBeGreaterThan(0);
    }
  });
});

describe("planUsernameCheck", () => {
  it("asks nothing about an untouched or empty field", () => {
    const plan = planUsernameCheck("");
    expect(plan.normalized).toBe("");
    expect(plan.problem).toBeNull();
    expect(plan.checkable).toBe(false);
  });

  it("asks nothing about a value that could not be registered", () => {
    for (const raw of ["ab", "kareem dev", "kareem.dev", "discover", "a".repeat(25)]) {
      const plan = planUsernameCheck(raw);
      expect(plan.checkable).toBe(false);
      expect(plan.problem).not.toBeNull();
    }
  });

  it("asks about a usable value, using the form that would be stored", () => {
    const plan = planUsernameCheck("  Kareem_Dev ");
    expect(plan.normalized).toBe("kareem_dev");
    expect(plan.problem).toBeNull();
    expect(plan.checkable).toBe(true);
    expect(plan.changed).toBe(true);
  });
});

describe("username messages", () => {
  it("tells the member what a username may contain", () => {
    expect(USERNAME_MESSAGES.fieldHint).toContain(String(USERNAME_MIN_LENGTH));
    expect(USERNAME_MESSAGES.fieldHint).toContain(String(USERNAME_MAX_LENGTH));
    expect(USERNAME_MESSAGES.taken).toContain("taken");
    expect(USERNAME_MESSAGES.available).toContain("available");
  });
});
