import { describe, expect, it } from "vitest";
import {
  ACCOUNT_BIO_MAX,
  ACCOUNT_INTERESTS_MAX,
  accountProfileDefaults,
  birthDateLabel,
  isAccountGender,
  zodiacFor,
  zodiacFromSign,
} from "@/features/profiles/rules";
import {
  accountProfileFormValues,
  accountProfileSchema,
  interestsSchema,
} from "@/features/profiles/schemas";
import { INTEREST_OPTIONS } from "@/lib/constants";
import type { ProfileRow } from "@/types/domain";

const TODAY = "2026-10-19";

/**
 * The account editor's pure rules: the zodiac the profile derives from a birth
 * date, the row-to-defaults mapping, and the submission schema. None of these
 * touch the database — they are the wording and the shapes the screen and the
 * action share.
 */

describe("zodiacFor", () => {
  it("answers the sign for a date in the middle of a span", () => {
    expect(zodiacFor("2009-01-09")?.sign).toBe("Capricorn");
    expect(zodiacFor("1990-06-01")?.sign).toBe("Gemini");
    expect(zodiacFor("1985-11-30")?.sign).toBe("Sagittarius");
  });

  it("gets every boundary day right on both sides", () => {
    expect(zodiacFor("2000-01-19")?.sign).toBe("Capricorn");
    expect(zodiacFor("2000-01-20")?.sign).toBe("Aquarius");
    expect(zodiacFor("2000-02-18")?.sign).toBe("Aquarius");
    expect(zodiacFor("2000-02-19")?.sign).toBe("Pisces");
    expect(zodiacFor("2000-08-22")?.sign).toBe("Leo");
    expect(zodiacFor("2000-08-23")?.sign).toBe("Virgo");
    expect(zodiacFor("2000-12-21")?.sign).toBe("Sagittarius");
    expect(zodiacFor("2000-12-22")?.sign).toBe("Capricorn");
  });

  it("carries the glyph and the date range the card draws", () => {
    const virgo = zodiacFor("2009-09-01");
    expect(virgo?.glyph).toBe("♍");
    expect(virgo?.range).toBe("Aug 23 – Sep 22");
  });

  it("refuses anything that is not a real calendar date", () => {
    expect(zodiacFor("")).toBeNull();
    expect(zodiacFor(null)).toBeNull();
    expect(zodiacFor(undefined)).toBeNull();
    expect(zodiacFor("09/01/2009")).toBeNull();
    expect(zodiacFor("2009-02-30")).toBeNull();
    expect(zodiacFor("2009-13-01")).toBeNull();
  });
});

describe("zodiacFromSign", () => {
  it("turns the database's sign name into the same object the card draws", () => {
    expect(zodiacFromSign("Virgo")).toEqual({
      sign: "Virgo",
      glyph: "♍",
      range: "Aug 23 – Sep 22",
    });
  });

  it("returns null for a missing or unknown name", () => {
    expect(zodiacFromSign(null)).toBeNull();
    expect(zodiacFromSign("")).toBeNull();
    expect(zodiacFromSign("Ophiuchus")).toBeNull();
  });
});

describe("birthDateLabel", () => {
  it("writes a stored date in English without the reader's time zone", () => {
    expect(birthDateLabel("2009-09-01")).toBe("1 September 2009");
    expect(birthDateLabel("2009-01-09")).toBe("9 January 2009");
  });

  it("returns null for a missing or malformed value", () => {
    expect(birthDateLabel(null)).toBeNull();
    expect(birthDateLabel("")).toBeNull();
    expect(birthDateLabel("not a date")).toBeNull();
  });
});

describe("isAccountGender", () => {
  it("accepts exactly the stored values", () => {
    expect(isAccountGender("male")).toBe(true);
    expect(isAccountGender("female")).toBe(true);
    expect(isAccountGender("prefer_not_to_say")).toBe(true);
    expect(isAccountGender("")).toBe(false);
    expect(isAccountGender("other")).toBe(false);
    expect(isAccountGender(null)).toBe(false);
    expect(isAccountGender(undefined)).toBe(false);
  });
});

describe("accountProfileDefaults", () => {
  function row(
    overrides: Partial<ProfileRow> & { birth_date?: string | null } = {},
  ): ProfileRow & { birth_date?: string | null } {
    return {
      id: "11111111-2222-4333-8444-555555555555",
      username: "kareem",
      display_name: "Kareem Ibrahem",
      bio: null,
      interests: [],
      collaboration_goals: [],
      city: null,
      profile_visibility: "public",
      onboarding_completed_at: null,
      avatar_path: null,
      occupation: null,
      birth_date: null,
      gender: null,
      country: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      ...overrides,
    } as ProfileRow & { birth_date?: string | null };
  }

  it("maps a filled row into the editor's own shape", () => {
    const defaults = accountProfileDefaults(
      row({
        occupation: "Teacher",
        birth_date: "1995-04-02",
        gender: "male",
        country: "EG",
        city: "Alexandria",
        interests: ["photography", "reading", "hiking"],
        collaboration_goals: ["learn_together", "exchange_recommendations"],
        profile_visibility: "unlisted",
      }),
    );

    expect(defaults).toMatchObject({
      displayName: "Kareem Ibrahem",
      username: "kareem",
      occupation: "Teacher",
      birthDate: "1995-04-02",
      gender: "male",
      country: "EG",
      city: "Alexandria",
      interests: ["photography", "reading", "hiking"],
      collaborationGoals: ["learn_together", "exchange_recommendations"],
      profileVisibility: "unlisted",
    });
  });

  it("turns missing values into empty strings, never a stored blank", () => {
    expect(accountProfileDefaults(row())).toMatchObject({
      bio: "",
      occupation: "",
      birthDate: "",
      gender: "",
      country: "",
      city: "",
      collaborationGoals: [],
      profileVisibility: "public",
    });
  });

  it("ignores a stored gender the interface has no option for", () => {
    // An unrecognised value is treated as unanswered rather than drawn as a
    // selected button that does not exist.
    expect(accountProfileDefaults(row({ gender: "other" })).gender).toBe("");
  });
});

describe("accountProfileSchema", () => {
  function valid(overrides: Record<string, unknown> = {}) {
    return {
      displayName: "Kareem Ibrahem",
      username: "kareem",
      bio: "Developer & builder.",
      occupation: "Backend developer",
      birthDate: "1995-04-02",
      gender: "male",
      country: "EG",
      city: "Alexandria",
      collaborationGoals: ["learn_together"],
      profileVisibility: "public",
      ...overrides,
    };
  }

  const parse = (overrides: Record<string, unknown> = {}) =>
    accountProfileSchema({ currentUsername: "kareem", today: TODAY }).safeParse(valid(overrides));

  /**
   * Interests are no longer part of the account form — they are saved on their own
   * by the interest picker through `saveInterestsAction` — so their rules are
   * exercised against the schema that actually owns them.
   */
  const parseInterests = (interests: unknown) => interestsSchema().safeParse({ interests });

  it("accepts a filled submission", () => {
    const parsed = parse();
    expect(parsed.success).toBe(true);
  });

  it("turns an empty bio or occupation into null", () => {
    const parsed = parse({ bio: "   ", occupation: "" });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.bio).toBeNull();
      expect(parsed.data.occupation).toBeNull();
    }
  });

  it("refuses a birthday in the future", () => {
    const parsed = parse({ birthDate: "2027-01-01" });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((issue) => issue.path[0] === "birthDate")).toBe(true);
    }
  });

  it("accepts a birthday of today", () => {
    expect(parse({ birthDate: TODAY }).success).toBe(true);
  });

  it("refuses a date that is not on the calendar", () => {
    expect(parse({ birthDate: "2001-02-30" }).success).toBe(false);
  });

  it("requires a gender, a country and a city", () => {
    expect(parse({ gender: "" }).success).toBe(false);
    expect(parse({ country: "" }).success).toBe(false);
    expect(parse({ city: "" }).success).toBe(false);
  });

  it("refuses a country that is not an ISO code", () => {
    expect(parse({ country: "Egypt" }).success).toBe(false);
    expect(parse({ country: "eg" }).success).toBe(false);
  });

  it("asks for at least three interests and allows at most twelve", () => {
    expect(parseInterests(["photography", "reading"]).success).toBe(false);

    const twelve = [
      "photography",
      "reading",
      "hiking",
      "running",
      "cooking",
      "travel",
      "gaming",
      "chess",
      "yoga",
      "gardening",
      "pottery",
      "swimming",
    ];
    expect(twelve).toHaveLength(ACCOUNT_INTERESTS_MAX);
    expect(parseInterests(twelve).success).toBe(true);
    expect(parseInterests([...twelve, "skiing"]).success).toBe(false);
  });

  it("refuses an interest that is not in the catalogue", () => {
    expect(
      parseInterests(["photography", "reading", "not_a_real_interest"]).success,
    ).toBe(false);
  });

  it("accepts the general catalogue", () => {
    expect(parseInterests(["photography", "reading", "soccer"]).success).toBe(true);
    expect(parseInterests(["hiking", "cooking", "swimming"]).success).toBe(true);
    expect(parseInterests(["knitting", "bird_watching", "chess"]).success).toBe(true);
  });

  it("refuses the retired technology values", () => {
    expect(parseInterests(["photography", "reading", "web_development"]).success).toBe(false);
    expect(parseInterests(["photography", "reading", "coding"]).success).toBe(false);
  });

  it("carries a legacy value through a save but never offers it", () => {
    // `football` and `video_games` were valid before the catalogue moved on. A
    // member who still holds one must be able to save their other picks without
    // losing it — the database constraint accepts the legacy union — even though
    // the picker no longer draws a chip for it.
    expect(parseInterests(["photography", "reading", "football"]).success).toBe(true);
    expect(parseInterests(["photography", "reading", "video_games"]).success).toBe(true);

    // It remains unselectable: the picker can only offer the current catalogue.
    const offered: string[] = INTEREST_OPTIONS.map((option) => option.value);
    expect(offered).not.toContain("football");
    expect(offered).not.toContain("video_games");
  });

  it("keeps a legacy username valid and holds a change to today's rule", () => {
    const legacy = accountProfileSchema({ currentUsername: "old-name", today: TODAY }).safeParse(
      valid({ username: "old-name" }),
    );
    expect(legacy.success).toBe(true);

    // A *changed* name still has to satisfy the rule (no dashes).
    const changed = parse({ username: "old-name" });
    expect(changed.success).toBe(false);
  });

  it("caps the bio at the database's own limit", () => {
    expect(parse({ bio: "x".repeat(ACCOUNT_BIO_MAX) }).success).toBe(true);
    expect(parse({ bio: "x".repeat(ACCOUNT_BIO_MAX + 1) }).success).toBe(false);
  });

  it("accepts the collaboration goals it offers and caps the list at six", () => {
    expect(parse({ collaborationGoals: [] }).success).toBe(true);

    const six = [
      "learn_together",
      "explore_hobby",
      "book_club",
      "play_games",
      "practice_sport",
      "exchange_recommendations",
    ];
    expect(parse({ collaborationGoals: six }).success).toBe(true);
    expect(parse({ collaborationGoals: [...six, "networking"] }).success).toBe(false);
    expect(parse({ collaborationGoals: ["not_a_real_goal"] }).success).toBe(false);
  });

  it("requires a visibility the interface actually offers", () => {
    expect(parse({ profileVisibility: "private" }).success).toBe(true);
    expect(parse({ profileVisibility: "" }).success).toBe(false);
    expect(parse({ profileVisibility: "secret" }).success).toBe(false);
  });
});

describe("accountProfileFormValues", () => {
  it("reads the account fields the form posts, and ignores interests", () => {
    const form = new FormData();
    form.set("displayName", "Kareem Ibrahem");
    form.set("username", "kareem");
    form.set("bio", "");
    form.set("occupation", "");
    form.set("birthDate", "1995-04-02");
    form.set("gender", "male");
    form.set("country", "EG");
    form.set("city", "Alexandria");
    form.set("profileVisibility", "unlisted");
    form.append("collaborationGoals", "learn_together");
    form.append("collaborationGoals", "book_club");
    // The interests picker submits through its own action, so anything named
    // `interests` posted to this form must not be picked up here.
    form.append("interests", "web_development");

    expect(accountProfileFormValues(form)).toEqual({
      displayName: "Kareem Ibrahem",
      username: "kareem",
      bio: "",
      occupation: "",
      birthDate: "1995-04-02",
      gender: "male",
      country: "EG",
      city: "Alexandria",
      collaborationGoals: ["learn_together", "book_club"],
      profileVisibility: "unlisted",
    });
  });
});
