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
 *
 * `basePath` exists for the home page: the discovery section there must stay on
 * `/feed` when the city changes, because that is the screen the counts belong
 * to. Everywhere else the IRL routes own the links.
 */
export function CitySwitcher({
  active,
  activity,
  basePath,
  align = "center",
}: {
  /** The selected city value, or an empty string when none is chosen yet. */
  active: string;
  activity?: string;
  /** Keep the switch on this route instead of the IRL hub. */
  basePath?: string;
  align?: "center" | "start";
}) {
  const href = (city: string) =>
    basePath
      ? `${basePath}?city=${encodeURIComponent(city)}`
      : activity
        ? irlActivityHref(city, activity)
        : irlCityHref(city);

  return (
    <nav
      aria-label="City"
      className={cn(
        "flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        align === "center" ? "justify-start sm:justify-center" : "justify-start",
      )}
    >
      {IRL_CITIES.map((city) => {
        const isActive = city.value === active;

        return (
          <Link
            key={city.value}
            href={href(city.value)}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:h-9 sm:px-3",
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
