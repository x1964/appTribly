import Link from "next/link";
import { ArrowRight, MapPin, Sparkles } from "lucide-react";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlActivityHref, irlCityHref, irlCityStepHref } from "@/features/irl/filters";
import {
  IRL_FEATURED_BADGE,
  featuredIrlActivity,
  queueStatusCopy,
  type IrlCity,
} from "@/features/irl/rules";
import type { IrlDiscoveryCountsRead, IrlQueueRead } from "@/features/irl/queries";

/**
 * The IRL line card inside the feed's Meetups section.
 *
 * One line, drawn in the same visual language as a meetup card: cover on the
 * left, the plan and its real state on the right, actions in the footer. It is a
 * queue, not a scheduled meetup, so it prints no start time, seat count or venue
 * — only the city and the real number of other members waiting.
 *
 * The number is a server aggregate (`irl_discoverable_waiting_counts`, 0051)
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
  // that could succeed. Draw the card's absence rather than a promise.
  if (line.unsupported) return null;

  const featured = featuredIrlActivity();
  if (!featured) return null;

  const myActivity =
    city && line.entry?.city === city.value ? line.entry.activityCategory : null;
  const countsReady = Boolean(city && counts && !counts.failed && !counts.unsupported);
  const featuredWaiting = countsReady && counts ? (counts.counts[featured.value] ?? 0) : null;
  const featuredStatus = city
    ? queueStatusCopy(featuredWaiting, myActivity === featured.value)
    : "Choose a city to see who is waiting";
  const featuredHref = city
    ? irlActivityHref(city.value, featured.value)
    : irlCityStepHref();

  return (
    <section
      aria-labelledby="irl-discovery-heading"
      className="rounded-3xl border-2 border-brand-400 bg-white p-4 shadow-xs"
    >
      <div className="flex gap-3.5">
        <ActivityVisual value={featured.value} size="lg" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-300 px-1.5 py-0.5 text-[0.625rem] font-bold text-amber-950 ring-1 ring-amber-400/50">
              <Sparkles aria-hidden="true" className="size-3" />
              {IRL_FEATURED_BADGE}
            </span>
            <h3
              id="irl-discovery-heading"
              className="truncate text-[0.9375rem] font-semibold leading-snug text-slate-900"
            >
              {featured.label}
            </h3>
          </div>

          <p className="mt-1 text-xs text-slate-500">Join the queue to get matched</p>

          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-brand-700">
            <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
            {featuredStatus}
          </p>

          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
            {city ? <span className="truncate">{city.label}</span> : <span>No city chosen</span>}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <Link
          href={featuredHref}
          className="inline-flex min-h-9 items-center justify-center rounded-full bg-brand-500 px-4 text-xs font-semibold text-brand-950 transition hover:bg-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Join queue
        </Link>
        <Link
          href={city ? irlCityHref(city.value) : "/irl"}
          className="inline-flex min-h-9 items-center justify-center rounded-full border border-slate-200 px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Open IRL
        </Link>
      </div>
    </section>
  );
}

/** The card's footprint while the section streams in, so the feed does not jump. */
export function IrlDiscoveryFallback() {
  return (
    <div
      aria-hidden="true"
      className="rounded-3xl border-2 border-brand-200 bg-white p-4 shadow-xs"
    >
      <div className="flex gap-3.5">
        <div className="size-20 shrink-0 rounded-xl bg-slate-100" />
        <div className="flex-1">
          <div className="h-4 w-24 rounded bg-slate-100" />
          <div className="mt-2 h-3 w-40 rounded bg-slate-100" />
          <div className="mt-2 h-3 w-32 rounded bg-slate-100" />
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3">
        <div className="h-9 w-24 rounded-full bg-slate-100" />
        <div className="h-9 w-24 rounded-full bg-slate-100" />
      </div>
    </div>
  );
}
