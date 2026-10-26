import { describe, expect, it } from "vitest";
import {
  RESET_THROTTLED,
  SIGN_IN_REJECTED,
  SIGN_IN_THROTTLED,
  signInFailureMessage,
} from "@/features/auth/rules";

/**
 * The sign-in page must not become an account-existence oracle.
 *
 * Supabase tells the caller apart — "Invalid login credentials" for a wrong
 * password, "Email not confirmed" for an address that exists but was never
 * confirmed — and rendering those two sentences on the form would let anybody
 * test addresses silently. `signInFailureMessage` collapses them; these tests are
 * what keeps a future edit from "improving" the wording back into a leak.
 */
describe("signInFailureMessage", () => {
  it("gives a wrong password and an unconfirmed address the same sentence", () => {
    const wrongPassword = signInFailureMessage({ message: "Invalid login credentials" });
    const unconfirmed = signInFailureMessage({ message: "Email not confirmed" });

    expect(wrongPassword).toBe(SIGN_IN_REJECTED);
    expect(unconfirmed).toBe(SIGN_IN_REJECTED);
  });

  it("matches on the stable code as well as the prose", () => {
    expect(signInFailureMessage({ code: "invalid_credentials" })).toBe(SIGN_IN_REJECTED);
    expect(signInFailureMessage({ code: "email_not_confirmed" })).toBe(SIGN_IN_REJECTED);
  });

  it("says nothing about whether the address exists", () => {
    expect(SIGN_IN_REJECTED).not.toMatch(/no account|not found|unknown email|does not exist/i);
  });

  it("still points an unconfirmed member at the fix", () => {
    expect(SIGN_IN_REJECTED).toMatch(/confirmation email/i);
    expect(SIGN_IN_REJECTED).toMatch(/forgot your password/i);
  });

  it("returns null for failures it cannot explain", () => {
    expect(signInFailureMessage({ message: "fetch failed" })).toBeNull();
    expect(signInFailureMessage({ code: "over_request_rate_limit" })).toBeNull();
    expect(signInFailureMessage({})).toBeNull();
  });
});

describe("throttle wording", () => {
  it("asks the member to wait instead of promising an exact count", () => {
    expect(SIGN_IN_THROTTLED).toMatch(/wait a few minutes/i);
    expect(SIGN_IN_THROTTLED).not.toMatch(/\d/);
    expect(RESET_THROTTLED).toMatch(/wait a few minutes/i);
    expect(RESET_THROTTLED).not.toMatch(/\d/);
  });
});
