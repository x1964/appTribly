import { describe, expect, it } from "vitest";
import { authErrorMessage, usernameFeedback } from "@/features/auth/rules";
import { supabaseDashboardUrl } from "@/lib/supabase/env";
import { USERNAME_MESSAGES, planUsernameCheck } from "@/lib/username";

/**
 * What the sign-up field says, for every combination of "what the member typed"
 * and "what the database answered". The component only paints this.
 */

const plan = (raw: string) => planUsernameCheck(raw);

describe("usernameFeedback", () => {
  it("invites the member to choose before they type", () => {
    expect(usernameFeedback(plan(""), { status: "idle" }).message).toBe(USERNAME_MESSAGES.initial);
  });

  it("describes a value that cannot be registered without asking about it", () => {
    const short = usernameFeedback(plan("ab"), { status: "checking" });
    expect(short.tone).toBe("error");
    expect(short.message).toBe(USERNAME_MESSAGES["too-short"]);

    const reserved = usernameFeedback(plan("settings"), { status: "available" });
    expect(reserved.tone).toBe("error");
    expect(reserved.message).toBe(USERNAME_MESSAGES.reserved);
  });

  it("says it is checking while the answer is in flight", () => {
    const feedback = usernameFeedback(plan("kareem_dev"), { status: "checking" });
    expect(feedback.tone).toBe("neutral");
    expect(feedback.message).toBe(USERNAME_MESSAGES.checking);
  });

  it("confirms available, and says what will be stored when it differs", () => {
    const plain = usernameFeedback(plan("kareem_dev"), { status: "available" });
    expect(plain.tone).toBe("success");
    expect(plain.message).toBe(USERNAME_MESSAGES.available);

    const normalised = usernameFeedback(plan("Kareem_Dev"), { status: "available" });
    expect(normalised.tone).toBe("success");
    expect(normalised.message).toContain("kareem_dev");
  });

  it("explains that a username is taken", () => {
    const feedback = usernameFeedback(plan("kareem_dev"), { status: "taken" });
    expect(feedback.tone).toBe("error");
    expect(feedback.message).toBe(USERNAME_MESSAGES.taken);
  });

  it("passes on what the server said when the answer was not a yes or a no", () => {
    for (const status of ["invalid", "unsupported", "error"] as const) {
      const feedback = usernameFeedback(plan("kareem_dev"), {
        status,
        message: `server said ${status}`,
      });
      expect(feedback.tone).toBe("error");
      expect(feedback.message).toBe(`server said ${status}`);
    }
  });
});

describe("authErrorMessage", () => {
  it("explains the failures a member can act on", () => {
    // The one this project actually hit: sign-up is refused because the built-in
    // mailer's hourly quota is gone, so the product says so instead of "we could
    // not create your account".
    expect(authErrorMessage({ code: "over_email_send_rate_limit" })).toContain("email limit");
    expect(authErrorMessage({ code: "over_request_rate_limit" })).toContain("Too many");
    expect(authErrorMessage({ code: "email_address_invalid" })).toContain("email address");
    expect(authErrorMessage({ code: "email_exists" })).toContain("already has an account");
    expect(authErrorMessage({ code: "user_already_exists" })).toContain("already has an account");
    expect(authErrorMessage({ code: "weak_password" })).toContain("password");
    expect(authErrorMessage({ code: "signup_disabled" })).toContain("switched off");
    expect(authErrorMessage({ code: "validation_failed" })).toContain("try again");
  });

  it("points the project owner at the switch that would fix it", () => {
    const withLink = authErrorMessage(
      { code: "over_email_send_rate_limit" },
      "https://supabase.com/dashboard/project/abc/auth/providers",
    );
    expect(withLink).toContain("https://supabase.com/dashboard/project/abc/auth/providers");

    // No link known: the sentence still stands on its own.
    expect(authErrorMessage({ code: "over_email_send_rate_limit" })).toContain(
      "docs/SETUP.md",
    );
  });

  it("says nothing when it does not know the reason", () => {
    // A generic sentence beats an invented cause.
    expect(authErrorMessage({ code: "something_new", message: "boom" })).toBeNull();
    expect(authErrorMessage({})).toBeNull();
  });
});

describe("supabaseDashboardUrl", () => {
  const original = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const withUrl = (url: string, run: () => void) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = url;
    try {
      run();
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = original;
    }
  };

  it("turns the project host into a dashboard link", () => {
    withUrl("https://jnvszooymdutrmlecpwl.supabase.co", () => {
      expect(supabaseDashboardUrl("auth/providers")).toBe(
        "https://supabase.com/dashboard/project/jnvszooymdutrmlecpwl/auth/providers",
      );
    });
  });

  it("returns null rather than a broken link when there is no project URL", () => {
    withUrl("not a url", () => {
      expect(supabaseDashboardUrl("auth/providers")).toBeNull();
    });
  });
});
