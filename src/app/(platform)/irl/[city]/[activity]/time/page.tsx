import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { TimePicker } from "@/features/irl/components/time-picker";
import { parseIrlStep, irlStepHref } from "@/features/irl/filters";
import { activityMeta, findIrlCity, isIrlActivity } from "@/features/irl/rules";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string; activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/** Step 2 of 3: "What time of day?" - optional, multi-select. */
export default function IrlTimePage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlTimeFallback />}>
      <IrlTimeScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlTimeScreen({ params, searchParams }: PageProps) {
  const { city: cityValue, activity } = await params;
  const city = findIrlCity(cityValue);
  if (!city) notFound();
  if (!isIrlActivity(activity)) notFound();

  const viewer = await requireViewer(`/irl/${cityValue}/${activity}/time`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const step = parseIrlStep(await searchParams);
  if (step.days.length === 0) {
    redirect(irlStepHref(city.value, activity, "when"));
  }

  return (
    <IrlFlowShell
      backHref={irlStepHref(city.value, activity, "when", step)}
      backLabel="Back to the days"
      step={2}
      title="What time of day?"
      subtitle="Pick one or more. We'll match around it."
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
