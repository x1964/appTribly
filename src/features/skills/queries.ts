import "server-only";

import { cache } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SkillOption } from "@/features/skills/types";

/**
 * The curated skill catalogue.
 *
 * It is the single source of truth for profile skills, tribe tags and session
 * topics, so the pickers and the discovery filters can never drift apart.
 * Readable by every signed-in member; `cache()` shares one lookup per request.
 */
export const getSkillCatalogue = cache(async (): Promise<SkillOption[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("skills")
    .select("id, slug, name, category")
    .order("name");

  if (error) {
    console.error("[skills] failed to load the skill catalogue:", error.message);
    return [];
  }

  return data ?? [];
});

/** Look-up map for turning stored slugs into display names. */
export function skillNameBySlug(skills: readonly SkillOption[]): Map<string, string> {
  return new Map(skills.map((skill) => [skill.slug, skill.name]));
}
