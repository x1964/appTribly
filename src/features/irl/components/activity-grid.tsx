import Link from "next/link";
import { Lock } from "lucide-react";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlActivityHref, irlCityStepHref } from "@/features/irl/filters";
import {
  IRL_ACTIVITIES,
  irlActivityUnlocked,
  isGatedIrlActivity,
  outingProgressCopy,
  waitingCardCopy,
} from "@/features/irl/rules";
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
 * With no city chosen yet, the cards still describe the plans but carry no
 * numbers and open the city step first: an activity screen without a city would
 * have to assume one, and Tribly does not.
 *
 * The whole card is one link to the activity's own screen, where the member can
 * see the plan, the real meetups and the safety card before committing to
 * anything — except the four gated plans (reading, dance, music, trivia). Those
 * stay locked until the member has real IRL history: the card is not a link, it
 * shows the lock and the honest progress toward the required outings, and the
 * activity screen itself repeats the same gate for a direct URL.
 */
export function ActivityGrid({
  city,
  counts,
  countsFailed,
  currentActivity,
  lineUnsupported,
  outings,
}: {
  /** The chosen city, or null while the member has not picked one. */
  city: string | null;
  /** activity -> other members waiting in this city. */
  counts: Record<string, number>;
  countsFailed: boolean;
  /** The activity of the viewer's live line, when it is in this city. */
  currentActivity: string | null;
  /** True when the queue table is missing, so no card may promise a queue. */
  lineUnsupported: boolean;
  /** Past in-person meetups the viewer attended, or null when unread. */
  outings: number | null;
}) {
  const showCounts = city !== null && !countsFailed && !lineUnsupported;
  const unlocked = irlActivityUnlocked(outings);

  return (
    <ul className="grid grid-cols-2 gap-3">
      {IRL_ACTIVITIES.map((activity) => {
        const isMine = currentActivity === activity.value;
        const waiting = showCounts ? (counts[activity.value] ?? 0) : null;
        const caption = waitingCardCopy(waiting);
        const locked = isGatedIrlActivity(activity.value) && !unlocked;
        const href = city
          ? irlActivityHref(city, activity.value)
          : irlCityStepHref();

        const body = (
          <>
            {isMine ? (
              <span className="absolute right-3 top-3 rounded-full bg-lime-300 px-2 py-0.5 text-[10px] font-semibold text-lime-950">
                In line
              </span>
            ) : null}

            {locked ? (
              <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200">
                <Lock aria-hidden="true" className="size-3" />
                Locked
              </span>
            ) : null}

            <ActivityVisual value={activity.value} size="card" />

            <span className="mt-3 block">
              <span className="block text-sm font-bold leading-snug text-slate-900">
                {activity.label}
              </span>
              {locked ? (
                <span className="mt-1 block text-[11px] font-semibold text-slate-500">
                  {outingProgressCopy(outings)}
                </span>
              ) : caption ? (
                <span className="mt-1 block text-[11px] font-semibold text-brand-800">
                  {caption}
                </span>
              ) : null}
            </span>
          </>
        );

        return (
          <li key={activity.value} className="flex flex-col">
            {locked ? (
              <div
                aria-disabled="true"
                className="relative flex min-h-[148px] flex-col justify-between rounded-[1.7rem] border border-slate-200 bg-slate-50/60 p-4"
              >
                {body}
              </div>
            ) : (
              <Link
                href={href}
                className={cn(
                  "group relative flex min-h-[148px] flex-col justify-between rounded-[1.7rem] border bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-22px_rgba(15,23,42,0.5)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
                  isMine
                    ? "border-brand-500 ring-2 ring-brand-500/20"
                    : "border-brand-500/10 hover:border-brand-500/30",
                )}
              >
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
