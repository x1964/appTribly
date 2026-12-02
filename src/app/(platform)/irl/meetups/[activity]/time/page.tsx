import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { TimePicker } from "@/features/irl/components/time-picker";
import { irlStepHref, parseIrlStep } from "@/features/irl/filters";
import { readRememberedIrlCity } from "@/features/irl/location-server";
import { getMyLine } from "@/features/irl/queries";
import {
  activityMeta,
  isGatedIrlActivity,
  isIrlActivity,
  irlActivityUnlocked,
  resolveIrlCity,
} from "@/features/irl/rules";
import { irlActivityHref } from "@/features/irl/filters";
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

/** Step 2 of 3: "What time of day?" - optional, multi-select. */
export default function IrlTimePage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlTimeFallback />}>
      <IrlTimeScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlTimeScreen({ params, searchParams }: PageProps) {
  const { activity } = await params;
  if (!isIrlActivity(activity)) notFound();

  const viewer = await requireViewer(`/irl/meetups/${activity}/time`);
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
  if (step.days.length === 0) {
    redirect(irlStepHref(city.value, activity, "when"));
  }

  if (isGatedIrlActivity(activity)) {
    const outings = await getMyAttendedIrlMeetupsCount();
    if (!irlActivityUnlocked(outings)) {
      redirect(`${irlActivityHref(city.value, activity)}#irl-locked-heading`);
    }
  }

  return (
    <IrlFlowShell
      backHref={irlStepHref(city.value, activity, "when", step)}
      backLabel="Back to the days"
      step={2}
      progressLabel="Step 2 of 3: what time of day"
      title="What time of day?"
      subtitle="Pick one or more. We'll match around it."
      narrow
    >
      <TimePicker
        city={city.value}
        activity={activity}
        days={step.days}
        initialTimes={step.times}
      />
      <p className="mt-8 text-center text-xs text-slate-500">
        {activityMeta(activity).label} in {city.label}
      </p>
    </IrlFlowShell>
  );
}

function IrlTimeFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-64" />
      <div className="mt-10 grid grid-cols-3 gap-4">
        <Skeleton className="h-36 rounded-3xl" />
        <Skeleton className="h-36 rounded-3xl" />
        <Skeleton className="h-36 rounded-3xl" />
      </div>
    </div>
  );
}
