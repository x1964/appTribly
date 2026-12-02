import { cookies } from "next/headers";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { IrlDiscovery } from "@/features/irl/components/irl-discovery";
import { IRL_CITY_COOKIE } from "@/features/irl/location";
import { getDiscoverableWaitingCounts, getMyLine } from "@/features/irl/queries";
import { resolveOptionalIrlCity } from "@/features/irl/rules";
import { TOUCH_HEIGHT } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * The live IRL lines block on the feed.
 *
 * It answers one question on Home: is anybody actually doing something near me?
 * The cards are the real per-activity queue aggregates, so a plan the member
 * just joined appears here on the next render (the join action revalidates
 * `/feed`) and a plan nobody is waiting for is never drawn as a crowd.
 *
 * The section wears the same chrome as Meetups — a title and an "Open IRL"
 * link — so the two "things to do with people" blocks read as siblings rather
 * than one labelled section beside one anonymous rail. The link goes to
 * `/irl`, where the line, the city's meetups and the member's own activity
 * live; it is the same destination the Meetups header offers.
 *
 * The city resolution is the same one the `/irl` hub uses — `?city=`, then the
 * remembered city, then the viewer's live line, then their profile — but here
 * "no city" is a real answer: the block says which link chooses one instead of
 * silently presenting the first supported city as the member's own.
 *
 * Joining, leaving and choosing a city already revalidate `/feed`, and the feed
 * mounts the shared `MeetupsLiveRefresh` poller, so this section has no second
 * refresh mechanism of its own.
 */
export async function HomeIrlLines({
  requestedCity,
  profileCity,
}: {
  /** A `?city=` value from the current URL, if any. */
  requestedCity: string | null;
  /** The city on the viewer's own profile, as free text. */
  profileCity: string | null;
}) {
  const cookieStore = await cookies();
  const line = await getMyLine();
  const city = resolveOptionalIrlCity({
    requested: requestedCity,
    cookieCity: cookieStore.get(IRL_CITY_COOKIE)?.value ?? null,
    lineCity: line.entry?.city ?? null,
    profileCity,
  });
  const counts = city ? await getDiscoverableWaitingCounts(city.value) : null;

  return (
    <section aria-labelledby="home-irl-heading" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2
          id="home-irl-heading"
          className="text-lg font-semibold tracking-tight text-slate-900"
        >
          IRL right now
        </h2>
        <Link
          href="/irl"
          aria-label="Open IRL — lines and meetups near you"
          className={cn(
            "ms-auto inline-flex items-center gap-1 rounded-md px-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
            TOUCH_HEIGHT,
          )}
        >
          Open IRL
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      <IrlDiscovery city={city} counts={counts} line={line} />
    </section>
  );
}
