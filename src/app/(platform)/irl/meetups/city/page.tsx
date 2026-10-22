import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { CityPicker } from "@/features/irl/components/city-picker";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { irlCityHref } from "@/features/irl/filters";
import { resolveIrlCity } from "@/features/irl/rules";
import { getMyLine } from "@/features/irl/queries";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = { searchParams: Promise<RawSearchParams> };

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/**
 * "Which city?"
 *
 * The one place a city is chosen. The reference draws it as a calm list of
 * cities under a progress mark, and every city in it is a place the line is
 * actually open in — configuration, not a suggestion.
 *
 * Choosing a city returns to the grid with the city in the URL, so the choice
 * survives a refresh and can be shared.
 */
export default function IrlCityStepPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlCityStepFallback />}>
      <IrlCityStepScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlCityStepScreen({ searchParams }: PageProps) {
  const params = await searchParams;
  const viewer = await requireViewer("/irl/meetups/city");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const line = await getMyLine();
  const city = resolveIrlCity({
    requested: first(params.city),
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });

  return (
    <IrlFlowShell
      backHref={irlCityHref(city.value)}
      backLabel={`Back to meetups in ${city.label}`}
      step={2}
      progressLabel="Step 2 of 3: find your people, choose your city, then get in line"
      title="Which city?"
      subtitle="We'll show meetup areas on the map."
      narrow
    >
      <CityPicker active={city.value} />
    </IrlFlowShell>
  );
}

function IrlCityStepFallback() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-44" />
      <div className="mt-10 space-y-3">
        <Skeleton className="h-20 w-full rounded-3xl" />
        <Skeleton className="h-20 w-full rounded-3xl" />
      </div>
    </div>
  );
}
