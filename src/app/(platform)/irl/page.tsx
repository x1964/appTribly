import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CalendarPlus,
  MapPin,
  MessageSquare,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ActivityGrid } from "@/features/irl/components/activity-grid";
import { CitySwitcher } from "@/features/irl/components/city-switcher";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { getActivityWaitingCounts, getMyLine } from "@/features/irl/queries";
import {
  activityMeta,
  cityLabel,
  daysSummary,
  resolveIrlCity,
  timesSummary,
} from "@/features/irl/rules";
import { getCityMeetupCounts } from "@/features/sessions/queries";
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
 * The IRL hub.
 *
 * One screen answers the three questions in order: which city, what would you
 * actually do, and is there already a plan? The city is a query parameter so the
 * hub keeps its identity while the grid changes, and `/irl/<city>` remains a
 * redirect for older links.
 *
 * Every number is real. The waiting count comes from the database aggregate for
 * this city (and never includes the viewer); "Meetup available" appears only
 * when at least one upcoming in-person meetup exists for that activity. A failed
 * read is reported as unavailable, never drawn as a zero.
 *
 * The meetups are the existing event system, not a second one: "Browse" and
 * "Host" open `/sessions?format=in_person`, and the activity screen joins a
 * meetup through the same `join_cowork_session()` RPC as the events directory.
 */
export default function IrlHubPage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlHubFallback />}>
      <IrlHubScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlHubScreen({ searchParams }: PageProps) {
  const params = await searchParams;
  const viewer = await requireViewer("/irl");
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  // The line is read first because it is also a hint for which city to open:
  // somebody with a live place in line should land on that city, not the first.
  const line = await getMyLine();
  const city = resolveIrlCity({
    requested: first(params.city),
    lineCity: line.entry?.city ?? null,
    profileCity: viewer.profile?.city ?? null,
  });

  const [waiting, meetups] = await Promise.all([
    getActivityWaitingCounts(city.value),
    getCityMeetupCounts(city.label),
  ]);

  const notice = productFeedbackFromSearchParams(params);
  const currentActivity = line.entry?.city === city.value ? line.entry.activityCategory : null;
  const meetupsHref = `/sessions?format=in_person&city=${encodeURIComponent(city.label)}`;
  const hostHref = `/sessions/new?format=in_person&city=${encodeURIComponent(city.label)}`;

  return (
    <IrlFlowShell
      backHref="/feed"
      backLabel="Back to Home"
      title="IRL"
      subtitle="Meet people in your city for the things you already love. Pick a city, pick an activity, then see who is free for it."
    >
      {notice ? (
        <Alert tone={notice.tone} className="mb-5">
          {notice.message}
        </Alert>
      ) : null}

      <CitySwitcher active={city.value} />

      {line.entry ? (
        <Link
          href="/irl/line"
          className="mt-5 flex items-center gap-4 rounded-3xl bg-slate-900 p-4 text-white shadow-sm transition hover:bg-slate-800"
        >
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-500 text-brand-950">
            <MapPin aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">
              You&apos;re in line for {activityMeta(line.entry.activityCategory).label}
            </span>
            <span className="mt-0.5 block text-xs text-slate-300">
              {cityLabel(line.entry.city)} · {daysSummary(line.entry.days)} ·{" "}
              {timesSummary(line.entry.times)}
            </span>
          </span>
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
        </Link>
      ) : null}

      <div className="mt-6">
        <ActivityGrid
          city={city.value}
          counts={waiting.counts}
          countsFailed={waiting.failed}
          meetupCounts={meetups.counts}
          meetupsFailed={meetups.failed}
          currentActivity={currentActivity}
          lineUnsupported={line.unsupported}
        />
      </div>

      <section className="mt-10" aria-labelledby="irl-destinations">
        <h2
          id="irl-destinations"
          className="text-lg font-semibold tracking-tight text-slate-900"
        >
          Already have a plan?
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Browse what is scheduled, host something yourself, or manage what you are already part
          of.
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <HubLink
            href={meetupsHref}
            icon={CalendarDays}
            title={`Browse meetups in ${city.label}`}
            description="Hosts, public places, times and real seat counts."
          />
          <HubLink
            href={hostHref}
            icon={CalendarPlus}
            title="Host a meetup"
            description="Name a public place, pick a time and open a few seats."
          />
          <HubLink
            href="/irl/my-activity"
            icon={Users}
            title="My IRL"
            description="Your place in line and the meetups you are part of."
          />
          <HubLink
            href="/irl/connection-game"
            icon={Sparkles}
            title="Connection game"
            description="A room to play from anywhere, or a card for the table."
          />
        </div>
      </section>

      <p className="mt-8 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
        <MessageSquare aria-hidden="true" className="size-3.5" />
        <Link href="/feedback" className="underline underline-offset-4 hover:text-brand-900">
          Report a problem
        </Link>{" "}
        or tell us what would make IRL better.
      </p>
    </IrlFlowShell>
  );
}

/** One destination card on the hub. Presentation only; every href is a real page. */
function HubLink({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_14px_30px_-24px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-lg"
    >
      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-900">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-slate-900">{title}</span>
        <span className="block text-xs text-slate-500">{description}</span>
      </span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-300" />
    </Link>
  );
}

function IrlHubFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-32" />
      <Skeleton className="mx-auto mt-4 h-5 w-72" />
      <Skeleton className="mx-auto mt-6 h-11 w-64 rounded-full" />
      <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <Skeleton key={key} className="h-44 w-full rounded-3xl" />
        ))}
      </div>
    </div>
  );
}
