import Link from "next/link";
import { MapPin } from "lucide-react";
import { irlActivityHref, irlCityHref } from "@/features/irl/filters";
import { IRL_CITIES } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The city control.
 *
 * It is a row of real links, not a dropdown: the city is part of the URL, so
 * switching is one tap, the browser's Back button works, and the choice survives
 * a refresh. On an activity screen it keeps the member on the same activity in
 * the other city, which is the comparison they are usually making.
 */
export function CitySwitcher({ active, activity }: { active: string; activity?: string }) {
  const href = (city: string) =>
    activity ? irlActivityHref(city, activity) : irlCityHref(city);

  return (
    <nav aria-label="City" className="flex flex-wrap items-center justify-center gap-1.5">
      {IRL_CITIES.map((city) => {
        const isActive = city.value === active;

        return (
          <Link
            key={city.value}
            href={href(city.value)}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition sm:h-9 sm:px-3",
              isActive
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-900/5 hover:bg-slate-50",
            )}
          >
            <MapPin aria-hidden="true" className="size-3.5" />
            {city.label}
          </Link>
        );
      })}
    </nav>
  );
}
