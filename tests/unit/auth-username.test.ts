import { describe, expect, it } from "vitest";
import { usernameFeedback } from "@/features/auth/rules";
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
