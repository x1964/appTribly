import { describe, expect, it } from "vitest";
import {
  authCallbackErrorNotice,
  authDestination,
  authErrorMessage,
  googleButtonLabel,
  oauthErrorMessage,
} from "@/features/auth/rules";
import { AUTH_NOTICES, noticeFromSearchParams } from "@/features/auth/messages";

/**
 * The Google sign-in rules that are decisions rather than markup: what the button
 * says, what a refused start explains, which notice a provider error becomes, and
 * where the callback sends the member afterwards.
 *
 * The flow itself — the PKCE exchange, the cookie, the redirect to Google — lives
 * in `signInWithGoogleAction` and `GET /auth/callback` and needs a configured
 * project to exercise; nothing here proves any of it works. What is covered is
 * everything that can be wrong without a network: an open-redirect attempt, a
 * private profile being dragged through onboarding, a cancelled prompt being
 * reported as a failure.
 */

const DASHBOARD = "https://supabase.com/dashboard/project/abc/auth/providers";

describe("the Google button's wording", () => {
  it("asks a returning member to continue", () => {
    expect(googleButtonLabel("sign-in")).toBe("Continue with Google");
  });

  it("promises an account on the sign-up screen", () => {
    // "Continue with Google" under *Create your Tribly account* leaves the visitor
    // unsure whether pressing it will make an account.
    expect(googleButtonLabel("sign-up")).toBe("Sign up with Google");
  });
});

describe("oauthErrorMessage", () => {
  it("names a switched-off provider as the owner's problem to fix", () => {
    const message = oauthErrorMessage(
      { code: "validation_failed", message: "Unsupported provider: provider is not enabled" },
      DASHBOARD,
    );

    expect(message).toContain("Google sign-in is not switched on");
    expect(message).toContain(DASHBOARD);
  });

  it("still stands without a link to the dashboard", () => {
    const message = oauthErrorMessage({
      code: "validation_failed",
      message: "Unsupported provider: provider is not enabled",
    });

    expect(message).toContain("Google sign-in is not switched on");
    expect(message).toContain("docs/SETUP.md");
  });

  it("explains a redirect URL the project does not allow", () => {
    const message = oauthErrorMessage({ code: "validation_failed", message: "redirect_uri mismatch" }, DASHBOARD);

    expect(message).toContain("not on this project's allowed list");
    expect(message).toContain(DASHBOARD);
  });

  it("never repeats the provider's own wording", () => {
    // The service's text can name configuration the member must not be shown, so
    // it is matched and then replaced rather than passed through.
    const message = oauthErrorMessage({
      code: "validation_failed",
      message: "Unsupported provider: provider is not enabled",
    });

    expect(message).not.toContain("Unsupported provider");
  });

  it("hands the failures the product already knows back to authErrorMessage", () => {
    const error = { code: "over_request_rate_limit" };
    expect(oauthErrorMessage(error)).toBe(authErrorMessage(error));
  });

  it("says nothing when it does not know the reason", () => {
    expect(oauthErrorMessage({ code: "something_new", message: "boom" })).toBeNull();
    expect(oauthErrorMessage({})).toBeNull();
  });
});

describe("authCallbackErrorNotice", () => {
  it("treats a cancelled or refused Google prompt as information, not failure", () => {
    expect(authCallbackErrorNotice("access_denied")).toBe("oauth-cancelled");
  });

  it("keeps the stale-link case separate", () => {
    expect(authCallbackErrorNotice("otp_expired")).toBe("link-expired");
  });

  it("falls back to the generic failure for anything else", () => {
    expect(authCallbackErrorNotice("server_error")).toBe("callback-failed");
    expect(authCallbackErrorNotice(null)).toBe("callback-failed");
    expect(authCallbackErrorNotice(undefined)).toBe("callback-failed");
  });

  it("reaches a notice that does not read as an error", () => {
    const notice = noticeFromSearchParams({ error: "oauth-cancelled" });
    expect(notice?.tone).toBe("info");
    expect(notice?.message).toContain("nothing was changed");
    expect(AUTH_NOTICES["oauth-cancelled"].tone).toBe("info");
  });
});

describe("authDestination", () => {
  const fresh = { onboarding_completed_at: null };
  const established = { onboarding_completed_at: "2026-01-04T10:00:00.000Z" };

  it("honours a destination the member was already heading for", () => {
    expect(authDestination("/friends", fresh)).toBe("/friends");
    expect(authDestination("/friends", established)).toBe("/friends");
    expect(authDestination("/friends", null)).toBe("/friends");
  });

  it("sends an account that never finished onboarding to onboarding", () => {
    expect(authDestination(null, fresh)).toBe("/onboarding");
    expect(authDestination(undefined, fresh)).toBe("/onboarding");
  });

  it("sends an established member straight to the dashboard", () => {
    expect(authDestination(null, established)).toBe("/dashboard");
  });

  it("does not drag anyone through onboarding on a failed profile read", () => {
    // A missing row is a failed read, not evidence of a new account.
    expect(authDestination(null, null)).toBe("/dashboard");
    expect(authDestination(null, undefined)).toBe("/dashboard");
  });

  it("refuses an off-site destination rather than following it", () => {
    for (const hostile of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "dashboard",
      "",
    ]) {
      // Refused, and then decided from the profile: a fresh account goes to
      // onboarding, an established one to the dashboard.
      expect(authDestination(hostile, fresh)).toBe("/onboarding");
      expect(authDestination(hostile, established)).toBe("/dashboard");
    }
  });

  it("reads the first value when the query string repeats the parameter", () => {
    expect(authDestination(["/feed", "/settings"], fresh)).toBe("/feed");
  });
});
