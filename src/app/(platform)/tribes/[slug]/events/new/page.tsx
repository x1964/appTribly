import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionForm } from "@/features/sessions/components/session-form";
import { getTribeBySlug } from "@/features/tribes/queries";
import { canModerate } from "@/features/tribes/rules";
import { SESSION_CAPACITY, SESSION_CATEGORIES } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Schedule an event for one community.
 *
 * Only an owner, admin or moderator reaches the form; the insert policy on
 * `cowork_sessions` requires `can_moderate_tribe(community_id)` as well, so a
 * tampered form cannot pin an event to a community the caller does not manage.
 */

type Params = Promise<{ slug: string }>;

function nextHourIso(): string {
  const now = new Date();
  const next = new Date(now);
  next.setMinutes(0, 0, 0);
  next.setHours(next.getHours() + 1);
  return next.toISOString();
}

export default function NewTribeEventPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<NewTribeEventFallback />}>
      <NewTribeEventScreen params={params} />
    </Suspense>
  );
}

async function NewTribeEventScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/events/new`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community events" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!canModerate(tribe.viewerRole)) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 pt-5">
          <p className="text-sm text-slate-700">
            Only the owner, admins and moderators can schedule events for {tribe.name}.
          </p>
          <Link
            href={`/tribes/${tribe.slug}/events`}
            className="text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            Back to events
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={`/tribes/${tribe.slug}/events`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to events
        </Link>
        <h2 className="mt-3 text-xl font-semibold tracking-tight text-slate-900">
          Schedule an event for {tribe.name}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          The event lives in the main events directory, but only members of this community can read
          it while the community is private or password protected.
        </p>
      </div>

      {!viewer.profile?.onboarding_completed_at ? (
        <Alert tone="warning" title="Your profile is not finished">
          <p>
            Members decide whether to join partly on the host.{" "}
            <Link href="/onboarding" className="font-medium underline">
              Finish your profile
            </Link>{" "}
            first — you can still schedule the event now.
          </p>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="pt-5">
          <SessionForm
            mode="create"
            communityId={tribe.id}
            submitLabel="Schedule event"
            defaults={{
              title: "",
              description: "",
              startsAt: nextHourIso(),
              durationMinutes: 60,
              format: "online",
              category: SESSION_CATEGORIES[0]?.value ?? "coworking",
              city: "",
              locationText: "",
              capacity: SESSION_CAPACITY.defaultValue,
              coverKey: "",
              meetingUrl: "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}

function NewTribeEventFallback() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-full max-w-96" />
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
