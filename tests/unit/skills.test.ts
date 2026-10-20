import { describe, expect, it } from "vitest";
import {
  filterSkillCatalogue,
  groupSkillsByCategory,
  resolveSkillSlugs,
  skillIdsForSlugs,
  skillSlugsForIds,
} from "@/features/skills/catalogue";
import type { SkillOption } from "@/features/skills/types";

const CATALOGUE: SkillOption[] = [
  { id: "1", slug: "typescript", name: "TypeScript", category: "language" },
  { id: "2", slug: "rust", name: "Rust", category: "language" },
  { id: "3", slug: "react", name: "React", category: "frontend" },
  { id: "4", slug: "figma", name: "Figma", category: "design" },
];

describe("resolveSkillSlugs", () => {
  it("maps known slugs to ids and returns the de-duplicated slugs", () => {
    expect(resolveSkillSlugs(CATALOGUE, ["rust", "react", "rust"])).toEqual({
      ids: ["2", "3"],
      slugs: ["rust", "react"],
    });
  });

  it("returns null when any slug is not in the catalogue", () => {
    expect(resolveSkillSlugs(CATALOGUE, ["rust", "cobol"])).toBeNull();
  });

  it("returns empties for no input", () => {
    expect(resolveSkillSlugs(CATALOGUE, [])).toEqual({ ids: [], slugs: [] });
  });
});

describe("skillIdsForSlugs / skillSlugsForIds", () => {
  it("maps in both directions, ignoring unknowns and duplicates", () => {
    expect(skillIdsForSlugs(CATALOGUE, ["figma", "unknown", "figma"])).toEqual(["4"]);
    expect(skillSlugsForIds(CATALOGUE, ["4", "missing", "1"])).toEqual(["figma", "typescript"]);
  });

  it("returns an empty array for no input", () => {
    expect(skillIdsForSlugs(CATALOGUE, [])).toEqual([]);
    expect(skillSlugsForIds(CATALOGUE, [])).toEqual([]);
  });
});

describe("groupSkillsByCategory", () => {
  it("orders categories the way the UI lists them and sorts names", () => {
    const groups = groupSkillsByCategory(CATALOGUE);
    expect(groups.map((group) => group.category)).toEqual(["language", "frontend", "design"]);
    expect(groups[0]?.label).toBe("Programming languages");
    expect(groups[0]?.skills.map((skill) => skill.name)).toEqual(["Rust", "TypeScript"]);
  });

  it("keeps unknown categories after known ones", () => {
    const groups = groupSkillsByCategory([
      ...CATALOGUE,
      { id: "9", slug: "x", name: "X", category: "zebra" },
    ]);
    expect(groups.at(-1)?.category).toBe("zebra");
  });
});

describe("filterSkillCatalogue", () => {
  it("matches name and slug case-insensitively", () => {
    expect(filterSkillCatalogue(CATALOGUE, "TYP").map((skill) => skill.slug)).toEqual([
      "typescript",
    ]);
    expect(filterSkillCatalogue(CATALOGUE, "fig").map((skill) => skill.slug)).toEqual(["figma"]);
  });

  it("returns everything for an empty query", () => {
    expect(filterSkillCatalogue(CATALOGUE, "  ")).toHaveLength(CATALOGUE.length);
  });
});
