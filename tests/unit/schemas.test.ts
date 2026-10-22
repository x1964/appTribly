import { describe, expect, it } from "vitest";
import {
  emailSchema,
  passwordSchema,
  signUpSchema,
} from "@/features/auth/schemas";
import { profileSchema, usernameSchema } from "@/features/profiles/schemas";
import { sessionSchema, meetingLinkSchema } from "@/features/sessions/schemas";
import { tribeSchema } from "@/features/tribes/schemas";
import { reportSchema } from "@/features/safety/schemas";

const UUID = "11111111-2222-4333-8444-555555555555";

function sessionInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "Pair on the onboarding checklist",
    description: "Bring your laptop and we will fix the onboarding checklist together.",
    startsAt: "2026-05-01T10:00:00.000Z",
    durationMinutes: 60,
    format: "online",
    category: "coworking",
    city: "",
    locationText: "",
    capacity: 6,
    topicTags: [] as string[],
    coverKey: "",
    meetingUrl: "",
    ...overrides,
  };
}

describe("sessionSchema", () => {
  it("accepts a valid online session and normalises empty optionals to null", () => {
    const parsed = sessionSchema.safeParse(sessionInput());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.locationText).toBeNull();
      expect(parsed.data.meetingUrl).toBeNull();
    }
  });

  it("normalises an empty cover to null and accepts a shipped key", () => {
    const empty = sessionSchema.safeParse(sessionInput());
    expect(empty.success).toBe(true);
    if (empty.success) expect(empty.data.coverKey).toBeNull();

    const chosen = sessionSchema.safeParse(sessionInput({ coverKey: "coffee" }));
    expect(chosen.success).toBe(true);
    if (chosen.success) expect(chosen.data.coverKey).toBe("coffee");
  });

  it("rejects a cover that is not one of the shipped illustrations", () => {
    expect(sessionSchema.safeParse(sessionInput({ coverKey: "private-photo" })).success).toBe(
      false,
    );
  });

  it("accepts an in-person session with a public location and an area", () => {
    expect(
      sessionSchema.safeParse(
        sessionInput({
          format: "in_person",
          city: "Cairo",
          locationText: "Central library, meeting room 2",
        }),
      ).success,
    ).toBe(true);
  });

  it("rejects an in-person session without a location", () => {
    const parsed = sessionSchema.safeParse(
      sessionInput({ format: "in_person", city: "Cairo", locationText: "" }),
    );
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === "locationText")).toBe(true);
    }
  });

  it("rejects an in-person session without a city", () => {
    const parsed = sessionSchema.safeParse(
      sessionInput({ format: "in_person", city: "", locationText: "Central library" }),
    );
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === "city")).toBe(true);
    }
  });

  it("rejects a city on an online session", () => {
    const parsed = sessionSchema.safeParse(sessionInput({ city: "Cairo" }));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === "city")).toBe(true);
    }
  });

  it("defaults a missing activity kind to coworking and rejects an unknown one", () => {
    const parsed = sessionSchema.safeParse(sessionInput({ category: undefined }));
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.category).toBe("coworking");
    expect(sessionSchema.safeParse(sessionInput({ category: "astrology" })).success).toBe(false);
  });

  it("keeps a city under the length limit", () => {
    expect(
      sessionSchema.safeParse(
        sessionInput({
          format: "in_person",
          city: "c".repeat(81),
          locationText: "Central library",
        }),
      ).success,
    ).toBe(false);
  });

  it("rejects a location on an online session", () => {
    const parsed = sessionSchema.safeParse(sessionInput({ locationText: "Some cafe" }));
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === "locationText")).toBe(true);
    }
  });

  it("enforces the 15-minute duration grid", () => {
    expect(sessionSchema.safeParse(sessionInput({ durationMinutes: 45 })).success).toBe(true);
    expect(sessionSchema.safeParse(sessionInput({ durationMinutes: 37 })).success).toBe(false);
  });

  it("enforces the capacity bounds", () => {
    expect(sessionSchema.safeParse(sessionInput({ capacity: 2 })).success).toBe(true);
    expect(sessionSchema.safeParse(sessionInput({ capacity: 100 })).success).toBe(true);
    expect(sessionSchema.safeParse(sessionInput({ capacity: 1 })).success).toBe(false);
    expect(sessionSchema.safeParse(sessionInput({ capacity: 101 })).success).toBe(false);
  });

  it("requires a full https meeting link", () => {
    expect(
      sessionSchema.safeParse(sessionInput({ meetingUrl: "https://meet.example.com/room" })).success,
    ).toBe(true);
    expect(sessionSchema.safeParse(sessionInput({ meetingUrl: "http://meet.example.com" })).success).toBe(
      false,
    );
  });

  it("caps topics and rejects non-slug topics", () => {
    expect(sessionSchema.safeParse(sessionInput({ topicTags: ["rust", "react"] })).success).toBe(true);
    expect(
      sessionSchema.safeParse(sessionInput({ topicTags: ["a", "b", "c", "d", "e", "f", "g"] })).success,
    ).toBe(false);
    expect(sessionSchema.safeParse(sessionInput({ topicTags: ["Not A Slug"] })).success).toBe(false);
  });

  it("rejects an unparseable start time", () => {
    expect(sessionSchema.safeParse(sessionInput({ startsAt: "never" })).success).toBe(false);
  });
});

describe("meetingLinkSchema", () => {
  it("requires a session id and an https link", () => {
    expect(meetingLinkSchema.safeParse({ sessionId: UUID, meetingUrl: "https://x.example" }).success).toBe(
      true,
    );
    expect(meetingLinkSchema.safeParse({ sessionId: "nope", meetingUrl: "https://x.example" }).success).toBe(
      false,
    );
    expect(meetingLinkSchema.safeParse({ sessionId: UUID, meetingUrl: "ftp://x" }).success).toBe(false);
  });
});

describe("tribeSchema", () => {
  const valid = {
    name: "Cairo TypeScript",
    slug: "cairo-typescript",
    description: "A focused tribe for people writing TypeScript in and around Cairo.",
    category: "frontend",
    tags: ["typescript"],
    visibility: "public",
  };

  it("accepts a valid tribe", () => {
    expect(tribeSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects a reserved slug", () => {
    expect(tribeSchema.safeParse({ ...valid, slug: "new" }).success).toBe(false);
  });

  it("rejects a short description and an unknown category", () => {
    expect(tribeSchema.safeParse({ ...valid, description: "too short" }).success).toBe(false);
    expect(tribeSchema.safeParse({ ...valid, category: "astrology" }).success).toBe(false);
  });

  it("rejects too many tags", () => {
    const tags = Array.from({ length: 9 }, (_, index) => `tag-${index}`);
    expect(tribeSchema.safeParse({ ...valid, tags }).success).toBe(false);
  });
});

describe("reportSchema", () => {
  it("accepts a well-formed report and normalises empty details", () => {
    const parsed = reportSchema.safeParse({
      subjectType: "profile",
      subjectId: UUID,
      reason: "harassment",
      details: "",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.details).toBeNull();
  });

  it("rejects unknown subject types and reasons", () => {
    expect(
      reportSchema.safeParse({ subjectType: "universe", subjectId: UUID, reason: "spam", details: "" })
        .success,
    ).toBe(false);
    expect(
      reportSchema.safeParse({ subjectType: "tribe", subjectId: UUID, reason: "dislike", details: "" })
        .success,
    ).toBe(false);
  });

  it("rejects a non-uuid subject and over-long details", () => {
    expect(
      reportSchema.safeParse({ subjectType: "session", subjectId: "abc", reason: "spam", details: "" })
        .success,
    ).toBe(false);
    expect(
      reportSchema.safeParse({
        subjectType: "session",
        subjectId: UUID,
        reason: "spam",
        details: "x".repeat(1001),
      }).success,
    ).toBe(false);
  });
});

describe("profileSchema", () => {
  const valid = {
    displayName: "Ada Lovelace",
    username: "ada",
    bio: "",
    primaryRole: "full_stack_developer",
    experienceLevel: "",
    collaborationGoals: [] as string[],
    city: "",
    portfolioUrl: "",
    githubUrl: "",
    profileVisibility: "public",
  };

  it("accepts a minimal profile and normalises empties", () => {
    const parsed = profileSchema(null).safeParse(valid);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.experienceLevel).toBeNull();
      expect(parsed.data.bio).toBeNull();
    }
  });

  it("rejects a reserved or malformed username", () => {
    expect(usernameSchema().safeParse("discover").success).toBe(false);
    expect(usernameSchema().safeParse("ab").success).toBe(false);
    expect(usernameSchema().safeParse("-ada").success).toBe(false);
    expect(usernameSchema().safeParse("ada-lovelace").success).toBe(false);
    expect(usernameSchema().safeParse("Ada_1").success).toBe(true);
  });

  it("keeps a username that predates the current policy, but not a new one", () => {
    // A member named by the old email-prefix rule: dashes and up to 30
    // characters. They can save their profile as it is…
    expect(usernameSchema("ada-lovelace").safeParse("ada-lovelace").success).toBe(true);
    expect(usernameSchema("ada-lovelace").safeParse("Ada-Lovelace").success).toBe(true);

    // …but a *changed* username has to satisfy today's rule.
    const changed = usernameSchema("ada-lovelace").safeParse("ada-l");
    expect(changed.success).toBe(false);

    // And it is the stored value that decides, not whatever arrived: a different
    // legacy name is just a taken-looking username like any other.
    expect(usernameSchema("someone-else").safeParse("ada-lovelace").success).toBe(false);

    // No stored username (an account with no profile row) means no exception.
    expect(usernameSchema(null).safeParse("ada-lovelace").success).toBe(false);
    expect(usernameSchema(undefined).safeParse("ada_lovelace").success).toBe(true);
  });

  it("rejects a non-github githubUrl", () => {
    expect(profileSchema(null).safeParse({ ...valid, githubUrl: "https://gitlab.com/ada" }).success).toBe(
      false,
    );
    expect(profileSchema(null).safeParse({ ...valid, githubUrl: "https://github.com/ada" }).success).toBe(
      true,
    );
  });
});

describe("auth schemas", () => {
  it("normalises emails and rejects malformed ones", () => {
    expect(emailSchema.parse("  Ada@Example.com ")).toBe("ada@example.com");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });

  it("enforces the password policy", () => {
    expect(passwordSchema.safeParse("short1").success).toBe(false);
    expect(passwordSchema.safeParse("allletters").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(false);
    expect(passwordSchema.safeParse("correct1horse").success).toBe(true);
  });

  it("requires matching passwords on sign up", () => {
    const base = {
      displayName: "Ada",
      username: "ada_lovelace",
      email: "ada@example.com",
      password: "correct1horse",
    };
    expect(signUpSchema.safeParse({ ...base, confirmPassword: "correct1horse" }).success).toBe(true);
    const mismatch = signUpSchema.safeParse({ ...base, confirmPassword: "different1" });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues.some((issue) => issue.path[0] === "confirmPassword")).toBe(true);
    }
  });

  it("normalises the chosen username and keeps the chosen one, never the email", () => {
    const parsed = signUpSchema.safeParse({
      displayName: "Ada",
      username: "  Kareem_Dev ",
      email: "kareem123@example.com",
      password: "correct1horse",
      confirmPassword: "correct1horse",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.username).toBe("kareem_dev");
  });

  it("rejects a username that breaks the policy, with the reason", () => {
    const attempt = (username: string) =>
      signUpSchema.safeParse({
        displayName: "Ada",
        username,
        email: "ada@example.com",
        password: "correct1horse",
        confirmPassword: "correct1horse",
      });

    expect(attempt("ka").success).toBe(false);
    expect(attempt("kareem dev").success).toBe(false);
    expect(attempt("kareem.dev").success).toBe(false);
    expect(attempt("kareem-dev").success).toBe(false);
    expect(attempt("kareem@dev").success).toBe(false);
    expect(attempt("a".repeat(25)).success).toBe(false);
    expect(attempt("discover").success).toBe(false);
    expect(attempt("kareem_dev").success).toBe(true);
  });
});
