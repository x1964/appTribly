import Link from "next/link";
import { CalendarDays, Clock3, MapPin, Users } from "lucide-react";
import { IrlInterestActions } from "@/features/irl/components/irl-interest-actions";
import { LineCarousel } from "@/features/irl/components/line-carousel";
import { irlActivityHref } from "@/features/irl/filters";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import {
  IRL_FEATURED_ACTIVITY,
  IRL_FEATURED_BADGE,
  areaLabels,
  daysSummary,
  featuredIrlActivity,
  homeLineHeadline,
  liveLineCards,
  timesSummary,
  type IrlCity,
  type WaitingActivity,
} from "@/features/irl/rules";
import type { IrlDiscoveryCountsRead, IrlQueueRead } from "@/features/irl/queries";

/**
 * The IRL lines on the feed's home page.
 *
 * One card per plan that really has people in line, most-waited first, with the
 * viewer's own line pinned ahead of that ordering so the plan they belong to is
 * never buried. A card carries only what a line actually has: the plan's icon,
 * the plan, the real count and the city. It never prints a start time, a seat
 * count or a venue, because a place in line has none of those.
 *
 * When nothing is live the rail keeps the spotlighted plan as the way in: it is
 * a real activity with a real zero, not a placeholder. The viewer's own line is
 * always kept, even at zero other members, which is what makes a line the member
 * just created appear here immediately.
 *
 * Every number is a server aggregate (`irl_discoverable_waiting_counts`, 0051)
 * over exactly the people the viewer can discover. A failed read is said out
 * loud; it is never drawn as zero.
 */
export function IrlDiscovery({
  city,
  counts,
  line,
}: {
  /** The resolved city, or null when the member's own signals name none. */
  city: IrlCity | null;
  /** The per-activity aggregate for that city, or null when no city is known. */
  counts: IrlDiscoveryCountsRead | null;
  /** The viewer's own live line, if any. */
  line: IrlQueueRead;
}) {
  // Without the queue schema there is no line to discover and no join control
  // that could succeed. Say so once rather than drawing an empty rail.
  if (line.unsupported) {
    return (
      <p className="text-xs text-slate-500">
        The line is not available on this deployment yet. You can still browse IRL.
      </p>
    );
  }

  const featured = featuredIrlActivity();
  const myActivity =
    city && line.entry?.city === city.value ? line.entry.activityCategory : null;
  const countsReady = Boolean(city && counts && !counts.failed && !counts.unsupported);
  const live = countsReady && counts ? liveLineCards(counts.counts, myActivity) : [];

  // Nothing waiting anywhere: keep the spotlighted plan as the way in. It is a
  // real activity with a real zero, not a placeholder card.
  const rows: WaitingActivity[] =
    live.length > 0 || !countsReady || !featured
      ? live
      : [{ value: featured.value, label: featured.label, count: 0, isMine: false }];

  if (counts?.failed) {
    return (
      <p className="text-xs text-amber-800">
        Queue sizes are unavailable right now. Everything else on this page still works.
      </p>
    );
  }

  if (counts?.unsupported) {
    return (
      <p className="text-xs text-slate-500">
        The queue overview needs a database update. You can still open IRL.
      </p>
    );
  }

  if (!city) {
    return (
      <p className="text-xs text-slate-500">
        <Link href="/irl" className="font-semibold text-brand-800 underline underline-offset-2">
          Choose a city
        </Link>{" "}
        to see the lines there.
      </p>
    );
  }

  return (
    <LineCarousel label={`IRL lines in ${city.label}`}>
      {rows.map((row) => {
        const featuredRow = row.value === IRL_FEATURED_ACTIVITY && !row.isMine;
        const mineEntry = row.isMine ? line.entry : null;
        const areasText = mineEntry
          ? areaLabels(mineEntry.city, mineEntry.areas).join(", ")
          : "";
        const place = areasText ? `${areasText} · ${city.label}` : city.label;

        return (
          <li
            key={row.value}
            className="w-[80vw] max-w-[19rem] shrink-0 snap-start sm:w-[19rem] sm:max-w-none"
          >
            <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white">
              <Link
                href={irlActivityHref(city.value, row.value)}
                aria-label={`Open the ${row.label} line in ${city.label}`}
                className="flex items-start gap-2.5 p-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset"
              >
                <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800">
                  <SessionCategoryIcon category={row.value} className="size-6" />
                </span>

                <div className="min-w-0 flex-1">
                  <h3
                    className="truncate text-sm font-bold leading-tight text-slate-900"
                    dir="auto"
                  >
                    {row.label}
                  </h3>

                  {featuredRow ? (
                    <span className="mt-1 inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-amber-800 ring-1 ring-amber-200">
                      {IRL_FEATURED_BADGE}
                    </span>
                  ) : row.isMine ? (
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-brand-800 ring-1 ring-brand-200">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
                      In line
                    </span>
                  ) : null}

                  <p className="mt-1 truncate text-[13px] font-bold leading-tight text-slate-900">
                    {homeLineHeadline(row.count, row.isMine)}
                  </p>

                  {mineEntry ? (
                    <>
                      <p className="mt-1 flex items-center gap-1 text-[11px] leading-tight text-slate-500">
                        <CalendarDays
                          aria-hidden="true"
                          className="size-3 shrink-0 text-slate-400"
                        />
                        <span className="truncate">{daysSummary(mineEntry.days)}</span>
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] leading-tight text-slate-500">
                        <Clock3
                          aria-hidden="true"
                          className="size-3 shrink-0 text-slate-400"
                        />
                        <span className="truncate">
                          {timesSummary(mineEntry.times)}
                        </span>
                      </p>
                    </>
                  ) : null}

                  <p className="mt-1 flex items-center gap-1 text-[11px] leading-tight text-slate-500">
                    <MapPin aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
                    <span className="truncate" dir="auto">
                      {place}
                    </span>
                  </p>
                </div>
              </Link>

              <div className="mx-2.5 mt-auto flex items-center justify-between gap-1.5 border-t border-slate-100 pb-2 pt-1.5">
                <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                  <Users aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
                  <span className="truncate">
                    {row.isMine
                      ? "Your place in line"
                      : row.count > 0
                        ? "Open to join"
                        : "Be the first"}
                  </span>
                </span>

                <IrlInterestActions
                  compact
                  city={city.value}
                  activity={row.value}
                  activityLabel={row.label}
                  joined={row.isMine}
                />
              </div>
            </article>
          </li>
        );
      })}
    </LineCarousel>
  );
}

/** The rail's footprint while the section streams in, so the feed does not jump. */
export function IrlDiscoveryFallback() {
  return (
    <div aria-hidden="true" className="flex gap-3 overflow-hidden">
      {[0, 1].map((key) => (
        <div
          key={key}
          className="flex h-44 w-[80vw] max-w-[19rem] shrink-0 flex-col rounded-2xl border border-slate-100 bg-white p-2.5 sm:w-[19rem] sm:max-w-none"
        >
          <div className="flex items-start gap-2.5">
            <div className="size-14 shrink-0 rounded-xl bg-slate-100" />
            <div className="flex-1">
              <div className="h-4 w-28 rounded bg-slate-100" />
              <div className="mt-2 h-3.5 w-36 rounded bg-slate-100" />
              <div className="mt-2 h-3 w-24 rounded bg-slate-100" />
            </div>
          </div>
          <div className="mx-2.5 mt-auto flex items-center justify-between border-t border-slate-100 pb-2 pt-2">
            <div className="h-3 w-24 rounded bg-slate-100" />
            <div className="flex gap-1.5">
              <div className="h-8 w-20 rounded-full bg-slate-100" />
              <div className="h-8 w-14 rounded-full bg-slate-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
