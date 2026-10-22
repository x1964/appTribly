import { describe, expect, it } from "vitest";
import {
  collectFieldErrors,
  errorState,
  fieldErrorState,
  matchNamedError,
  matchNamedErrorName,
  successState,
  toUserMessage,
} from "@/lib/errors";

describe("matchNamedErrorName", () => {
  it("finds a named error inside a wrapped Postgres message", () => {
    expect(
      matchNamedErrorName('new row violates check: exception raised: SESSION_FULL (P0001)'),
    ).toBe("SESSION_FULL");
  });

  it("returns null when no known name is present", () => {
    expect(matchNamedErrorName("permission denied for table tribes")).toBeNull();
    expect(matchNamedErrorName(null)).toBeNull();
  });
});

describe("matchNamedError", () => {
  it("translates a known name into member-facing wording", () => {
    expect(matchNamedError("BLOCKED_RELATIONSHIP")).toBe("You cannot interact with this member.");
  });

  it("returns null for an unknown name", () => {
    expect(matchNamedError("SOMETHING_ELSE")).toBeNull();
  });
});

describe("toUserMessage", () => {
  it("prefers our named errors over raw driver text", () => {
    expect(toUserMessage({ message: "SESSION_CANCELLED" })).toBe(
      "This session has been cancelled by the host.",
    );
  });

  it("explains a username unique violation specifically", () => {
    expect(toUserMessage({ code: "23505", message: "duplicate key ... username" })).toBe(
      "That username is already taken.",
    );
  });

  it("maps other SQLSTATE codes generically", () => {
    expect(toUserMessage({ code: "23503", message: "fk violation" })).toBe(
      "That item is no longer available.",
    );
    expect(toUserMessage({ code: "42501", message: "denied" })).toBe(
      "You do not have permission to do that.",
    );
  });

  it("recognises network failures", () => {
    expect(toUserMessage({ message: "TypeError: fetch failed" })).toMatch(/could not reach/i);
  });

  it("falls back for unknown errors and null", () => {
    expect(toUserMessage({ code: "99999", message: "huh" }, "fallback")).toBe("fallback");
    expect(toUserMessage(null, "fallback")).toBe("fallback");
  });
});

describe("action state helpers", () => {
  it("builds error, field-error and success states", () => {
    expect(errorState("boom")).toEqual({ status: "error", message: "boom", fieldErrors: undefined });
    expect(fieldErrorState({ title: "bad" }).fieldErrors).toEqual({ title: "bad" });
    expect(successState("ok")).toEqual({ status: "success", message: "ok", fieldErrors: undefined });
  });
});

describe("collectFieldErrors", () => {
  it("keeps the first error per field and joins nested paths", () => {
    expect(
      collectFieldErrors([
        { path: ["title"], message: "first" },
        { path: ["title"], message: "second" },
        { path: ["interests", 0], message: "unknown interest" },
        { path: [], message: "whole form" },
      ]),
    ).toEqual({
      title: "first",
      "interests.0": "unknown interest",
      form: "whole form",
    });
  });
});
