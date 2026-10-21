import Link from "next/link";
import { ChevronDown, MapPin, SlidersHorizontal } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/form";
import { TagPicker } from "@/components/shared/tag-picker";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import {
  EMPTY_SESSION_FILTERS,
  irlQueryString,
  sessionQueryString,
} from "@/features/sessions/filters";
import {
  MAX_SESSION_TOPIC_TAGS,
  SESSION_CATEGORIES,
  SESSION_DATE_WINDOWS,
  SESSION_FORMATS,
} from "@/lib/constants";
import { sessionCategoryLabel } from "@/lib/labels";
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
 * Discovery controls for the event list.
 *
 * `when` and the activity chips are links rather than form fields, so switching
 * between them keeps the search term, area and date window, and every view is a
 * shareable URL that works without JavaScript. The remaining controls live in a
 * collapsed panel: the reference page keeps its first screen to the title,
 * search, view switcher and the list, so the full filter form opens only when a
 * member asks for it or when one of its filters is already active.
 */
export function SessionFilterBar({
  filters,
  tagGroups,
  cities,
  irl,
}: {
  filters: CoworkSessionFilters;
  tagGroups: SkillCategoryGroup[];
  cities: string[];
  irl: boolean;
}) {
  const hrefFor = (
    overrides: Parameters<typeof sessionQueryString>[1] = {},
  ): string => `/sessions${irl ? irlQueryString(filters, overrides) : sessionQueryString(filters, overrides)}`;

  const resetFilters = {
    ...EMPTY_SESSION_FILTERS,
    format: irl ? ("in_person" as const) : null,
    when: filters.when,
    // Resetting the narrowing filters should not throw the reader out of the
    // calendar month or the schedule they were looking at.
    view: filters.view,
    month: filters.month,
  };
  const resetHref = `/sessions${
    irl ? irlQueryString(resetFilters) : sessionQueryString(resetFilters)
  }`;
  const showUpcomingControls = filters.when === "upcoming";

  // The search lives in the page header, so it is not counted here. The panel
  // opens on a real narrowing filter, not merely because a search term exists.
  const panelFilterCount =
    (!irl && filters.format ? 1 : 0) +
    (filters.category ? 1 : 0) +
    (filters.city ? 1 : 0) +
    (showUpcomingControls && filters.within !== "any" ? 1 : 0) +
    (showUpcomingControls && filters.openOnly ? 1 : 0) +
    (filters.tags.length > 0 ? 1 : 0);

  return (
    <div id="meetups" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label={irl ? "Meetup views" : "Event views"} className="flex gap-1 overflow-x-auto">
          {WHEN_TABS.map((tab) => {
            const active = filters.when === tab.value;
            return (
              <Link
                key={tab.value}
                href={hrefFor({
                  when: tab.value,
                  page: 1,
                  // The date window and seat filter belong to the upcoming
                  // view; carrying them into "Past" would hide rows for a
                  // reason the page no longer shows.
                  ...(tab.value === "upcoming" ? {} : { within: "any" as const, openOnly: false }),
                })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold transition-colors",
                  active
                    ? "border-transparent bg-brand-500 text-brand-950"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        {irl ? (
          <Link
            href="/sessions"
            className="w-fit text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
          >
            Looking for online sessions too? See all events
          </Link>
        ) : null}
      </div>

      <details
        open={panelFilterCount > 0}
        className="group rounded-2xl border border-slate-200 bg-white"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-2">
            <SlidersHorizontal aria-hidden="true" className="size-4 text-slate-500" />
            Filters
            {panelFilterCount > 0 ? (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
                {panelFilterCount}
              </span>
            ) : null}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 text-slate-400 transition-transform group-open:rotate-180"
          />
        </summary>

        <form
          method="get"
          action="/sessions"
          className="flex flex-col gap-4 border-t border-slate-100 p-4 sm:p-5"
        >
          {filters.when !== "upcoming" ? (
            <input type="hidden" name="when" value={filters.when} />
          ) : null}
          {/* The IRL lens fixes the format; the events list keeps its format
              control below, and a hidden duplicate here would override the
              member's new choice. */}
          {irl ? <input type="hidden" name="format" value="in_person" /> : null}
          {filters.category ? (
            <input type="hidden" name="category" value={filters.category} />
          ) : null}
          {/* The search field now lives in the page header; keep the term when
              the member applies a different area or format. */}
          {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
          {filters.view !== "cards" ? (
            <input type="hidden" name="view" value={filters.view} />
          ) : null}
          {filters.month ? <input type="hidden" name="month" value={filters.month} /> : null}

          <div className="flex flex-col gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              Activity
            </p>
            <div
              role="group"
              aria-label={irl ? "Filter meetups by activity" : "Filter events by activity"}
              className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0"
            >
              <Link
                href={hrefFor({ category: null, page: 1 })}
                aria-current={filters.category === null ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium",
                  filters.category === null
                    ? "border-brand-300 bg-brand-50 text-brand-900"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                All activities
              </Link>

              {SESSION_CATEGORIES.map((category) => {
                const active = filters.category === category.value;
                return (
                  <Link
                    key={category.value}
                    href={hrefFor({ category: category.value, page: 1 })}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium",
                      active
                        ? "border-brand-300 bg-brand-50 text-brand-900"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                    )}
                  >
                    <SessionCategoryIcon category={category.value} className="size-4" />
                    {sessionCategoryLabel(category.value)}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className={cn("grid gap-3 sm:grid-cols-2", irl ? "lg:grid-cols-2" : "lg:grid-cols-3")}>
            <div>
              <label htmlFor="sessions-city" className="text-sm font-medium text-slate-800">
                Area
              </label>
              <div className="relative mt-1.5">
                <MapPin
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                />
                <select
                  id="sessions-city"
                  name="city"
                  defaultValue={filters.city ?? ""}
                  className="min-h-10 w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-base text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
                >
                  <option value="">Any area</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                  {filters.city && !cities.includes(filters.city) ? (
                    <option value={filters.city}>{filters.city}</option>
                  ) : null}
                </select>
              </div>
            </div>

            {showUpcomingControls ? (
              <SelectField
                id="sessions-within"
                name="within"
                label="When"
                options={SESSION_DATE_WINDOWS.map((window) => ({
                  value: window.value,
                  label: window.label,
                }))}
                defaultValue={filters.within}
              />
            ) : null}

            {!irl ? (
              <SelectField
                id="sessions-format"
                name="format"
                label="Format"
                options={SESSION_FORMATS.map((format) => ({
                  value: format.value,
                  label: format.label,
                }))}
                defaultValue={filters.format ?? ""}
                placeholder="Any format"
              />
            ) : null}
          </div>

          {showUpcomingControls ? (
            <label className="flex min-h-10 w-fit cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 px-3 text-sm text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                name="open"
                value="1"
                defaultChecked={filters.openOnly}
                className="size-4 rounded border-slate-300 text-brand-700 focus:ring-brand-500/40"
              />
              {irl ? "Only meetups with a free seat" : "Only sessions with a free seat"}
            </label>
          ) : null}

          <details
            className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
            open={filters.tags.length > 0}
          >
            <summary className="cursor-pointer text-sm font-medium text-slate-800">
              Narrow by topic
              {filters.tags.length > 0 ? ` (${filters.tags.length} selected)` : ""}
            </summary>
            <div className="mt-3">
              <TagPicker
                name="tags"
                legend="Topics"
                groups={tagGroups}
                defaultSelectedSlugs={filters.tags}
                max={MAX_SESSION_TOPIC_TAGS}
                hint="A meetup matches when it carries any of the topics you pick."
                placeholder="Filter topics, for example Rust or Docker"
              />
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="secondary" size="sm">
              <SlidersHorizontal aria-hidden="true" className="size-4" />
              Apply filters
            </Button>
            <ButtonLink href={resetHref} variant="ghost" size="sm">
              Reset
            </ButtonLink>
          </div>
        </form>
      </details>
    </div>
  );
}
