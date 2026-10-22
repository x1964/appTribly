import Link from "next/link";
import { MapPin } from "lucide-react";
import { irlCityStepHref } from "@/features/irl/filters";

/**
 * The city line above the grid.
 *
 * The reference draws the city as one centred, tappable line above the cards,
 * because the city is a filter on this screen rather than a separate step: the
 * member is choosing what to do here, and the city is the answer to "where".
 * Tapping it opens the city step, which is the only place a city is chosen.
 */
export function CityPill({ city, label }: { city: string; label: string }) {
  return (
    <Link
      href={irlCityStepHref(city)}
      aria-label={`Change city. Meetups in ${label}.`}
      className="mx-auto inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-bold text-brand-800 transition-colors hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
    >
      <MapPin aria-hidden="true" className="size-4" />
      Meetups in {label}
    </Link>
  );
}
