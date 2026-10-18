/**
 * Skill catalogue types.
 *
 * Shared by every feature that lets a member pick skills: the profile editor,
 * tribe tags and session topics. No `server-only` import here, so the client-side
 * pickers can use the same shapes.
 */

/** One row of the curated skill catalogue (`public.skills`). */
export type SkillOption = {
  id: string;
  slug: string;
  name: string;
  category: string;
};

/** Catalogue entries grouped for display, in the order of SKILL_CATEGORIES. */
export type SkillCategoryGroup = {
  category: string;
  label: string;
  skills: SkillOption[];
};
