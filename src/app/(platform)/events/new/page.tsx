import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionForm } from "@/features/sessions/components/session-form";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { SESSION_CAPACITY, SESSION_CATEGORIES, SESSION_CITY_LENGTH } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type SearchParams = Promise<RawSearchParams>;

/** The next full hour, as the create form's suggested start time. */
function nextHourIso(): string {
  const now = new Date();
  const next = new Date(now);
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  return next.toISOString();
}

function first(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

export default function NewSessionPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<NewSessionFallback />}>
      <NewSessionScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function NewSessionScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const viewer = await requireViewer("/events/new");
  if (viewer.status === "setup-required") return <SetupNotice area="Hosting a meetup" />;

  const catalogue = await getSkillCatalogue();

  // `IRL → Host a meetup` links here with `format=in_person`; the general
  // "Host an event" link opens the online default. A category in the URL is
  // honoured so a chip can preselect it, but only a real catalogue value.
  const irl = first(params.format) === "in_person";
  const requestedCategory = first(params.category);
  const category =
    SESSION_CATEGORIES.find((entry) => entry.value === requestedCategory)?.value ?? "coworking";

  // The IRL activity screen also passes the area it was browsed in. It is a
  // suggestion for the host to check, never a claim about the venue, so it is
  // bounded to the stored length and falls back to the profile's own city.
  const requestedCity = first(params.city)?.trim().slice(0, SESSION_CITY_LENGTH.max) ?? "";
  const suggestedCity =
    requestedCity.length >= SESSION_CITY_LENGTH.min ? requestedCity : (viewer.profile?.city ?? "");

  const backHref = irl ? "/events?format=in_person" : "/events";
  const backLabel = irl ? "Back to meetups" : "Back to events";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {backLabel}
        </Link>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">
          {irl ? "Host a meetup" : "Host an event"}
        </h1>
        <p className="mt-1 text-slate-600">
          {irl
            ? "Pick a public place, say what you will do, and open a few seats. Members join until the seats run out or the meetup starts."
            : "Pick a time, say what you will work on, and open a few seats. Members join until the seats run out or the session starts."}
        </p>
      </div>

      {!viewer.profile?.onboarding_completed_at ? (
        <Alert tone="warning" title="Your profile is not finished">
          <p>
            Members decide whether to join partly on the host.{" "}
            <Link href="/onboarding" className="font-medium underline">
              Finish your profile
            </Link>{" "}
            first — you can still schedule the {irl ? "meetup" : "event"} now.
          </p>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          <SessionForm
            mode="create"
            topicGroups={groupSkillsByCategory(catalogue)}
            submitLabel={irl ? "Schedule meetup" : "Schedule event"}
            defaults={{
              title: "",
              description: "",
              startsAt: nextHourIso(),
              durationMinutes: 60,
              format: irl ? "in_person" : "online",
              category,
              // The member's own profile area is a suggestion, not a fact about
              // the venue: they can change it before anything is written.
              city: irl ? suggestedCity : "",
              locationText: "",
              capacity: SESSION_CAPACITY.defaultValue,
              topicTags: [],
              coverKey: "",
              meetingUrl: "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function NewSessionFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 sm:px-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-96" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
