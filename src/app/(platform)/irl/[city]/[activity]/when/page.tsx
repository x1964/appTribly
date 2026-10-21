import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { DayPicker } from "@/features/irl/components/day-picker";
import { parseIrlStep, irlCityHref } from "@/features/irl/filters";
import { getDayWaitingCounts } from "@/features/irl/queries";
import { activityMeta, findIrlCity, isIrlActivity } from "@/features/irl/rules";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string; activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/** Step 1 of 3: "When works?" - the days that are free, with real counts. */
export default function IrlWhenPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlStepFallback />}>
      <IrlWhenScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlWhenScreen({ params, searchParams }: PageProps) {
  const { city: cityValue, activity } = await params;
  const city = findIrlCity(cityValue);
  if (!city) notFound();

  if (!isIrlActivity(activity)) notFound();
  const meta = activityMeta(activity);

  const viewer = await requireViewer(`/irl/${cityValue}/${activity}/when`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const step = parseIrlStep(await searchParams);
  const waiting = await getDayWaitingCounts(city.value, activity);

  return (
    <IrlFlowShell
      backHref={irlCityHref(city.value)}
      backLabel={`Back to ${city.label} activities`}
      step={1}
      icon={meta.emoji}
      title="When works?"
      subtitle="Weekdays, weekends, or both."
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
          href={irlCityHref(city.value)}
        >
          Pick another activity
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
