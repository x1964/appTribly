import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { irlActivityHref } from "@/features/irl/filters";
import {
  ACTIVITY_CARD_STATE_LABELS,
  IRL_ACTIVITIES,
  activityCardState,
  waitingCopy,
  type ActivityCardState,
} from "@/features/irl/rules";
import { cn } from "@/lib/utils";

const STATE_STYLES: Record<ActivityCardState, string> = {
  "in-line": "bg-brand-500 text-brand-950",
  meetup: "bg-brand-50 text-brand-900 ring-1 ring-brand-200",
  queue: "bg-slate-100 text-slate-700",
  unknown: "bg-slate-100 text-slate-500",
};

/**
 * The activity grid.
 *
 * Every caption is a real number: the waiting count is the database's aggregate
 * for this city (and never includes the viewer), and "Meetup available" is drawn
 * only when at least one upcoming in-person meetup exists for that activity in
 * that city. A failed read says so — it is never turned into a zero or into a
 * meetup claim.
 *
 * The card is one link to the activity's own screen, where the member can see the
 * plan, the real meetups and the safety card before committing to anything.
 */
export function ActivityGrid({
  city,
  counts,
  countsFailed,
  meetupCounts,
  meetupsFailed,
  currentActivity,
  lineUnsupported,
}: {
  city: string;
  /** activity -> other members waiting in this city. */
  counts: Record<string, number>;
  countsFailed: boolean;
  /** activity -> upcoming in-person meetups in this city. */
  meetupCounts: Record<string, number>;
  meetupsFailed: boolean;
  /** The activity of the viewer's live line, when it is in this city. */
  currentActivity: string | null;
  /** True when the queue table is missing, so no card may promise a queue. */
  lineUnsupported: boolean;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
      {IRL_ACTIVITIES.map((activity) => {
        const isMine = currentActivity === activity.value;
        const waiting = countsFailed ? null : (counts[activity.value] ?? 0);
        const meetups = meetupsFailed ? null : (meetupCounts[activity.value] ?? 0);
        // Without the queue table there is no state a card can honestly promise,
        // so it says so instead of offering a join that would fail.
        const state = lineUnsupported ? null : activityCardState({ isMine, meetups });

        return (
          <li key={activity.value} className="flex">
            <Link
              href={irlActivityHref(city, activity.value)}
              className={cn(
                "group flex w-full flex-col gap-3 rounded-3xl bg-white p-4 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-24px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-lg",
                isMine ? "ring-2 ring-brand-500" : "ring-slate-900/5",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span
                  aria-hidden="true"
                  className="grid size-11 place-items-center rounded-2xl bg-brand-50 text-2xl leading-none"
                >
                  {activity.emoji}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="mt-1 size-4 text-slate-300 transition-colors group-hover:text-brand-700"
                />
              </span>

              <span className="mt-auto block">
                <span className="block text-sm font-semibold leading-snug text-slate-900">
                  {activity.label}
                </span>
                <span
                  className={cn(
                    "mt-1 block text-xs font-medium",
                    waiting === null ? "text-slate-500" : "text-brand-800",
                  )}
                >
                  {lineUnsupported ? "The line is not available yet" : waitingCopy(waiting)}
                </span>
              </span>

              {state ? (
                <span
                  className={cn(
                    "inline-flex w-fit items-center rounded-full px-2.5 py-1 text-[11px] font-semibold",
                    STATE_STYLES[state],
                  )}
                >
                  {ACTIVITY_CARD_STATE_LABELS[state]}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
