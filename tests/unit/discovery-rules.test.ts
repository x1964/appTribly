import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  communityCategoriesForInterests,
  interestGroupOf,
  sharedInterestExplanation,
} from "@/features/discovery/rules";
import {
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
  TRIBE_CATEGORIES,
  interestOptionsByGroup,
} from "@/lib/constants";

/**
 * The pieces that make Tribly interest-first: the explanation a discovery card
 * shows, the interest -> community-category mapping, and the guarantee that the
 * catalogue in TypeScript and the CHECK constraint in SQL are the same list.
 */

describe("sharedInterestExplanation", () => {
  it("says nothing when nothing is shared", () => {
    expect(sharedInterestExplanation(null)).toBeNull();
    expect(sharedInterestExplanation([])).toBeNull();
    expect(sharedInterestExplanation(["", undefined as unknown as string])).toBeNull();
  });

  it("names the interests that are actually shared, never a score", () => {
    expect(sharedInterestExplanation(["photography"])).toBe("You both enjoy Photography");
    expect(sharedInterestExplanation(["reading", "hiking"])).toBe(
      "You both enjoy Reading and Hiking",
    );
  });

  it("counts when there are more than two, and still names two of them", () => {
    expect(sharedInterestExplanation(["soccer", "gaming", "cooking", "travel"])).toBe(
      "You share 4 interests, including Soccer and Gaming",
    );
  });

  it("still names a legacy interest that is no longer selectable", () => {
    // A member who picked an interest from an earlier catalogue keeps it, and the
    // explanation must read as words rather than as a stored slug.
    expect(sharedInterestExplanation(["football"])).toBe("You both enjoy Football");
  });

  it("does not invent a name for a value it does not know", () => {
    // An unknown value should still read as a human string rather than crash.
    expect(sharedInterestExplanation(["not_a_real_interest"])).toBe(
      "You both enjoy Not A Real Interest",
    );
  });
});

describe("interestGroupOf", () => {
  it("maps a catalogue value to its group", () => {
    expect(interestGroupOf("photography")).toBe("arts");
    expect(interestGroupOf("gaming")).toBe("games");
  });

  it("returns null for an unknown value", () => {
    expect(interestGroupOf("not_a_real_interest")).toBeNull();
  });
});

describe("communityCategoriesForInterests", () => {
  it("maps interests to community categories, de-duplicated and in order", () => {
    expect(communityCategoriesForInterests(["photography", "reading", "hiking"])).toEqual([
      "art",
      "books",
      "outdoors",
    ]);
  });

  it("collapses several interests in one group to one community category", () => {
    expect(communityCategoriesForInterests(["running", "tennis", "swimming"])).toEqual(["sports"]);
  });

  it("ignores unknown interests rather than guessing a category", () => {
    expect(communityCategoriesForInterests(["not_a_real_interest"])).toEqual([]);
  });
});

describe("the interest catalogue", () => {
  it("has unique values and every option belongs to a declared group", () => {
    const values = INTEREST_OPTIONS.map((option) => option.value);
    expect(new Set(values).size).toBe(values.length);

    const groups = new Set(INTEREST_GROUPS.map((group) => group.value));
    for (const option of INTEREST_OPTIONS) {
      expect(groups.has(option.group)).toBe(true);
    }
  });

  it("is interest-first — there is no technology group at all", () => {
    expect(INTEREST_GROUPS.some((group) => group.value === ("technology" as string))).toBe(false);
    expect(INTEREST_OPTIONS.some((option) => (option.value as string) === "coding")).toBe(false);
    expect(INTEREST_OPTIONS.some((option) => (option.value as string) === "web_development")).toBe(
      false,
    );
  });

  it("groups the catalogue without losing or duplicating an option", () => {
    const grouped = interestOptionsByGroup().flatMap((group) => group.options);
    expect(grouped.map((option) => option.value).sort()).toEqual(
      INTEREST_OPTIONS.map((option) => option.value).sort(),
    );
  });

  it("keeps community categories unique", () => {
    const values = TRIBE_CATEGORIES.map((category) => category.value);
    expect(new Set(values).size).toBe(values.length);
  });
});

/**
 * The database mirrors these lists. If a value is added here and not in the
 * migration, every insert that uses it fails at runtime with a constraint error —
 * so the two are compared directly instead of being trusted to stay in step.
 */
describe("the SQL constraint mirrors the TypeScript catalogue", () => {
  const sql = readFileSync(
    fileURLToPath(new URL("../../supabase/migrations/0031_remove_tech_catalogue.sql", import.meta.url)),
    "utf8",
  );

  it("recognises every selectable interest value", () => {
    for (const option of INTEREST_OPTIONS) {
      expect(sql).toContain(`'${option.value}'`);
    }
  });

  it("recognises every community category", () => {
    for (const category of TRIBE_CATEGORIES) {
      expect(sql).toContain(`'${category.value}'`);
    }
  });
});
