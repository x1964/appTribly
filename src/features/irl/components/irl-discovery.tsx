import Link from "next/link";
import { ArrowRight, Radio, Sparkles, TrendingUp } from "lucide-react";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { IrlInterestActions } from "@/features/irl/components/irl-interest-actions";
import { LineCarousel } from "@/features/irl/components/line-carousel";
import {
  IRL_FEATURED_ACTIVITY,
  IRL_FEATURED_BADGE,
  featuredIrlActivity,
  liveLineCards,
  waitingCopy,
  type IrlCity,
  type WaitingActivity,
} from "@/features/irl/rules";
import type { IrlDiscoveryCountsRead, IrlQueueRead } from "@/features/irl/queries";

/**
 * The IRL lines inside the feed's Meetups section.
 *
 * Every plan somebody is waiting for gets its own card in one horizontal rail:
 * most-waited first, with the viewer's own line pinned ahead of that ordering so
 * the card they leave is never buried under busier plans. A line is not a
 * scheduled meetup, so a card never prints a start time, a seat count or a venue
 * — only the plan, its real waiting count and the action.
 *
 * When nothing is waiting at all the rail falls back to the spotlighted plan
 * (padel) with a real zero, so the section still offers a way to start a queue
 * instead of disappearing.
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
  // that could succeed. Draw the box's absence rather than a promise.
  if (line.unsupported) return null;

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

  const openHref = city ? `/irl?city=${encodeURIComponent(city.value)}` : "/irl";

  return (
    <section
      aria-labelledby="irl-discovery-heading"
      className="rounded-3xl border border-slate-200 bg-slate-50/60 p-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            id="irl-discovery-heading"
            className="flex items-center gap-1.5 text-[0.9375rem] font-semibold text-slate-900"
          >
            <Radio aria-hidden="true" className="size-4 text-brand-700" />
            IRL lines
            {city ? <span className="font-normal text-slate-500">· {city.label}</span> : null}
          </h3>

          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
            <TrendingUp aria-hidden="true" className="size-3.5 shrink-0" />
            {city ? (
              <span>Most-waited plans first</span>
            ) : (
              <span>Choose a city to see who is waiting</span>
            )}
          </p>
        </div>

        <Link
          href={openHref}
          className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-xs font-semibold text-brand-800 hover:bg-brand-50 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Open IRL
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      {counts?.failed ? (
        <p className="mt-2 border-t border-slate-200 pt-3 text-xs text-amber-800">
          Queue sizes are unavailable right now. Everything else on this page still works.
        </p>
      ) : counts?.unsupported ? (
        <p className="mt-2 border-t border-slate-200 pt-3 text-xs text-slate-500">
          The queue overview needs a database update. You can still open IRL.
        </p>
      ) : !city ? (
        <p className="mt-2 border-t border-slate-200 pt-3 text-xs text-slate-500">
          <Link href="/irl" className="font-semibold text-brand-800 underline underline-offset-2">
            Choose a city
          </Link>{" "}
          to see the lines there.
        </p>
      ) : (
        <LineCarousel label={`IRL lines in ${city.label}`}>
          {rows.map((row) => {
            const status = row.isMine
              ? row.count > 0
                ? `You're in the queue · ${waitingCopy(row.count)}`
                : "You're in the queue"
              : waitingCopy(row.count);

            return (
              <li key={row.value} className="w-[16.5rem] shrink-0 snap-start sm:w-[18rem]">
                <article className="flex h-full flex-col rounded-2xl border-2 border-brand-200 bg-white p-3.5 shadow-xs">
                  <div className="flex gap-3">
                    <ActivityVisual value={row.value} size="md" />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {row.value === IRL_FEATURED_ACTIVITY ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-1.5 py-0.5 text-[0.625rem] font-bold text-amber-950 ring-1 ring-amber-400/50">
                            <Sparkles aria-hidden="true" className="size-3" />
                            {IRL_FEATURED_BADGE}
                          </span>
                        ) : null}
                        <h4 className="truncate text-sm font-semibold leading-snug text-slate-900">
                          {row.label}
                        </h4>
                      </div>

                      <p className="mt-1 text-xs font-semibold text-brand-700">{status}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Join the queue to get matched
                      </p>
                    </div>
                  </div>

                  <div className="mt-auto pt-3">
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
      )}
    </section>
  );
}

/** The box's footprint while the section streams in, so the feed does not jump. */
export function IrlDiscoveryFallback() {
  return (
    <div
      aria-hidden="true"
      className="rounded-3xl border border-slate-200 bg-slate-50/60 p-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="h-4 w-24 rounded bg-slate-100" />
        <div className="h-3 w-16 rounded bg-slate-100" />
      </div>
      <div className="mt-3 flex gap-3 overflow-hidden">
        {[0, 1].map((key) => (
          <div
            key={key}
            className="h-40 w-[16.5rem] shrink-0 rounded-2xl border-2 border-brand-200 bg-white p-3.5 sm:w-[18rem]"
          >
            <div className="flex gap-3">
              <div className="size-12 shrink-0 rounded-xl bg-slate-100" />
              <div className="flex-1">
                <div className="h-4 w-28 rounded bg-slate-100" />
                <div className="mt-2 h-3 w-32 rounded bg-slate-100" />
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <div className="h-9 flex-1 rounded-md bg-slate-100" />
              <div className="h-9 flex-1 rounded-md bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
