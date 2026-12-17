import { ChevronRight, MapPin } from "lucide-react";
import { selectIrlCityAction } from "@/features/irl/actions";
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
 * Each card is a real submit button in its own form, so choosing a city is a
 * Server Action: the city is remembered in a cookie and the member lands on the
 * grid with the city in the URL. That keeps the choice across visits and still
 * makes it a shareable link, and it works without client-side JavaScript.
 */
export function CityPicker({ active }: { active: string | null }) {
  return (
    <ul className="space-y-3">
      {IRL_CITIES.map((city) => {
        const isActive = city.value === active;

        return (
          <li key={city.value}>
            <form action={selectIrlCityAction}>
              <input type="hidden" name="city" value={city.value} />
              <button
                type="submit"
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-4 rounded-3xl bg-white p-4 text-start shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-26px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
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
                {isActive ? (
                  <span className="shrink-0 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-900">
                    Selected
                  </span>
                ) : (
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                )}
              </button>
            </form>
          </li>
        );
      })}
    </ul>
  );
}
