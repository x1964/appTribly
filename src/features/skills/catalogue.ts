import { SKILL_CATEGORIES } from "@/lib/constants";
import { skillCategoryLabel } from "@/lib/labels";
import type { SkillCategoryGroup, SkillOption } from "@/features/skills/types";

/**
 * Pure helpers over the skill catalogue.
 *
 * The database owns the catalogue (see supabase/seed.sql); these functions only
 * shape it for the UI and map submitted slugs back to ids, so they are easy to
 * unit test without a database.
 */

/** Groups skills for display, ordering categories the way the UI lists them. */
export function groupSkillsByCategory(skills: readonly SkillOption[]): SkillCategoryGroup[] {
  const groups = new Map<string, SkillOption[]>();

  for (const skill of skills) {
    const bucket = groups.get(skill.category);
    if (bucket) bucket.push(skill);
    else groups.set(skill.category, [skill]);
  }

  const knownOrder = SKILL_CATEGORIES.map((category) => category.value as string);

  const ordered = [...groups.keys()].sort((a, b) => {
    const indexA = knownOrder.indexOf(a);
    const indexB = knownOrder.indexOf(b);
    if (indexA === -1 && indexB === -1) return a.localeCompare(b);
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });

  return ordered.map((category) => ({
    category,
    label: skillCategoryLabel(category),
    skills: [...(groups.get(category) ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
  }));
}

/**
 * Maps submitted skill slugs to catalogue ids, ignoring anything that is not in
 * the catalogue. The database functions reject unknown ids, so this is a
 * formatting step rather than a security boundary — the caller's identity is
 * still re-derived server-side.
 */
export function skillIdsForSlugs(
  skills: readonly SkillOption[],
  slugs: readonly string[],
): string[] {
  if (slugs.length === 0) return [];
  const bySlug = new Map(skills.map((skill) => [skill.slug, skill.id]));
  const ids: string[] = [];
  for (const slug of slugs) {
    const id = bySlug.get(slug);
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Maps catalogue ids back to slugs (used when pre-selecting tag pickers). */
export function skillSlugsForIds(
  skills: readonly SkillOption[],
  ids: readonly string[],
): string[] {
  if (ids.length === 0) return [];
  const byId = new Map(skills.map((skill) => [skill.id, skill.slug]));
  const slugs: string[] = [];
  for (const id of ids) {
    const slug = byId.get(id);
    if (slug && !slugs.includes(slug)) slugs.push(slug);
  }
  return slugs;
}

/** Case-insensitive catalogue search used by the pickers' filter boxes. */
export function filterSkillCatalogue(
  skills: readonly SkillOption[],
  query: string,
): SkillOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...skills];
  return skills.filter(
    (skill) =>
      skill.name.toLowerCase().includes(needle) || skill.slug.toLowerCase().includes(needle),
  );
}

/**
 * Resolves submitted slugs against the catalogue.
 *
 * Returns `null` when at least one slug is unknown, which lets a Server Action
 * reject a tampered form instead of silently saving a shorter list of skills.
 */
export function resolveSkillSlugs(
  skills: readonly SkillOption[],
  slugs: readonly string[],
): { ids: string[]; slugs: string[] } | null {
  const unique = [...new Set(slugs)];
  const ids = skillIdsForSlugs(skills, unique);
  if (ids.length !== unique.length) return null;
  return { ids, slugs: unique };
}
