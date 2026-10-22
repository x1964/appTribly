import { Suspense } from "react";
import { cookies } from "next/headers";
import { requireViewer } from "@/features/auth/queries";
import { CityPicker } from "@/features/irl/components/city-picker";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { UseMyLocationButton } from "@/features/irl/components/location-prompt";
import { irlCityHref } from "@/features/irl/filters";
import { IRL_CITY_COOKIE } from "@/features/irl/location";
import { findIrlCity, matchIrlCity, resolveIrlCity } from "@/features/irl/rules";
import { getMyLine } from "@/features/irl/queries";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import { productFeedbackFromSearchParams } from "@/lib/notices";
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
 * Two ways in: ask the browser for a position once (handled by
 * `UseMyLocationButton`, never automatically) or pick from the list. Either
 * answer is remembered in a cookie; the manual list is always visible, so a
 * refused permission is never a dead end.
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

  const cookieStore = await cookies();
  const rememberedCity = cookieStore.get(IRL_CITY_COOKIE)?.value ?? null;

  const line = await getMyLine();
  const requestedCity = first(params.city);
  const hasCitySignal =
    Boolean(requestedCity && findIrlCity(requestedCity)) ||
    Boolean(rememberedCity && findIrlCity(rememberedCity)) ||
    Boolean(line.entry?.city && findIrlCity(line.entry.city)) ||
    Boolean(matchIrlCity(viewer.profile?.city));
  const city = resolveIrlCity({
    requested: requestedCity,
    cookieCity: rememberedCity,
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });
  const notice = productFeedbackFromSearchParams(params);

  return (
    <IrlFlowShell
      backHref={hasCitySignal ? irlCityHref(city.value) : irlCityHref()}
      backLabel={hasCitySignal ? `Back to meetups in ${city.label}` : "Back to IRL"}
      step={2}
      progressLabel="Step 2 of 3: find your people, choose your city, then get in line"
      title="Which city?"
      subtitle="Choose where you want to meet. You can change it at any time."
      narrow
    >
      {notice ? (
        <Alert tone={notice.tone} className="mb-5">
          {notice.message}
        </Alert>
      ) : null}

      <UseMyLocationButton />

      <p className="mt-6 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
        Or pick a city
      </p>

      <div className="mt-3">
        <CityPicker active={hasCitySignal ? city.value : null} />
      </div>
    </IrlFlowShell>
  );
}

function IrlCityStepFallback() {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-44" />
      <Skeleton className="mx-auto mt-4 h-5 w-64" />
      <Skeleton className="mt-7 h-24 w-full rounded-3xl" />
      <div className="mt-6 space-y-3">
        <Skeleton className="h-20 w-full rounded-3xl" />
        <Skeleton className="h-20 w-full rounded-3xl" />
      </div>
    </div>
  );
}
