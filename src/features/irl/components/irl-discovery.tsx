import Link from "next/link";
import { IrlInterestActions } from "@/features/irl/components/irl-interest-actions";
import { LineCarousel } from "@/features/irl/components/line-carousel";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import {
  IRL_FEATURED_ACTIVITY,
  IRL_FEATURED_BADGE,
  featuredIrlActivity,
  homeLineHeadline,
  liveLineCards,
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

        return (
          <li
            key={row.value}
            className="w-[80vw] max-w-[19rem] shrink-0 snap-start sm:w-[19rem] sm:max-w-none"
          >
            <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_20px_40px_-30px_rgba(15,23,42,0.45)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-100">
                    <SessionCategoryIcon category={row.value} className="size-5" />
                  </span>

                  {featuredRow ? (
                    <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-amber-800 ring-1 ring-amber-200">
                      {IRL_FEATURED_BADGE}
                    </span>
                  ) : row.isMine ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-brand-800 ring-1 ring-brand-200">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
                      In line
                    </span>
                  ) : null}
                </div>

                <h3 className="mt-4 text-[15px] font-semibold leading-snug text-slate-900">
                  {row.label}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">{city.label}</p>

                <p className="mt-3 text-[1.35rem] font-semibold leading-none tracking-[-0.02em] text-slate-950">
                  {homeLineHeadline(row.count, row.isMine)}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {row.isMine ? "Your place in line" : "Tap to join the queue"}
                </p>
              </div>

              <div className="border-t border-slate-100 p-3">
                <IrlInterestActions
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
          className="h-56 w-[80vw] max-w-[19rem] shrink-0 rounded-2xl border border-slate-200 bg-white p-4 sm:w-[19rem] sm:max-w-none"
        >
          <div className="size-11 rounded-xl bg-slate-100" />
          <div className="mt-4 h-4 w-32 rounded bg-slate-100" />
          <div className="mt-2 h-3 w-20 rounded bg-slate-100" />
          <div className="mt-4 h-6 w-28 rounded bg-slate-100" />
          <div className="mt-4 flex gap-2">
            <div className="h-9 flex-1 rounded-md bg-slate-100" />
            <div className="h-9 flex-1 rounded-md bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}
