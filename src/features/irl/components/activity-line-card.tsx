import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react";
import { leaveIrlLineAction } from "@/features/irl/actions";
import { irlLineHref, irlStepHref } from "@/features/irl/filters";
import {
  areaLabels,
  cityLabel,
  daysSummary,
  timesSummary,
  waitingCopy,
} from "@/features/irl/rules";
import type { IrlQueueEntry } from "@/types/domain";

/**
 * The interest queue on an activity screen.
 *
 * Three honest states, and no fourth:
 *
 *   * the viewer is in line for *this* plan — the real saved plan is drawn, with
 *     "Open my line" and "Leave the line";
 *   * the viewer is not in line — the real number of other members waiting is
 *     drawn, and the only action is "Get in line", which asks for the days,
 *     times and areas before anything is written;
 *   * the line table does not exist on this deployment — the card says so and
 *     offers no join control, rather than a button that would fail.
 *
 * Being in line is never described as a confirmed meetup. It is a place in a
 * queue, and the copy says exactly that.
 */
export function ActivityLineCard({
  city,
  activity,
  entry,
  waiting,
  unsupported,
}: {
  city: string;
  activity: string;
  /** The viewer's live line, or null. */
  entry: IrlQueueEntry | null;
  /** Other members waiting for this activity in this city, or null when unread. */
  waiting: number | null;
  /** True when `irl_queue_entries` is not present on this deployment. */
  unsupported: boolean;
}) {
  if (entry && entry.city === city && entry.activityCategory === activity) {
    return (
      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-2 ring-brand-500">
        <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-800">
          <span aria-hidden="true" className="inline-block size-2 rounded-full bg-brand-500" />
          You&apos;re in line
        </p>
        <h2 className="mt-2 text-lg font-semibold tracking-tight text-slate-900">
          This is your current plan
        </h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-slate-500">
              <CalendarDays aria-hidden="true" className="size-3.5" />
              When
            </dt>
            <dd className="text-right font-medium text-slate-900">
              {daysSummary(entry.days)} · {timesSummary(entry.times)}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-3">
            <dt className="flex items-center gap-1.5 text-slate-500">
              <MapPin aria-hidden="true" className="size-3.5" />
              Where
            </dt>
            <dd className="max-w-[60%] text-right font-medium text-slate-900">
              {areaLabels(entry.city, entry.areas).join(", ")} · {cityLabel(entry.city)}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Link
            href={irlLineHref()}
            className="inline-flex h-11 items-center gap-1.5 rounded-full bg-brand-500 px-4 text-sm font-semibold text-brand-950 transition hover:bg-brand-600"
          >
            Open my line
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <Link
            href={irlStepHref(city, activity, "when")}
            className="inline-flex h-11 items-center text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            Change when or where
          </Link>
          <form action={leaveIrlLineAction} className="ms-auto">
            <button
              type="submit"
              className="inline-flex h-11 items-center rounded-full px-3 text-sm font-semibold text-red-600 transition hover:bg-red-50"
            >
              Leave the line
            </button>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl bg-white/85 p-5 ring-1 ring-white">
      <p className="flex items-center gap-2 text-sm font-semibold text-brand-900">
        <Users aria-hidden="true" className="size-4" />
        {unsupported ? "The line is not available yet" : waitingCopy(waiting)}
      </p>

      {unsupported ? (
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          This deployment has no IRL queue table yet, so nothing can be written to the line. You
          can still host a meetup with a public place, or browse the meetups already scheduled.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Getting in line saves the days, times and areas that work for you. It is a place in a
            queue — not a confirmed meetup — and you can leave at any time.
          </p>

          {entry ? (
            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 ring-1 ring-amber-100">
              You already have a line in {cityLabel(entry.city)}. Getting in line here replaces it.
            </p>
          ) : null}

          <Link
            href={irlStepHref(city, activity, "when")}
            className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-brand-500 px-5 text-sm font-semibold text-brand-950 transition hover:bg-brand-600"
          >
            Get in line
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
        </>
      )}
    </section>
  );
}
