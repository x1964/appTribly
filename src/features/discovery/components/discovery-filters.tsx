import { Search, SlidersHorizontal } from "lucide-react";
import { CheckboxGroup, SelectField, TextField } from "@/components/ui/form";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  COLLABORATION_GOALS,
  EXPERIENCE_LEVELS,
  PRIMARY_ROLES,
  interestOptionsByGroup,
} from "@/lib/constants";
import type { SkillCategoryGroup } from "@/features/skills/types";
import type { DiscoveryFilters } from "@/types/domain";

/**
 * Discovery filter bar.
 *
 * A plain `GET` form, so filters live in the URL: results are shareable,
 * bookmarkable, work without JavaScript and survive a refresh. Skill checkboxes
 * are grouped exactly like the profile picker, so members recognise them.
 */
export function DiscoveryFilters({
  filters,
  skillGroups,
  total,
  isFiltered,
}: {
  filters: DiscoveryFilters;
  skillGroups: SkillCategoryGroup[];
  total: number;
  isFiltered: boolean;
}) {
  const roleOptions = PRIMARY_ROLES.map((role) => ({ value: role.value, label: role.label }));
  const experienceOptions = EXPERIENCE_LEVELS.map((level) => ({
    value: level.value,
    label: level.label,
  }));
  const interestGroups = interestOptionsByGroup();

  return (
    <form method="get" action="/discover" className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="discover-q" className="text-sm font-medium text-slate-800">
          Search members
        </label>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              id="discover-q"
              name="q"
              type="search"
              defaultValue={filters.q ?? ""}
              placeholder="Name, username, bio or city"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </div>
          <Button type="submit" variant="secondary">
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Apply filters
          </Button>
          {isFiltered ? (
            <ButtonLink href="/discover" variant="ghost">
              Clear all
            </ButtonLink>
          ) : null}
        </div>
      </div>

      <details
        className="rounded-lg border border-brand-200 bg-brand-50/40 p-3"
        open={filters.interests.length > 0}
      >
        <summary className="cursor-pointer text-sm font-medium text-slate-800">
          Filter by interest
          {filters.interests.length > 0 ? ` (${filters.interests.length} selected)` : ""}
        </summary>

        <div className="mt-3 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-col gap-4">
            {interestGroups.map((group) => (
              <fieldset key={group.value}>
                <legend className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  {group.label}
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {group.options.map((option) => {
                    const checked = filters.interests.includes(option.value);
                    return (
                      <label
                        key={option.value}
                        className={
                          checked
                            ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-brand-600 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800"
                            : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-400"
                        }
                      >
                        <input
                          type="checkbox"
                          name="interests"
                          value={option.value}
                          defaultChecked={checked}
                          className="sr-only"
                        />
                        <span aria-hidden="true">{option.emoji}</span>
                        {option.label}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </div>
      </details>

      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          id="discover-role"
          name="role"
          label="Primary role"
          options={roleOptions}
          defaultValue={filters.role ?? ""}
          placeholder="Any role"
        />
        <SelectField
          id="discover-experience"
          name="experience"
          label="Experience"
          options={experienceOptions}
          defaultValue={filters.experience ?? ""}
          placeholder="Any level"
        />
        <TextField
          id="discover-city"
          name="city"
          label="City or area"
          defaultValue={filters.city ?? ""}
          placeholder="For example Cairo"
        />
      </div>

      <CheckboxGroup
        name="goals"
        legend="Looking to collaborate with"
        hint="Pick what you want to do together. Members matching any of these match the filter."
        options={COLLABORATION_GOALS}
        selected={filters.goals}
        variant="chips"
      />

      <details
        className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
        open={filters.skills.length > 0}
      >
        <summary className="cursor-pointer text-sm font-medium text-slate-800">
          Filter by skill
          {filters.skills.length > 0 ? ` (${filters.skills.length} selected)` : ""}
        </summary>

        <div className="mt-3 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-col gap-4">
            {skillGroups.map((group) => (
              <fieldset key={group.category}>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {group.label}
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {group.skills.map((skill) => {
                    const checked = filters.skills.includes(skill.slug);
                    return (
                      <label
                        key={skill.id}
                        className={
                          checked
                            ? "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-brand-600 bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800"
                            : "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-400"
                        }
                      >
                        <input
                          type="checkbox"
                          name="skills"
                          value={skill.slug}
                          defaultChecked={checked}
                          className="size-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
                        />
                        {skill.name}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        </div>
      </details>

      <p className="text-xs text-slate-500" role="status" aria-live="polite">
        {total} {total === 1 ? "member" : "members"} match{" "}
        {isFiltered ? "these filters" : "discovery so far"}.
      </p>
    </form>
  );
}
