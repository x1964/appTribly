import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLLABORATION_GOALS, SKILL_CATEGORIES } from "@/lib/constants";

/**
 * Guards for two pieces of the interest-first repositioning that are easy to
 * regress without noticing:
 *
 *   1. collaboration goals were generalised from a developer-only list. 0017
 *      widens the `profiles_collaboration_goals_valid` constraint, and it must
 *      keep accepting the original eight — a stored value is never invalidated.
 *   2. the *skills* catalogue is programming and technical skills. Its `language`
 *      group must not be presented as if it were spoken languages.
 */

const migrationSql = readFileSync(
  fileURLToPath(new URL("../../supabase/migrations/0017_general_collaboration_goals.sql", import.meta.url)),
  "utf8",
);

/** The values inside the `profiles_collaboration_goals_valid` array literal. */
function constraintValues(sql: string): string[] {
  const start = sql.indexOf("check (collaboration_goals <@ array[");
  const end = sql.indexOf("]::text[]);", start);
  const block = sql.slice(start, end);
  return [...block.matchAll(/'([^']+)'/g)].map((match) => match[1]!);
}

/** The eight developer-only modes the constraint accepted before 0017. */
const ORIGINAL_GOALS = [
  "pair_programming",
  "code_review",
  "study_group",
  "portfolio_feedback",
  "build_together",
  "mentoring",
  "networking",
  "open_source_contribution",
] as const;

describe("collaboration goals", () => {
  const sqlValues = constraintValues(migrationSql);
  const offeredValues = COLLABORATION_GOALS.map((goal) => goal.value);

  it("has no duplicate values", () => {
    expect(new Set(offeredValues).size).toBe(offeredValues.length);
  });

  it("keeps accepting every original developer goal", () => {
    for (const value of ORIGINAL_GOALS) {
      expect(sqlValues).toContain(value);
    }
  });

  it("accepts every goal the UI offers", () => {
    for (const value of offeredValues) {
      expect(sqlValues).toContain(value);
    }
  });

  it("has a non-empty label for every goal", () => {
    for (const goal of COLLABORATION_GOALS) {
      expect(goal.label.trim().length).toBeGreaterThan(0);
    }
  });

  it("keeps the technical goals a minority", () => {
    // Technology is one interest among many: most things to do together are
    // general, and the developer modes are only kept available.
    const general = offeredValues.filter(
      (value) => !ORIGINAL_GOALS.includes(value as (typeof ORIGINAL_GOALS)[number]),
    );
    expect(general.length).toBeGreaterThan(ORIGINAL_GOALS.length);
  });
});

describe("spoken languages and programming languages are not confused", () => {
  it("labels the coding catalogue as programming languages", () => {
    const language = SKILL_CATEGORIES.find((category) => category.value === "language");
    expect(language?.label).toBe("Programming languages");
  });
});
