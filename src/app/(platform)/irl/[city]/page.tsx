import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MessageSquare, Sparkles } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityGrid } from "@/features/irl/components/activity-grid";
import { CitySwitcher } from "@/features/irl/components/city-switcher";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import { findIrlCity } from "@/features/irl/rules";
import { getCityMeetupCounts } from "@/features/sessions/queries";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";

type PageProps = { params: Promise<{ city: string }> };

/**
 * "Find your people"
 *
 * The grid is the activity catalogue, and each card carries two real facts: how
 * many other members are waiting in this city, and whether a meetup is already
 * scheduled for that activity. Neither is inferred; a failed read says so
 * instead of drawing a zero, and "Meetup available" only appears when the
 * database returned a real upcoming row.
 */
export default function IrlActivitiesPage({ params }: PageProps) {
  return (
    <Suspense fallback={<IrlActivitiesFallback />}>
      <IrlActivitiesScreen params={params} />
    </Suspense>
  );
}

async function IrlActivitiesScreen({ params }: PageProps) {
  const { city: cityValue } = await params;
  const city = findIrlCity(cityValue);
  if (!city) notFound();

  const viewer = await requireViewer(`/irl/${cityValue}`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const [waiting, line, meetups] = await Promise.all([
    getActivityWaitingCounts(city.value),
    getMyLine(),
    getCityMeetupCounts(city.label),
  ]);
  const currentActivity = line.entry?.city === city.value ? line.entry.activityCategory : null;

  return (
    <IrlFlowShell
      backHref="/irl"
      backLabel="Change city"
      title="Find your people"
      subtitle="Pick something you'd actually do, then meet people who want to do it too."
    >
      <CitySwitcher active={city.value} />

      <div className="mt-6">
        <ActivityGrid
          city={city.value}
          counts={waiting.counts}
          countsFailed={waiting.failed}
          meetupCounts={meetups.counts}
          meetupsFailed={meetups.failed}
          currentActivity={currentActivity}
          lineUnsupported={line.unsupported}
        />
      </div>

      <div className="mt-10 flex flex-col gap-3">
        <h2 className="text-center text-lg font-semibold tracking-tight text-slate-900">
          Already together?
        </h2>

        <Link
          href={`/sessions?format=in_person&city=${encodeURIComponent(city.label)}`}
          className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-[#b6f24a] text-slate-900">
            <CalendarDays aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-900">
              Browse meetups in {city.label}
            </span>
            <span className="block text-xs text-slate-500">
              Plans that already have a host, a place and a time.
            </span>
          </span>
        </Link>

        <Link
          href="/irl/game"
          className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-900">
            <Sparkles aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-900">Connection game</span>
            <span className="block text-xs text-slate-500">
              Questions to get past small talk, before or during the meetup.
            </span>
          </span>
        </Link>
      </div>

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
        <MessageSquare aria-hidden="true" className="size-3.5" />
        <Link href="/feedback" className="underline underline-offset-4 hover:text-brand-900">
          Report a problem
        </Link>{" "}
        or tell us what would make IRL better.
      </p>
    </IrlFlowShell>
  );
}

function IrlActivitiesFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-64" />
      <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-44 w-full rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
