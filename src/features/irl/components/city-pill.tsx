import Link from "next/link";
import { ChevronDown, MapPin } from "lucide-react";
import { irlCityStepHref } from "@/features/irl/filters";

/**
 * The city line above the grid.
 *
 * The city is a filter on this screen rather than a separate step: the member is
 * choosing what to do here, and the city is the answer to "where". It is drawn as
 * one compact chip with the place's name and a chevron, not as a sentence:
 * "Meetups in Alexandria" as a chip and "Meetups in Alexandria" as a section
 * heading read as two different claims. Tapping the chip opens the city step,
 * which is the only place a city is chosen.
 */
export function CityPill({ city, label }: { city: string; label: string }) {
  return (
    <Link
      href={irlCityStepHref(city)}
      aria-label={`Change city. Currently ${label}.`}
      className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-slate-900/5 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors hover:bg-white hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
    >
      <MapPin aria-hidden="true" className="size-3.5 text-brand-700" />
      {label}
      <ChevronDown aria-hidden="true" className="size-3.5 text-slate-400" />
    </Link>
  );
}
