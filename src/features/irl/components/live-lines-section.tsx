import Link from "next/link";
import { ArrowRight, CalendarPlus, Clock3, MapPin, Sparkles } from "lucide-react";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlActivityHref, irlCityHref } from "@/features/irl/filters";
import {
  areaLabels,
  cityLabel,
  daysSummary,
  timesSummary,
} from "@/features/irl/rules";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { profileHref } from "@/lib/username";
import { sessionCategoryLabel } from "@/lib/labels";
import type { IrlLiveLinesRead } from "@/features/irl/queries";

/**
 * "In line right now" — live IRL lines, drawn on the Meetups surfaces (0049).
 *
 * A place in line and a scheduled meetup are two different things, and this
 * component keeps them apart on purpose: it never prints a seat count, a start
 * instant, a venue or a "going" number, because a line has none of those. What
 * it draws is exactly what `irl_city_lines()` returned: the member, the activity,
 * the areas they will travel to, when they are free, and whether the viewer
 * shares an interest. Every card links to the activity screen, where the viewer
 * gets into line themselves, and offers the honest next step — hosting a real
 * meetup for that plan.
 *
 * Failure and absence are different statements. A read that failed says so; an
 * empty read renders nothing, because "nobody is in line" is already said by the
 * screen that owns the city, and a second empty box adds no information.
 *
 * A deployment without 0049 (`unsupported`) draws nothing at all: offering the
 * section would promise a read the database cannot answer.
 */
export function LiveLinesSection({
  result,
  city,
  cityLabelText,
  className,
}: {
  result: IrlLiveLinesRead;
  /** The IRL city value the lines are filtered by, or null for every city. */
  city: string | null;
  /** The heading's place name. Omitted when the read is not city-scoped. */
  cityLabelText?: string | null;
  className?: string;
}) {
  if (result.unsupported) return null;

  if (result.failed) {
    return (
      <Alert tone="warning" className={className} title="Live lines are unavailable">
        <p>
          We could not check who is in line just now. Scheduled meetups below are unaffected —
          refresh to try again.
        </p>
      </Alert>
    );
  }

  if (result.lines.length === 0) return null;

  const heading = cityLabelText ? `In line in ${cityLabelText}` : "In line right now";
  const firstCity = result.lines[0]?.city ?? city;
  const browseHref = firstCity ? irlCityHref(firstCity) : "/irl";

  return (
    <section className={className} aria-labelledby="live-lines-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="live-lines-heading"
            className="flex flex-wrap items-center gap-2 text-lg font-semibold tracking-tight text-slate-900"
          >
            {heading}
            <span
              aria-label={`${result.total} ${result.total === 1 ? "line" : "lines"}`}
              className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200"
            >
              {result.total}
            </span>
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
            People who are free for one of these plans. A place in line is interest, not a booked
            meetup.
          </p>
        </div>

        <Link
          href={browseHref}
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-800 hover:text-brand-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Open IRL
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {result.lines.map((line) => {
          const place = areaLabels(line.city, line.areas).join(" · ");
          const window = [daysSummary(line.days), timesSummary(line.times)]
            .filter((value) => value.length > 0)
            .join(" · ");
          const hostHref = `/events/new?format=in_person&category=${encodeURIComponent(
            line.activityCategory,
          )}&city=${encodeURIComponent(cityLabel(line.city))}`;

          return (
            <li
              key={line.memberId}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start gap-3">
                <ActivityVisual value={line.activityCategory} size="sm" />

                <div className="min-w-0 flex-1">
                  <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-brand-800">
                    {sessionCategoryLabel(line.activityCategory)}
                  </p>

                  <h3 className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Avatar name={line.displayName} src={line.avatarUrl} size="sm" />
                    <Link
                      href={profileHref(line.username)}
                      className="truncate underline-offset-2 hover:text-brand-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                      dir="auto"
                    >
                      {line.displayName}
                    </Link>
                  </h3>

                  {place ? (
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600">
                      <MapPin aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                      <span className="min-w-0 break-words" dir="auto">
                        {place}
                      </span>
                    </p>
                  ) : null}

                  {window ? (
                    <p className="mt-0.5 flex items-start gap-1.5 text-xs text-slate-500">
                      <Clock3 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-400" />
                      <span className="min-w-0 break-words" dir="auto">
                        {window}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-slate-500">Open on time — any day works.</p>
                  )}

                  {line.sharedInterests.length > 0 ? (
                    <p className="mt-1 flex items-start gap-1.5 text-xs text-brand-800">
                      <Sparkles aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      <span className="min-w-0 break-words">
                        You both like {line.sharedInterests.slice(0, 3).join(", ")}
                      </span>
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                {/*
                  "Join the plan" was `bg-brand-600 text-white`, which is about
                  3.1:1 — the one place in the product that broke the palette's
                  own rule that a solid brand fill carries brand-950 ink. It is
                  the shared primary now, at the same size as the outline next
                  to it.
                */}
                <Link
                  href={irlActivityHref(line.city, line.activityCategory)}
                  className={buttonClasses("primary", "sm", "px-3 text-xs")}
                >
                  Join the plan
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Link>

                <Link
                  href={hostHref}
                  className={buttonClasses("outline", "sm", "px-3 text-xs")}
                >
                  <CalendarPlus aria-hidden="true" className="size-3.5" />
                  Host it
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      {result.total > result.lines.length ? (
        <p className="mt-3 text-center text-xs text-slate-500">
          Showing {result.lines.length} of {result.total} live lines
          {cityLabelText ? ` in ${cityLabelText}` : ""}.
        </p>
      ) : null}
    </section>
  );
}
