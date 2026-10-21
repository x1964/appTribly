import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import { IRL_ACTIVITIES, findIrlCity, waitingCopy } from "@/features/irl/rules";
import { irlStepHref } from "@/features/irl/filters";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Skeleton } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

type PageProps = { params: Promise<{ city: string }> };

/**
 * "Find your people"
 *
 * The grid is the activity catalogue, and each caption is a real count of other
 * members waiting in this city (0024 excludes the caller). A failed count read
 * says so instead of drawing a zero.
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

  const [waiting, line] = await Promise.all([getActivityWaitingCounts(city.value), getMyLine()]);
  const currentActivity = line.entry?.city === city.value ? line.entry.activityCategory : null;

  return (
    <IrlFlowShell
      backHref="/irl"
      backLabel="Change city"
      title="Find your people"
      subtitle="Pick something you'd actually do, then get in line."
    >
      <p className="mb-6 flex items-center justify-center gap-1.5 text-sm font-medium text-brand-800">
        <MapPin aria-hidden="true" className="size-4" />
        Meetups in {city.label}
      </p>

      <ul className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-x-6 sm:gap-y-5">
        {IRL_ACTIVITIES.map((activity) => {
          const isMine = currentActivity === activity.value;
          return (
            <li key={activity.value} className="flex flex-col">
              <Link
                href={irlStepHref(city.value, activity.value, "when")}
                className={cn(
                  "group relative flex min-h-40 flex-col items-center justify-center gap-3 rounded-3xl bg-white px-3 pb-5 pt-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-24px_rgba(15,23,42,0.45)] ring-1 transition hover:-translate-y-0.5 hover:shadow-lg sm:min-h-44",
                  isMine ? "ring-2 ring-brand-500" : "ring-slate-900/5",
                )}
              >
                {isMine ? (
                  <span className="absolute right-2 top-2 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-800">
                    Your line
                  </span>
                ) : null}
                <span aria-hidden="true" className="text-[2.5rem] leading-none drop-shadow-sm sm:text-5xl">
                  {activity.emoji}
                </span>
                <span className="text-sm font-semibold leading-snug text-slate-900">
                  {activity.label}
                </span>
              </Link>
              <p
                className={cn(
                  "mt-2 text-center text-xs font-medium",
                  waiting.failed ? "text-slate-500" : "text-brand-800",
                )}
              >
                {waitingCopy(waiting.failed ? null : (waiting.counts[activity.value] ?? 0))}
              </p>
            </li>
          );
        })}
      </ul>

      <div className="mt-12">
        <h2 className="text-center text-lg font-semibold tracking-tight text-slate-900">
          Already together?
        </h2>
        <Link
          href={`/sessions?format=in_person&city=${encodeURIComponent(city.label)}`}
          className="mt-4 flex items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-[#b6f24a] text-slate-900">
            <CalendarDays aria-hidden="true" className="size-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-slate-900">
              Browse meetups in {city.label}
            </span>
            <span className="block text-xs text-slate-500">
              Plans that already have a host, a place and a time.
            </span>
          </span>
        </Link>
      </div>
    </IrlFlowShell>
  );
}

function IrlActivitiesFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-64" />
      <div className="mt-10 grid grid-cols-2 gap-4">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-44 w-full rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
