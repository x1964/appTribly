import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { AreaPicker } from "@/features/irl/components/area-picker";
import { parseIrlStep, irlStepHref } from "@/features/irl/filters";
import { getMyLine } from "@/features/irl/queries";
import { activityMeta, findIrlCity, isIrlActivity } from "@/features/irl/rules";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ city: string; activity: string }>;
  searchParams: Promise<RawSearchParams>;
};

/** Step 3 of 3: "Where in {city}?" - the map, the areas and the write. */
export default function IrlWherePage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlWhereFallback />}>
      <IrlWhereScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlWhereScreen({ params, searchParams }: PageProps) {
  const { city: cityValue, activity } = await params;
  const city = findIrlCity(cityValue);
  if (!city) notFound();
  if (!isIrlActivity(activity)) notFound();

  const viewer = await requireViewer(`/irl/${cityValue}/${activity}/where`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const step = parseIrlStep(await searchParams);
  if (step.days.length === 0) {
    redirect(irlStepHref(city.value, activity, "when"));
  }

  const line = await getMyLine();
  const meta = activityMeta(activity);

  return (
    <AreaPicker
      city={city}
      activity={activity}
      activityLabel={meta.label}
      days={step.days}
      times={step.times}
      currentLine={
        line.entry
          ? { city: line.entry.city, activity: line.entry.activityCategory }
          : null
      }
      unavailable={line.unsupported}
    />
  );
}

function IrlWhereFallback() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <Skeleton className="h-72 w-full rounded-3xl" />
      <Skeleton className="mt-6 h-64 w-full rounded-3xl" />
    </div>
  );
}
