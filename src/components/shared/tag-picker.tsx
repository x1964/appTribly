"use client";

import { useId, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { filterSkillCatalogue, groupSkillsByCategory } from "@/features/skills/catalogue";
import type { SkillCategoryGroup } from "@/features/skills/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

/**
 * Searchable, grouped selector over the skill catalogue, used for profile
 * skills, tribe tags and session topics.
 *
 * Real checkboxes named after the field, with the catalogue *slug* as the value,
 * so the form still submits without JavaScript and the server can re-validate
 * every slug against the catalogue. Client state adds the filter box, the
 * selected chips and the maximum-selection guard only.
 */
export function TagPicker({
  name,
  legend,
  groups,
  defaultSelectedSlugs,
  max,
  hint,
  error,
  placeholder = "Filter the catalogue",
}: {
  name: string;
  legend: string;
  groups: SkillCategoryGroup[];
  defaultSelectedSlugs: string[];
  max: number;
  hint?: string;
  error?: string;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>(defaultSelectedSlugs);
  const filterId = useId();

  const visibleGroups = useMemo(() => {
    const all = groups.flatMap((group) => group.skills);
    return groupSkillsByCategory(filterSkillCatalogue(all, query));
  }, [groups, query]);

  const atLimit = selected.length >= max;
  const nameBySlug = useMemo(
    () => new Map(groups.flatMap((group) => group.skills).map((skill) => [skill.slug, skill.name])),
    [groups],
  );

  const toggle = (slug: string) => {
    setSelected((current) =>
      current.includes(slug)
        ? current.filter((value) => value !== slug)
        : current.length >= max
          ? current
          : [...current, slug],
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-slate-800">{legend}</span>
        <Badge tone={atLimit ? "warning" : "neutral"}>
          {selected.length} of {max} selected
        </Badge>
      </div>

      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}

      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
        />
        <label htmlFor={filterId} className="sr-only">
          {`Filter ${legend}`}
        </label>
        <input
          id={filterId}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
        />
      </div>

      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((slug) => (
            <span
              key={slug}
              className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 ring-1 ring-brand-200"
            >
              {nameBySlug.get(slug) ?? slug}
              <button
                type="button"
                onClick={() => toggle(slug)}
                className="rounded-full p-0.5 hover:bg-brand-100"
                aria-label={`Remove ${nameBySlug.get(slug) ?? slug}`}
              >
                <X aria-hidden="true" className="size-3" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <div
        className={cn(
          "max-h-72 overflow-y-auto rounded-lg border bg-white p-3",
          error ? "border-red-400" : "border-slate-200",
        )}
      >
        {visibleGroups.length === 0 ? (
          <p className="p-2 text-sm text-slate-500">No catalogue entries match “{query}”.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {visibleGroups.map((group) => (
              <fieldset key={group.category}>
                <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {group.label}
                </legend>
                <div className="flex flex-wrap gap-1.5">
                  {group.skills.map((skill) => {
                    const isSelected = selected.includes(skill.slug);
                    const isDisabled = !isSelected && atLimit;

                    return (
                      <label
                        key={skill.id}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                          isSelected
                            ? "border-brand-600 bg-brand-50 text-brand-800"
                            : "border-slate-300 bg-white text-slate-600 hover:border-slate-400",
                          isDisabled && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <input
                          type="checkbox"
                          name={name}
                          value={skill.slug}
                          checked={isSelected}
                          disabled={isDisabled}
                          onChange={() => toggle(skill.slug)}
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
        )}
      </div>

      {atLimit ? (
        <p className="text-xs text-amber-700">
          You have reached the limit of {max}. Remove one to add another.
        </p>
      ) : null}

      {error ? <p className="text-xs font-medium text-red-600">{error}</p> : null}
    </div>
  );
}
