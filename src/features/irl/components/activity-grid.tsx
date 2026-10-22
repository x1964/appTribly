import Link from "next/link";
import { irlActivityHref } from "@/features/irl/filters";
import { IRL_ACTIVITIES, waitingCopy } from "@/features/irl/rules";
import { cn } from "@/lib/utils";

/**
 * The activity grid.
 *
 * The reference draws one card per activity — a glyph, a name, and the real
 * number of people waiting for that plan underneath it. Every caption is a real
 * number: the waiting count is the database's aggregate for this city (and
 * never includes the viewer).
 *
 * When the count could not be read the caption is left out entirely and the
 * screen says so once, above the grid. Repeating "unavailable" under nine
 * cards would be noise, and drawing a zero would be a lie.
 *
 * The card is one link to the activity's own screen, where the member can see
 * the plan, the real meetups and the safety card before committing to anything.
 */
export function ActivityGrid({
  city,
  counts,
  countsFailed,
  currentActivity,
  lineUnsupported,
}: {
  city: string;
  /** activity -> other members waiting in this city. */
  counts: Record<string, number>;
  countsFailed: boolean;
  /** The activity of the viewer's live line, when it is in this city. */
  currentActivity: string | null;
  /** True when the queue table is missing, so no card may promise a queue. */
  lineUnsupported: boolean;
}) {
  const showCounts = !countsFailed && !lineUnsupported;

  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6">
      {IRL_ACTIVITIES.map((activity) => {
        const isMine = currentActivity === activity.value;
        const waiting = countsFailed ? null : (counts[activity.value] ?? 0);

        return (
          <li key={activity.value} className="flex flex-col">
            <Link
              href={irlActivityHref(city, activity.value)}
              className={cn(
                "relative flex flex-col items-center justify-center gap-3 rounded-[1.75rem] bg-white px-3 py-7 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-26px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-lg",
                isMine ? "ring-2 ring-brand-500" : "ring-slate-900/5",
              )}
            >
              {isMine ? (
                <span className="absolute right-2.5 top-2.5 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-900">
                  In line
                </span>
              ) : null}

              <span aria-hidden="true" className="text-5xl leading-none">
                {activity.emoji}
              </span>
              <span className="text-sm font-semibold leading-snug text-slate-900">
                {activity.label}
              </span>
            </Link>

            {showCounts ? (
              <p className="mt-2 text-center text-xs font-medium text-brand-800">
                {waitingCopy(waiting)}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
