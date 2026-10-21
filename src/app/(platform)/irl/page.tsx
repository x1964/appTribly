import { Suspense } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { getMyLine } from "@/features/irl/queries";
import { activityMeta, cityLabel, daysSummary } from "@/features/irl/rules";
import { irlCityHref, irlLineHref } from "@/features/irl/filters";
import { IRL_CITIES } from "@/lib/constants";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { Alert } from "@/components/ui/alert";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

/**
 * "Which city?"
 *
 * The two cities are product configuration (`IRL_CITIES`), not a guess about
 * where members are. Nothing on this screen counts, so there is nothing to
 * invent: the next screen holds the real waiting counts.
 */
export default function IrlCityPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<IrlCityFallback />}>
      <IrlCityScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlCityScreen({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireViewer("/irl");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const [line, feedback] = await Promise.all([getMyLine(), searchParams]);
  const notice = productFeedbackFromSearchParams(feedback);

  return (
    <IrlFlowShell
      backHref="/sessions?format=in_person"
      backLabel="Back to meetups"
      title="Which city?"
      subtitle="We'll show meetup areas on the map."
    >
      {notice ? (
        <Alert tone={notice.tone} className="mb-5">
          {notice.message}
        </Alert>
      ) : null}

      {line.entry ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-brand-200/60">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="inline-flex size-9 items-center justify-center rounded-full bg-brand-50 text-base"
            >
              {activityMeta(line.entry.activityCategory).emoji}
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">You are in line in {cityLabel(line.entry.city)}</p>
              <p className="text-xs text-slate-500">
                {activityMeta(line.entry.activityCategory).label} · {daysSummary(line.entry.days)}
              </p>
            </div>
          </div>
          <Link
            href={irlLineHref()}
            className="text-sm font-semibold text-brand-800 underline underline-offset-4 hover:text-brand-900"
          >
            Open your line
          </Link>
        </div>
      ) : null}

      <ul className="flex flex-col gap-4">
        {IRL_CITIES.map((city) => (
          <li key={city.value}>
            <Link
              href={irlCityHref(city.value)}
              className="group flex items-center gap-4 rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:-translate-y-0.5 sm:p-6"
            >
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <MapPin aria-hidden="true" className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-lg font-semibold text-slate-900">{city.label}</span>
                <span className="block text-sm text-slate-500">{city.country}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-8 text-center text-xs leading-relaxed text-slate-500">
        The line opens in the cities Tribly is matching in. More cities are added when there are
        enough members to make a meetup likely, not before.
      </p>
    </IrlFlowShell>
  );
}

function IrlCityFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-48" />
      <div className="mt-10 flex flex-col gap-4">
        <Skeleton className="h-24 w-full rounded-3xl" />
        <Skeleton className="h-24 w-full rounded-3xl" />
      </div>
    </div>
  );
}
