import Link from "next/link";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlActivityHref } from "@/features/irl/filters";
import { IRL_ACTIVITIES, waitingCardCopy } from "@/features/irl/rules";
import { cn } from "@/lib/utils";

/**
 * The activity grid.
 *
 * The reference draws one card per activity — a picture, a name, and the real
 * number of people waiting for that plan underneath it. Every caption is a real
 * number: the waiting count is the database's aggregate for this city (and
 * never includes the viewer).
 *
 * A card nobody is waiting for has no caption at all, exactly like the
 * reference. When the count could not be read the captions are left out and the
 * screen says so once, above the grid: repeating "unavailable" under ten cards
 * would be noise, and drawing a zero would be a lie.
 *
 * The whole card is one link to the activity's own screen, where the member can
 * see the plan, the real meetups and the safety card before committing to
 * anything.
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
    <ul className="grid grid-cols-2 gap-3">
      {IRL_ACTIVITIES.map((activity) => {
        const isMine = currentActivity === activity.value;
        const waiting = showCounts ? (counts[activity.value] ?? 0) : null;
        const caption = waitingCardCopy(waiting);
        const captionId = `irl-waiting-${activity.value}`;

        return (
          <li key={activity.value} className="flex flex-col">
            <Link
              href={irlActivityHref(city, activity.value)}
              aria-describedby={caption ? captionId : undefined}
              className={cn(
                "group relative flex min-h-[148px] flex-col justify-between rounded-[1.7rem] border bg-white px-4 py-5 transition hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-22px_rgba(15,23,42,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                isMine
                  ? "border-brand-500 ring-2 ring-brand-500/20"
                  : "border-brand-500/10 hover:border-brand-500/30",
              )}
            >
              {isMine ? (
                <span className="absolute right-3 top-3 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-900">
                  In line
                </span>
              ) : null}

              <ActivityVisual value={activity.value} />

              <span className="mt-4 block text-sm font-bold leading-snug text-slate-900">
                {activity.label}
              </span>
            </Link>

            {caption ? (
              <p
                id={captionId}
                className="mt-1.5 px-1 text-[11px] font-semibold text-brand-800"
              >
                {caption}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
