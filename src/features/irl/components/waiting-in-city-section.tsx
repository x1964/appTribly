import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlActivityHref, irlLineHref } from "@/features/irl/filters";
import {
  daysSummary,
  timesSummary,
  waitingActivities,
  waitingCopy,
} from "@/features/irl/rules";
import type { IrlQueueEntry } from "@/types/domain";

/**
 * "Waiting in {city}" — the real interest in the chosen city.
 *
 * The activity grid already prints a waiting count under every card, but a count
 * under a picture is easy to miss. This list names the plans: "Cowork, 2 people
 * waiting", "Coffee, 1 person waiting", each one opening the activity where the
 * member can read what getting in line means. It is the queue, not a meetup
 * calendar, and the copy says so.
 *
 * **What it may draw.** Only real positive counts from
 * `irl_activity_waiting_counts()`, which excludes the viewer. The viewer's own
 * live plan in this city is kept even at zero so the screen never looks empty
 * while they are actually in line; it is marked "You're in line" and opens the
 * waiting screen. Nothing here names another member: the queue is readable only
 * by its owner (RLS in 0024), and this read is an aggregate.
 *
 * A real zero is drawn as an honest sentence, not as a list: "No one is waiting
 * in {city} yet." That tells the member the feature is there and that the next
 * move is theirs; it never invents a person or a count. A failed counts read
 * renders nothing here — the hub already says once, above the grid, that counts
 * are unavailable. Drawing a list from an error would turn "we could not check"
 * into a claim.
 */
export function WaitingInCitySection({
  city,
  cityLabel,
  counts,
  countsFailed,
  entry,
  lineUnsupported,
}: {
  city: string;
  cityLabel: string;
  counts: Readonly<Record<string, number>>;
  countsFailed: boolean;
  /** The viewer's live line in this city, or null. */
  entry: IrlQueueEntry | null;
  /** True when the queue table is missing, so no plan may be promised. */
  lineUnsupported: boolean;
}) {
  if (lineUnsupported || countsFailed) return null;

  const rows = waitingActivities(counts, entry?.activityCategory ?? null);

  return (
    <section className="mt-10" aria-labelledby="irl-waiting-heading">
      <h2
        id="irl-waiting-heading"
        className="text-lg font-black tracking-tight text-slate-950"
      >
        Waiting in {cityLabel}
      </h2>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
        {rows.length === 0
          ? "No one has picked a plan here yet. A place in line is interest, not a confirmed meetup."
          : "Real plans people picked. A place in line is interest, not a confirmed meetup."}
      </p>

      {rows.length === 0 ? (
        <div className="mt-3 rounded-[1.5rem] bg-white px-4 py-4 ring-1 ring-slate-900/5">
          <p className="text-sm font-semibold text-slate-900">
            Nobody is waiting in {cityLabel} yet.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Pick a plan above and get in line — you&apos;ll be the first one there.
          </p>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-[1.5rem] bg-white ring-1 ring-slate-900/5">
          {rows.map((row) => {
            const mine = row.isMine && entry !== null;
            const href = mine ? irlLineHref() : irlActivityHref(city, row.value);
            const detail = mine
              ? [
                  daysSummary(entry.days),
                  timesSummary(entry.times),
                  row.count > 0 ? waitingCopy(row.count) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : waitingCopy(row.count);

            return (
              <li key={row.value}>
                <Link
                  href={href}
                  className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-brand-50/70 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-600"
                >
                  <ActivityVisual value={row.value} size="sm" />

                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                      {row.label}
                      {mine ? (
                        <span className="rounded-full bg-lime-300 px-2 py-0.5 text-[10px] font-semibold text-lime-950">
                          You&apos;re in line
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">
                      {detail}
                    </span>
                  </span>

                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-800">
                    {mine ? "Open my line" : "Join"}
                    <ArrowRight aria-hidden="true" className="size-3.5" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
