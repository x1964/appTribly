import Link from "next/link";
import { ArrowRight, CalendarDays, Clock3, MapPin, Radio } from "lucide-react";
import { activityMeta, areaLabels, cityLabel, daysSummary, timesSummary } from "@/features/irl/rules";
import { cn } from "@/lib/utils";
import type { IrlQueueEntry } from "@/types/domain";

/**
 * The member's live IRL line, placed first in the feed's Meetups strip.
 *
 * This is not a meetup and deliberately does not borrow meetup counts or RSVP
 * controls. It is the real queue row the viewer just created, with one clear
 * route back to the live matching screen.
 */
export function IrlLineFeedCard({ entry }: { entry: IrlQueueEntry }) {
  const meta = activityMeta(entry.activityCategory);
  const areas = areaLabels(entry.city, entry.areas);

  return (
    <article
      className={cn(
        "group relative h-full min-h-[12.25rem] w-[17.5rem] shrink-0 snap-start overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-[0_10px_30px_-22px_rgba(0,132,54,0.7)] transition duration-300 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-[0_16px_34px_-22px_rgba(0,132,54,0.8)] sm:w-[19rem]",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 size-36 rounded-full bg-brand-100/70 blur-2xl transition duration-500 group-hover:bg-brand-200/80"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-1 w-full origin-left bg-gradient-to-r from-brand-500 via-brand-300 to-transparent"
      />

      <div className="relative flex h-full flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-xl ring-1 ring-brand-200">
              <span aria-hidden="true">{meta.emoji}</span>
              <span
                aria-hidden="true"
                className="absolute -right-1 -top-1 size-2.5 animate-pulse rounded-full bg-brand-500 ring-2 ring-white"
              />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-brand-800">
                <Radio aria-hidden="true" className="size-3.5" />
                Your live line
              </p>
              <h3 className="mt-0.5 truncate text-[0.9375rem] font-semibold text-slate-900">
                {meta.label}
              </h3>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-brand-50 px-2 py-1 text-[0.6875rem] font-semibold text-brand-800 ring-1 ring-brand-200">
            Active
          </span>
        </div>

        <div className="mt-4 space-y-2 text-xs text-slate-600">
          <p className="flex items-start gap-1.5">
            <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
            <span className="min-w-0 truncate" dir="auto">
              {areas.join(", ")} · {cityLabel(entry.city)}
            </span>
          </p>
          <p className="flex items-start gap-1.5">
            <CalendarDays aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
            <span className="min-w-0 truncate">{daysSummary(entry.days)}</span>
          </p>
          <p className="flex items-start gap-1.5">
            <Clock3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
            <span className="min-w-0 truncate">{timesSummary(entry.times)}</span>
          </p>
        </div>

        <Link
          href="/irl/meetups/line"
          className="mt-auto flex items-center justify-between gap-3 pt-4 text-xs font-semibold text-brand-800 transition hover:text-brand-950"
        >
          <span>See who is around you</span>
          <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
