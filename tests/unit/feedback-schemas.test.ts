import { describe, expect, it } from "vitest";
import { feedbackFormValues, feedbackSchema } from "@/features/feedback/schemas";
import { FEEDBACK_BODY_LENGTH } from "@/lib/constants";

describe("feedbackSchema", () => {
  it("trims the note before it reaches the database", () => {
    const parsed = feedbackSchema.safeParse({ body: "  The timer is great.  " });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.body).toBe("The timer is great.");
  });

  it("rejects an empty or whitespace-only note", () => {
    expect(feedbackSchema.safeParse({ body: "" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ body: "   \n\t " }).success).toBe(false);
  });

  it("accepts the limit and refuses one character past it", () => {
    expect(
      feedbackSchema.safeParse({ body: "a".repeat(FEEDBACK_BODY_LENGTH.max) }).success,
    ).toBe(true);
    expect(
      feedbackSchema.safeParse({ body: "a".repeat(FEEDBACK_BODY_LENGTH.max + 1) }).success,
    ).toBe(false);
  });

  it("reads a missing field as an empty string so the message is the field's own", () => {
    expect(feedbackFormValues(new FormData())).toEqual({ body: "" });
  });
});
