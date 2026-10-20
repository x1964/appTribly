import { describe, expect, it } from "vitest";
import { firstParam, PRODUCT_ERRORS, PRODUCT_NOTICES, productFeedbackFromSearchParams } from "@/lib/notices";

describe("firstParam", () => {
  it("handles arrays and rejects empty values", () => {
    expect(firstParam("a")).toBe("a");
    expect(firstParam(["b", "c"])).toBe("b");
    expect(firstParam("")).toBeNull();
    expect(firstParam(undefined)).toBeNull();
  });
});

describe("productFeedbackFromSearchParams", () => {
  it("resolves a product notice code", () => {
    expect(productFeedbackFromSearchParams({ notice: "tribe-created" })).toEqual(
      PRODUCT_NOTICES["tribe-created"],
    );
    expect(productFeedbackFromSearchParams({ notice: "session-joined" })).toEqual(
      PRODUCT_NOTICES["session-joined"],
    );
    expect(productFeedbackFromSearchParams({ notice: "password-updated" })).toEqual(
      PRODUCT_NOTICES["password-updated"],
    );
  });

  it("resolves a product error code", () => {
    expect(productFeedbackFromSearchParams({ error: "session-not-found" })).toEqual(
      PRODUCT_ERRORS["session-not-found"],
    );
  });

  it("resolves a database error code by name", () => {
    const feedback = productFeedbackFromSearchParams({ error: "SESSION_FULL" });
    expect(feedback?.tone).toBe("error");
    expect(feedback?.message).toMatch(/filled up/i);
  });

  it("prefers the error over the notice", () => {
    const feedback = productFeedbackFromSearchParams({
      notice: "member-blocked",
      error: "NOT_AUTHORIZED",
    });
    expect(feedback?.message).toBe("You do not have permission to do that.");
  });

  it("returns a generic message for an unknown error code", () => {
    const feedback = productFeedbackFromSearchParams({ error: "TOTALLY_UNKNOWN" });
    expect(feedback?.tone).toBe("error");
    expect(feedback?.message).toMatch(/went wrong/i);
  });

  it("returns null when neither parameter is known", () => {
    expect(productFeedbackFromSearchParams({})).toBeNull();
    expect(productFeedbackFromSearchParams({ notice: "nope" })).toBeNull();
  });
});
