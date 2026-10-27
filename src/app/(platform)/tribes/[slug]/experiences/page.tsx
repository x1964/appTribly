import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { History } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionCard } from "@/features/sessions/components/session-card";
import { getCommunitySessions } from "@/features/sessions/queries";
import { TribeAccessNotice } from "@/features/tribes/components/tribe-access-notice";
import { CommunitySectionHeading } from "@/features/tribes/components/community-section-heading";
import { getTribeBySlug } from "@/features/tribes/queries";
import { isActiveMember } from "@/features/tribes/rules";
import { Alert } from "@/components/ui/alert";
import { EmptyState, Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * The community's experiences: events that have already happened.
 *
 * This is not a second event table and not a highlight reel invented for the
 * page. It is the same `cowork_sessions` rows pinned to this community, read by
 * `starts_at < now`, and the counts on each card are the stored ones.
 */

type Params = Promise<{ slug: string }>;

export default function TribeExperiencesPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<TribeExperiencesFallback />}>
      <TribeExperiencesScreen params={params} />
    </Suspense>
  );
}

async function TribeExperiencesScreen({ params }: { params: Params }) {
  const { slug } = await params;

  const viewer = await requireViewer(`/tribes/${slug}/experiences`);
  if (viewer.status === "setup-required") return <SetupNotice area="Community experiences" />;

  const tribe = await getTribeBySlug(slug);
  if (!tribe) notFound();

  if (!isActiveMember(tribe.viewerRole, tribe.viewerStatus)) {
    return (
      <TribeAccessNotice
        tribeId={tribe.id}
        visibility={tribe.visibility}
        viewerRole={tribe.viewerRole}
        viewerStatus={tribe.viewerStatus}
        area="The community's experiences"
      />
    );
  }

  const past = await getCommunitySessions(tribe.id, "past");

  return (
    <div className="flex flex-col gap-4">
      <CommunitySectionHeading
        icon={History}
        title="Experiences"
        description="What this community has already done together, newest first."
      />

      {past.failed ? (
        <Alert tone="error">
          We could not load these experiences. Refresh the page to try again.
        </Alert>
      ) : past.items.length === 0 ? (
        <EmptyState
          icon={<History aria-hidden="true" className="size-6" />}
          title="No experiences yet"
          description={
            <>
              Experiences appear here once a scheduled event has taken place.{" "}
              <Link
                href={`/tribes/${tribe.slug}/events`}
                className="font-medium text-brand-700 hover:text-brand-800"
              >
                See upcoming events
              </Link>
              .
            </>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {past.items.map((event) => (
            <li key={event.id}>
              <SessionCard session={event} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TribeExperiencesFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
    </div>
  );
}
