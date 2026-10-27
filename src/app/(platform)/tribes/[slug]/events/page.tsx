import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, CalendarDays } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionCard } from "@/features/sessions/components/session-card";
import { getCommunitySessions } from "@/features/sessions/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { getTribeBySlug } from "@/features/tribes/queries";
import { canModerate, isActiveMember } from "@/features/tribes/rules";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Upcoming events that belong to this community.
 *
 * `cowork_sessions.community_id` is the link; the listing view and its RLS keep a
 * private or password community's events out of everybody else's hands. Events a
 * member hosted in the directory are not listed here — only the ones pinned to
 * this community.
 */

type Params = Promise<{ slug: string }>;

export default function TribeEventsPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeEventsFallback />}>
      <TribeEventsScreen params={params} />
    </Suspense>
  );
}

async function TribeEventsScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/events`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community events" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus)) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The events"
      />
    );
  }

  const events = await getCommunitySessions(tribe.id, "upcoming");
  const canHost = canModerate(tribe.viewerRole);

  return (
    <div className="flex flex-col gap-4">
      <CommunitySectionHeading
        icon={CalendarDays}
        title="Events"
        description="Meetups and sessions this community has scheduled."
        action={
          canHost ? (
            <ButtonLink href={`/tribes/${tribe.slug}/events/new`} size="sm">
              <CalendarPlus aria-hidden="true" className="size-4" />
              New event
            </ButtonLink>
          ) : undefined
        }
      />

      {events.failed ? (
        <Alert tone="error">We could not load these events. Refresh the page to try again.</Alert>
      ) : events.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <CalendarDays aria-hidden="true" className="size-6 text-slate-400" />
            <p className="text-sm font-medium text-slate-700">No upcoming events</p>
            <p className="max-w-sm text-sm text-slate-500">
              {canHost
                ? "Schedule a meetup or an online session for this community."
                : "The community's moderators have not scheduled anything yet."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {events.items.map((event) => (
            <li key={event.id}>
              <SessionCard session={event} />
            </li>
          ))}
        </ul>
      )}

      <p className="text-sm text-slate-600">
        Looking for what already happened?{" "}
        <Link
          href={`/tribes/${tribe.slug}/experiences`}
          className="font-medium text-brand-700 hover:text-brand-800"
        >
          See the community&apos;s experiences
        </Link>
        .
      </p>
    </div>
  );
}

function TribeEventsFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}
