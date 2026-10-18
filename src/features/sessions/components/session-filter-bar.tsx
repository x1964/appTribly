import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/form";
import { TagPicker } from "@/components/shared/tag-picker";
import { sessionQueryString } from "@/features/sessions/filters";
import { MAX_SESSION_TOPIC_TAGS, SESSION_FORMATS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { SkillCategoryGroup } from "@/features/skills/types";
import type { CoworkSessionFilters } from "@/types/domain";

const WHEN_TABS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "hosting", label: "Hosting" },
  { value: "joined", label: "Joined" },
] as const;

/**
 * Session directory controls.
 *
 * `when` is a set of links rather than a form field so switching views keeps the
 * search term, format and topics; the rest is a plain `GET` form, so a filtered
 * view is a shareable URL that works without JavaScript.
 */
export function SessionFilterBar({
  filters,
  tagGroups,
}: {
  filters: CoworkSessionFilters;
  tagGroups: SkillCategoryGroup[];
}) {
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Session views" className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
        {WHEN_TABS.map((tab) => {
          const active = filters.when === tab.value;
          return (
            <Link
              key={tab.value}
              href={`/sessions${sessionQueryString(filters, { when: tab.value, page: 1 })}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-md px-3 text-sm font-medium",
                active
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <form
        method="get"
        action="/sessions"
        className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5"
      >
        {filters.when !== "upcoming" ? (
          <input type="hidden" name="when" value={filters.when} />
        ) : null}

        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-56 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <label htmlFor="sessions-q" className="sr-only">
              Search sessions
            </label>
            <input
              id="sessions-q"
              name="q"
              type="search"
              defaultValue={filters.q ?? ""}
              placeholder="Search session titles and descriptions"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </div>
          <Button type="submit" variant="secondary">
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            Apply filters
          </Button>
          <ButtonLink href="/sessions" variant="ghost">
            Reset
          </ButtonLink>
        </div>

        <SelectField
          id="sessions-format"
          name="format"
          label="Format"
          options={SESSION_FORMATS.map((format) => ({ value: format.value, label: format.label }))}
          defaultValue={filters.format ?? ""}
          placeholder="Any format"
          className="sm:max-w-64"
        />

        <details
          className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
          open={filters.tags.length > 0}
        >
          <summary className="cursor-pointer text-sm font-medium text-slate-800">
            Filter by topic
            {filters.tags.length > 0 ? ` (${filters.tags.length} selected)` : ""}
          </summary>
          <div className="mt-3">
            <TagPicker
              name="tags"
              legend="Topics"
              groups={tagGroups}
              defaultSelectedSlugs={filters.tags}
              max={MAX_SESSION_TOPIC_TAGS}
              hint="A session matches when it carries any of the topics you pick."
              placeholder="Filter topics, for example Rust or Docker"
            />
          </div>
        </details>
      </form>
    </div>
  );
}
