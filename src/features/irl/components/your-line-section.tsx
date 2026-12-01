import Link from "next/link";
import { ArrowRight, Clock3, MapPin } from "lucide-react";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlLineHref } from "@/features/irl/filters";
import {
  activityMeta,
  areaLabels,
  daysSummary,
  timesSummary,
} from "@/features/irl/rules";
import type { IrlQueueEntry } from "@/types/domain";

/**
 * The member's own place in line, at the top of the hub.
 *
 * The grid marks the plan with an "In line" badge, but a badge is easy to miss
 * when the same ten cards are scanning past. This strip states the fact once,
 * with the plan, the areas and the real window the member chose, and keeps the
 * waiting screen one tap away. It draws only when a live line exists; otherwise
 * it renders nothing rather than a reserved empty box.
 *
 * The details are the member's own choices, not inferred presence: the line is
 * interest, so the copy never calls it a confirmed meetup.
 */
export function YourLineSection({
  entry,
  cityLabelText,
}: {
  entry: IrlQueueEntry;
  cityLabelText: string;
}) {
  const plan = activityMeta(entry.activityCategory).label;
  const place = areaLabels(entry.city, entry.areas).join(" · ");
  const window = [daysSummary(entry.days), timesSummary(entry.times)]
    .filter((value) => value.length > 0)
    .join(" · ");

  return (
    <section aria-labelledby="irl-your-line" className="mt-5">
      <div className="rounded-[1.5rem] border border-brand-500/25 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_28px_-24px_rgba(15,23,42,0.35)]">
        <div className="flex items-start gap-3">
          <ActivityVisual value={entry.activityCategory} size="md" />

          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-brand-700">
              You&apos;re in line
            </p>
            <h2
              id="irl-your-line"
              className="mt-0.5 truncate text-sm font-semibold text-slate-900"
            >
              {plan} in {cityLabelText}
            </h2>

            {place ? (
              <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600">
                <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 break-words">{place}</span>
              </p>
            ) : null}

            {window ? (
              <p className="mt-0.5 flex items-start gap-1.5 text-xs text-slate-500">
                <Clock3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                <span className="min-w-0 break-words">{window}</span>
              </p>
            ) : null}
          </div>
        </div>

        <Link
          href={irlLineHref()}
          className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-brand-50 px-3 text-xs font-semibold text-brand-800 ring-1 ring-brand-200 transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Open my line
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
    </section>
  );
}
