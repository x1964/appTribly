import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/features/auth/queries";
import { AreaPicker } from "@/features/irl/components/area-picker";
import { irlStepHref, parseIrlStep, irlActivityHref } from "@/features/irl/filters";
import { readRememberedIrlCity } from "@/features/irl/location-server";
import { getMyLine } from "@/features/irl/queries";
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

/** Step 3 of 3: "Where in {city}?" - the map, the areas and the write. */
export default function IrlWherePage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlWhereFallback />}>
      <IrlWhereScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlWhereScreen({ params, searchParams }: PageProps) {
  const { activity } = await params;
  if (!isIrlActivity(activity)) notFound();

  const viewer = await requireViewer(`/irl/meetups/${activity}/where`);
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
