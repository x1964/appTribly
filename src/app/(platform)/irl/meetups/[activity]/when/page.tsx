import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { ActivityVisual } from "@/features/irl/components/activity-visual";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { DayPicker } from "@/features/irl/components/day-picker";
import { irlActivityHref, parseIrlStep } from "@/features/irl/filters";
import { readRememberedIrlCity } from "@/features/irl/location-server";
import { getDayWaitingCounts, getMyLine } from "@/features/irl/queries";
import {
  activityMeta,
  isGatedIrlActivity,
  isIrlActivity,
  irlActivityUnlocked,
  resolveIrlCity,
} from "@/features/irl/rules";
import { getMyAttendedIrlMeetupsCount } from "@/features/sessions/queries";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/** Step 1 of 3: "When works?" - the days that are free, with real counts. */
export default function IrlWhenPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlStepFallback />}>
      <IrlWhenScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlWhenScreen({ params, searchParams }: PageProps) {
  const { activity } = await params;
  if (!isIrlActivity(activity)) notFound();
  const meta = activityMeta(activity);

  const viewer = await requireViewer(`/irl/meetups/${activity}/when`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const query = await searchParams;
  const line = await getMyLine();
  const city = resolveIrlCity({
    requested: first(query.city),
    cookieCity: await readRememberedIrlCity(),
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });

  const step = parseIrlStep(query);

  // A gated plan that is still locked sends the member back to the activity
  // screen, which is where the lock and the progress are explained.
  if (isGatedIrlActivity(activity)) {
    const outings = await getMyAttendedIrlMeetupsCount();
    if (!irlActivityUnlocked(outings)) {
      redirect(`${irlActivityHref(city.value, activity)}#irl-locked-heading`);
    }
  }

  const waiting = await getDayWaitingCounts(city.value, activity);

  return (
    <IrlFlowShell
      backHref={irlActivityHref(city.value, activity)}
      backLabel={`Back to ${meta.label}`}
      step={1}
      progressLabel="Step 1 of 3: when works"
      icon={<ActivityVisual value={activity} size="lg" />}
      title="When works?"
      subtitle="Weekdays, weekends, or both."
      narrow
    >
      <DayPicker
        city={city.value}
        activity={activity}
        counts={waiting.counts}
        failed={waiting.failed}
        initialDays={step.days}
      />
      <p className="mt-6 text-center text-xs text-slate-500">
        Real counts of other members free then.{" "}
        <Link
          className="underline underline-offset-4 hover:text-brand-900"
          href={irlActivityHref(city.value, activity)}
        >
          Back to {meta.label}
        </Link>
      </p>
    </IrlFlowShell>
  );
}

function IrlStepFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-56" />
      <div className="mt-10 flex flex-col gap-4">
        <Skeleton className="h-24 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-3xl" />
      </div>
    </div>
  );
}
