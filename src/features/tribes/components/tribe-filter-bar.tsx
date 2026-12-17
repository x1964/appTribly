import { Search, SlidersHorizontal } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SelectField } from "@/components/ui/form";
import { TRIBE_CATEGORIES } from "@/lib/constants";
import type { TribeFilters } from "@/types/domain";

/**
 * Tribe directory filters: a plain `GET` form, so a filtered view is a shareable
 * URL and works without JavaScript.
 */
export function TribeFilterBar({ filters }: { filters: TribeFilters }) {
  return (
    <form
      method="get"
      action="/tribes"
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          />
          <label htmlFor="tribes-q" className="sr-only">
            Search tribes
          </label>
          <input
            id="tribes-q"
            name="q"
            type="search"
            defaultValue={filters.q ?? ""}
            placeholder="Search tribe names and descriptions"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
          />
        </div>
        <Button type="submit" variant="secondary">
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          Apply filters
        </Button>
        <ButtonLink href="/tribes" variant="ghost">
          Reset
        </ButtonLink>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          id="tribes-category"
          name="category"
          label="Category"
          options={TRIBE_CATEGORIES.map((category) => ({
            value: category.value,
            label: category.label,
          }))}
          defaultValue={filters.category ?? ""}
          placeholder="Any category"
        />

        <SelectField
          id="tribes-membership"
          name="membership"
          label="My membership"
          options={[
            { value: "all", label: "All communities" },
            { value: "joined", label: "Communities I am in" },
            { value: "invited", label: "Invitations to answer" },
            { value: "owned", label: "Communities I own" },
          ]}
          defaultValue={filters.membership}
        />

        <SelectField
          id="tribes-sort"
          name="sort"
          label="Sort by"
          options={[
            { value: "recommended", label: "Recommended for you" },
            { value: "newest", label: "Newest first" },
            { value: "members", label: "Most members" },
            { value: "name", label: "Name (A–Z)" },
          ]}
          defaultValue={filters.sort}
        />
      </div>
    </form>
  );
}
