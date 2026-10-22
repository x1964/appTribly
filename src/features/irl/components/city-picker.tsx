import Link from "next/link";
import { MapPin } from "lucide-react";
import { irlCityHref } from "@/features/irl/filters";
import { IRL_CITIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * "Which city?"
 *
 * The reference draws one card per city: a pin, the city, and the country it
 * belongs to. The list is product configuration (`IRL_CITIES`), not a claim
 * about how many people or meetups exist — every count drawn beside a city
 * comes from the database.
 *
 * Choosing a city returns to the grid with that city in the URL, so the choice
 * is a shareable link and the browser's Back button works.
 */
export function CityPicker({ active }: { active: string }) {
  return (
    <ul className="space-y-3">
      {IRL_CITIES.map((city) => {
        const isActive = city.value === active;

        return (
          <li key={city.value}>
            <Link
              href={irlCityHref(city.value)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-26px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-md",
                isActive ? "ring-2 ring-brand-500" : "ring-slate-900/5",
              )}
            >
              <span
                aria-hidden="true"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800"
              >
                <MapPin className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-slate-900">{city.label}</span>
                <span className="block text-sm text-slate-500">{city.country}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
