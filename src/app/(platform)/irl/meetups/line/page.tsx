import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { leaveIrlLineAction } from "@/features/irl/actions";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { LineActions } from "@/features/irl/components/line-actions";
import { LineMap, PIN_TONE_RINGS } from "@/features/irl/components/line-map";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { irlCityHref, irlStepHref } from "@/features/irl/filters";
import { getLineMatches, getMyLine } from "@/features/irl/queries";
import {
  activityMeta,
  areaLabels,
  blobTone,
  cityLabel,
  daysSummary,
  findIrlCity,
  lineSummary,
  matchReason,
  timesSummary,
} from "@/features/irl/rules";
import { IRL_LINE_REFRESH_SECONDS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/avatar";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { profileHref } from "@/lib/username";

/**
 * "You're in line"
 *
 * Everything drawn here is real: the number of matched members, their names and
 * the overlap that made them a match all come from `irl_line_matches()` in the
 * same read. The page re-reads itself on a slow poll, because a match appears
 * when somebody else joins, not when this tab does something.
 */
export default function IrlLinePage() {
  return (
    <Suspense fallback={<IrlLineFallback />}>
      <IrlLineScreen />
    </Suspense>
  );
}

async function IrlLineScreen() {
  const viewer = await requireViewer("/irl/meetups/line");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const line = await getMyLine();
  if (line.failed) {
    return (
      <IrlFlowShell
        backHref={irlCityHref()}
        backLabel="Back to meetups"
        title="We could not open your line"
        subtitle="Refresh the page to try again. Your place is still saved."
      >
        <div className="flex justify-center">
          <Link
            href={irlCityHref()}
            className="text-sm font-semibold text-brand-800 underline underline-offset-4"
          >
            Back to meetups
          </Link>
        </div>
      </IrlFlowShell>
    );
  }

  if (!line.entry) redirect(irlCityHref());

  const entry = line.entry;
  const result = await getLineMatches();
  const meta = activityMeta(entry.activityCategory);
  const matches = result.matches;
  const city = findIrlCity(entry.city);
  const areaText = areaLabels(entry.city, entry.areas).join(", ");
  const subtitle = result.failed
    ? "We could not check the line just now."
    : matches.length === 0
      ? "Finding your people…"
      : "Your people are here.";

  return (
    <IrlFlowShell
      backHref={irlCityHref(entry.city)}
      backLabel="Back to meetups"
      action={
        <form action={leaveIrlLineAction}>
          <SubmitButton
            variant="ghost"
            size="sm"
            pendingLabel="Leaving…"
            className="text-red-600 hover:bg-red-50"
          >
            Leave the line
          </SubmitButton>
        </form>
      }
      title="You're in line"
      subtitle={<span className="font-medium text-brand-800">{subtitle}</span>}
    >
      {/* Your plan, up front */}
      <section className="animate-fade-up rounded-[1.7rem] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)]">
        <div className="flex items-center gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-[1.2rem] bg-gradient-to-br from-brand-50 to-brand-100/60 ring-1 ring-brand-100">
            <ActivityVisual value={entry.activityCategory} size="lg" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-300 px-2.5 py-1 text-[11px] font-bold text-lime-950">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-lime-800" />
              You&apos;re in line
            </span>
            <p className="mt-1.5 truncate text-lg font-bold text-slate-900">
              {meta.label} · {cityLabel(entry.city)}
            </p>
          </div>
          <Link
            href={irlStepHref(entry.city, entry.activityCategory, "when")}
            className="shrink-0 text-xs font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            Change
          </Link>
        </div>

        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your plan">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-100">
            <CalendarDays aria-hidden="true" className="size-3.5 text-brand-600" />
            {daysSummary(entry.days)} · {timesSummary(entry.times)}
          </li>
          <li
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-100"
            title={areaText}
          >
            <MapPin aria-hidden="true" className="size-3.5 shrink-0 text-brand-600" />
            <span className="max-w-[13rem] truncate">{areaText}</span>
          </li>
        </ul>
      </section>

      {/* The line, on the map */}
      {city ? (
        <section className="mt-5 animate-fade-up" style={{ animationDelay: "90ms" }}>
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-slate-900">Your line on the map</h2>
            <span className="text-[11px] font-semibold text-slate-500">
              {matches.length > 0 ? `${matches.length} matched` : "waiting for matches"}
            </span>
          </div>
          <LineMap city={city} myAreas={entry.areas} matches={matches} />
        </section>
      ) : null}

      <section
        className="mt-5 animate-fade-up rounded-[1.7rem] bg-white/85 p-5 ring-1 ring-white backdrop-blur-sm"
        style={{ animationDelay: "160ms" }}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="relative flex flex-col items-center">
            <span
              aria-hidden="true"
              className="absolute -top-1.5 left-1/2 h-1.5 w-16 -translate-x-1/2 overflow-hidden rounded-full bg-brand-200"
            >
              <span className="block h-full w-1/2 animate-pulse rounded-full bg-brand-500" />
            </span>
            <p className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-900/5">
              <span
                aria-hidden="true"
                className="inline-block size-2.5 animate-pulse rounded-full bg-brand-500"
              />
              {result.failed
                ? "line check failed"
                : matches.length > 0
                  ? "your people are here"
                  : "finding your people"}
            </p>
          </div>

          <p className="text-sm text-slate-600">{lineSummary(result.failed ? null : matches.length)}</p>
          <p className="text-sm text-slate-600">
            People who match your areas and days appear here as they join.
          </p>

          <LineActions refreshSeconds={IRL_LINE_REFRESH_SECONDS} />

          <p className="text-xs text-slate-500">
            This page checks again every {IRL_LINE_REFRESH_SECONDS} seconds.
          </p>
        </div>
      </section>

      {matches.length > 0 ? (
        <section
          className="mt-6 animate-fade-up rounded-[1.7rem] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5"
          style={{ animationDelay: "220ms" }}
        >
          <h2 className="text-base font-semibold text-slate-900">Open to the same plan</h2>
          <p className="mt-1 text-xs text-slate-500">
            Same city, same activity, at least one shared area and day.
          </p>
          <ul className="mt-3 flex flex-col gap-2.5">
            {matches.map((match, index) => (
              <li
                key={match.memberId}
                className="animate-fade-up"
                style={{ animationDelay: `${index * 70}ms` }}
              >
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50/70 p-3 ring-1 ring-slate-900/5">
                  <span
                    className={cn(
                      "rounded-full ring-2 ring-offset-2 ring-offset-slate-50/70",
                      PIN_TONE_RINGS[blobTone(match.memberId)] ?? "ring-slate-300",
                    )}
                  >
                    <Avatar name={match.displayName} src={match.avatarUrl} size="md" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {match.displayName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {matchReason(entry.city, match.sharedAreas, match.sharedDays)}
                      {match.sharedTimes.length > 0
                        ? ` · ${timesSummary(match.sharedTimes)}`
                        : " · any time"}
                    </p>
                  </div>
                  <Link
                    href={profileHref(match.username)}
                    className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 ring-1 ring-slate-200 transition hover:border-brand-400 hover:text-brand-900 hover:ring-brand-300"
                  >
                    Profile
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-8 flex flex-col items-center gap-2">
        <Link
          href={`/events?city=${encodeURIComponent(cityLabel(entry.city))}`}
          className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
        >
          Browse scheduled meetups in {cityLabel(entry.city)}
        </Link>
        <p className="text-center text-xs text-slate-500">
          Not finding anyone? A host may already have the plan you are looking for.
        </p>
      </div>
    </IrlFlowShell>
  );
}

function IrlLineFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-56" />
      <Skeleton className="mt-10 h-72 w-full rounded-3xl" />
      <Skeleton className="mx-auto mt-6 h-10 w-48 rounded-full" />
    </div>
  );
}
