import { cookies } from "next/headers";
import { IrlDiscovery } from "@/features/irl/components/irl-discovery";
import { IRL_CITY_COOKIE } from "@/features/irl/location";
import { getDiscoverableWaitingCounts, getMyLine } from "@/features/irl/queries";
import { resolveOptionalIrlCity } from "@/features/irl/rules";

/**
 * The live IRL lines block on the feed.
 *
 * It answers one question on Home: is anybody actually doing something near me?
 * The cards are the real per-activity queue aggregates, so a plan the member
 * just joined appears here on the next render (the join action revalidates
 * `/feed`) and a plan nobody is waiting for is never drawn as a crowd.
 *
 * The block deliberately has no visible heading, subtitle or extra call to
 * action: the cards are the section, and each one already carries its own action.
 * The `aria-label` keeps a name for assistive technology without drawing chrome
 * around the rail.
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
    <section aria-label="IRL right now">
      <IrlDiscovery city={city} counts={counts} line={line} />
    </section>
  );
}
