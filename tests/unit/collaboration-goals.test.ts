import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLLABORATION_GOALS } from "@/lib/constants";

/**
 * Guard for the collaboration-goal list.
 *
 * 0031 narrows `profiles_collaboration_goals_valid` to the general "things to do
 * together" vocabulary and removes the developer-only modes. The list in
 * `constants.ts` and the constraint have to stay identical, because a value the
 * interface offers and the database rejects is a save that can only fail.
 */

const migrationSql = readFileSync(
  fileURLToPath(new URL("../../supabase/migrations/0031_remove_tech_catalogue.sql", import.meta.url)),
  "utf8",
);

/** The values inside the `profiles_collaboration_goals_valid` array literal. */
function constraintValues(sql: string): string[] {
  const start = sql.indexOf("check (collaboration_goals <@ array[");
  const end = sql.indexOf("]::text[]);", start);
  const block = sql.slice(start, end);
  return [...block.matchAll(/'([^']+)'/g)].map((match) => match[1]!);
}

/** The developer-only modes 0031 removes. */
const REMOVED_GOALS = [
  "pair_programming",
  "code_review",
  "open_source_contribution",
  "portfolio_feedback",
] as const;

describe("collaboration goals", () => {
  const sqlValues = constraintValues(migrationSql);
  const offeredValues = COLLABORATION_GOALS.map((goal) => goal.value);

  it("has no duplicate values", () => {
    expect(new Set(offeredValues).size).toBe(offeredValues.length);
  });

  it("accepts every goal the UI offers", () => {
    for (const value of offeredValues) {
      expect(sqlValues).toContain(value);
    }
  });

  it("offers nothing the database would reject", () => {
    expect(sqlValues.sort()).toEqual(offeredValues.sort());
  });

  it("no longer offers the developer-only modes", () => {
    for (const value of REMOVED_GOALS) {
      expect(offeredValues).not.toContain(value);
      expect(sqlValues).not.toContain(value);
    }
  });

  it("has a non-empty label for every goal", () => {
    for (const goal of COLLABORATION_GOALS) {
      expect(goal.label.trim().length).toBeGreaterThan(0);
    }
  });
});
