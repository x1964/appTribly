import Link from "next/link";
import { interestEmoji, interestLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { discoveryQueryString } from "../filters";
import type { DiscoveryFilters } from "@/types/domain";

/**
 * The interest quick chips under Discovery's search box.
 *
 * Each chip is a real link — `?interests=<value>` — so a narrowed list is a
 * shareable URL that works without JavaScript, and every selected chip stays
 * visible and removable. Suggestions come from the viewer's own profile
 * interests (real data, never invented "popular" picks); a hand-edited URL may
 * activate an interest the viewer does not have, and that chip is drawn too so
 * the active filter can always be cleared.
 */
export function DiscoveryInterestChips({
  suggestions,
  filters,
}: {
  suggestions: string[];
  filters: DiscoveryFilters;
}) {
  const values = [...new Set([...suggestions, ...filters.interests])];
  if (values.length === 0) return null;

  const chipHref = (value: string) => {
    const next = filters.interests.includes(value)
      ? filters.interests.filter((interest) => interest !== value)
      : [...filters.interests, value];
    return `/discover${discoveryQueryString(filters, { interests: next, page: 1 })}`;
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-slate-500">Try an interest:</span>
      {values.map((value) => {
        const active = filters.interests.includes(value);
        const emoji = interestEmoji(value);
        return (
          <Link
            key={value}
            href={chipHref(value)}
            aria-pressed={active}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
              active
                ? "bg-brand-600 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 shadow-xs hover:border-brand-300 hover:bg-brand-50/50 hover:text-brand-800",
            )}
          >
            {emoji ? <span aria-hidden="true">{emoji}</span> : null}
            {interestLabel(value)}
          </Link>
        );
      })}
    </div>
  );
}
