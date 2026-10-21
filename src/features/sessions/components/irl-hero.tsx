import Link from "next/link";
import { ArrowDown, MapPin, ShieldCheck, Sparkles, Users } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

/**
 * The IRL introduction.
 *
 * It is only drawn on the in-person lens (`/sessions?format=in_person`) and it
 * never invents a number: `upcomingCount` is the real total from the same query
 * that fills the list, and is null whenever a filter is active, the read failed,
 * or the member is looking at past/hosted meetups. In those cases the panel makes
 * no count claim at all.
 */
export function IrlHero({
  upcomingCount,
  viewerCity,
  cities,
}: {
  /** Real upcoming in-person meetups, or null when a count would be misleading. */
  upcomingCount: number | null;
  /** The member's own profile city, when they set one. */
  viewerCity: string | null;
  /** Areas that currently have an upcoming meetup (real data). */
  cities: string[];
}) {
  const matchedCity = viewerCity
    ? (cities.find((city) => city.toLocaleLowerCase() === viewerCity.toLocaleLowerCase()) ?? null)
    : null;

  return (
    <section className="overflow-hidden rounded-2xl bg-brand-950 text-white">
      <div className="flex flex-col gap-6 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-300">
            <MapPin aria-hidden="true" className="size-3.5" />
            Tribly IRL
          </p>

          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Show up. Meet people. Do something real.
          </h1>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-brand-100">
            Small in-person meetups hosted by members: coffee, study sessions, walks, games and
            more. Get in line when you are free and see who is in the same area, or browse a meetup
            that already has a host and a place.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <ButtonLink href="/irl">
              <Sparkles aria-hidden="true" className="size-4" />
              Find your people
            </ButtonLink>
            <ButtonLink
              href="/sessions/new?format=in_person"
              variant="outline"
              className="border-white/25 bg-transparent text-white hover:border-white/40 hover:bg-white/10 hover:text-white"
            >
              Host a meetup
            </ButtonLink>
          </div>

          <Link
            href="#meetups"
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-200 underline underline-offset-4 hover:text-white"
          >
            Or browse every scheduled meetup
            <ArrowDown aria-hidden="true" className="size-3.5" />
          </Link>

          <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-brand-100">
            <li className="flex items-center gap-1.5">
              <Users aria-hidden="true" className="size-3.5 text-brand-300" />
              Small groups with a real capacity
            </li>
            <li className="flex items-center gap-1.5">
              <ShieldCheck aria-hidden="true" className="size-3.5 text-brand-300" />
              Public venues only — never a home address
            </li>
          </ul>
        </div>

        <div className="shrink-0 rounded-xl border border-white/15 bg-white/5 p-4 sm:min-w-60">
          {upcomingCount !== null ? (
            <>
              <p className="flex items-baseline gap-2">
                <span className="text-4xl font-semibold leading-none">{upcomingCount}</span>
                <span className="text-sm text-brand-100">
                  {upcomingCount === 1 ? "meetup" : "meetups"} coming up
                </span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-brand-200">
                {upcomingCount === 0
                  ? "The calendar is empty. Host the first meetup in your area."
                  : "Every one of them is hosted by a member of this community."}
              </p>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 text-sm font-medium">
                <Sparkles aria-hidden="true" className="size-4 text-brand-300" />
                Browse by what you feel like doing
              </p>
              <p className="mt-2 text-xs leading-relaxed text-brand-200">
                Filter by activity, area and date. Nothing here is a recommendation you did not
                ask for.
              </p>
            </>
          )}

          {viewerCity ? (
            <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-brand-100">
              {matchedCity ? (
                <>
                  There are meetups in{" "}
                  <Link
                    href={`/sessions?format=in_person&city=${encodeURIComponent(matchedCity)}`}
                    className="font-semibold text-white underline underline-offset-2"
                  >
                    {matchedCity}
                  </Link>
                  .
                </>
              ) : (
                <>
                  No meetup has named {viewerCity} yet.{" "}
                  <Link
                    href="/sessions/new?format=in_person"
                    className="font-semibold text-white underline underline-offset-2"
                  >
                    Host the first one
                  </Link>
                  .
                </>
              )}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
