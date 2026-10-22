import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  Globe,
  Heart,
  MapPin,
  Settings2,
  Timer,
  UserX,
  Video,
} from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { MeetupCover } from "@/features/sessions/components/meetup-cover";
import { MeetupParticipation } from "@/features/sessions/components/meetup-participation";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import { SessionForm } from "@/features/sessions/components/session-form";
import { SessionJoinButton } from "@/features/sessions/components/session-join-button";
import { SessionMeetingLinkForm } from "@/features/sessions/components/session-meeting-link-form";
import { SessionParticipantsPanel } from "@/features/sessions/components/session-participants-panel";
import { SessionSafetyCard } from "@/features/sessions/components/session-safety-card";
import { SessionSeats } from "@/features/sessions/components/session-seats";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { cancelSessionAction } from "@/features/sessions/actions";
import {
  getSessionById,
  getSessionMeetingUrl,
  getSessionParticipants,
} from "@/features/sessions/queries";
import {
  canExpressInterest,
  canSeeMeetingLink,
  sessionEndsAt,
  sessionState,
  sessionStateLabel,
  type SessionState,
} from "@/features/sessions/rules";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { requestTime } from "@/lib/request-time";
import { sessionCategoryLabel, sessionFormatLabel } from "@/lib/labels";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { formatDuration, pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

const STATE_TONES: Record<SessionState, BadgeTone> = {
  cancelled: "danger",
  past: "neutral",
  hosting: "brand",
  joined: "info",
  full: "warning",
  open: "outline",
};

export default function SessionPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<SessionFallback />}>
      <SessionScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SessionScreen({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const query = await searchParams;

  const viewer = await requireViewer(`/events/${id}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Meetup pages" />;

  const session = await getSessionById(id);
  if (!session) notFound();

  const [participants, meetingUrl, catalogue] = await Promise.all([
    getSessionParticipants(session.id),
    getSessionMeetingUrl(session.id),
    getSkillCatalogue(),
  ]);

  const feedback = productFeedbackFromSearchParams(query);
  const rawEdit = Array.isArray(query.edit) ? query.edit[0] : query.edit;
  const openEdit = rawEdit === "1";
  const state = sessionState({
    status: session.status,
    startsAt: session.startsAt,
    isHost: session.isHost,
    isJoined: session.isJoined,
    availablePlaces: session.availablePlaces,
  });

  const isOnline = session.format === "online";
  const now = new Date(requestTime());
  // A host keeps the hosting identity, but a meetup that has already started is
  // finished for every visible control, and its details are no longer editable.
  const hasStarted = new Date(session.startsAt).getTime() <= now.getTime();
  const displayState = hasStarted && state === "hosting" ? "past" : state;
  const canEdit = session.isHost && session.status === "scheduled" && !hasStarted;
  const interestAllowed =
    !isOnline &&
    session.interestedCount !== null &&
    canExpressInterest({
      status: session.status,
      startsAt: session.startsAt,
      isHost: session.isHost,
      isJoined: session.isJoined,
      now,
    });
  const endsAt = sessionEndsAt(session.startsAt, session.durationMinutes);
  const hostName = session.hostDisplayName ?? session.hostUsername;
  const noun = isOnline ? "session" : "meetup";
  const backHref = isOnline ? "/events" : "/events?format=in_person";
  const cityHref = session.city
    ? `/events?format=in_person&city=${encodeURIComponent(session.city)}`
    : null;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Link
        href={backHref}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {isOnline ? "Back to events" : "Back to meetups"}
      </Link>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {!isOnline ? (
        <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-slate-200 bg-slate-50 sm:aspect-[16/6]">
          <MeetupCover
            coverKey={session.coverKey}
            category={session.activityCategory}
            sizes="(max-width: 896px) 100vw, 56rem"
          />
        </div>
      ) : null}

      <header className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-medium text-brand-800">
              <SessionCategoryIcon category={session.activityCategory} className="size-3.5" />
              {sessionCategoryLabel(session.activityCategory)}
            </p>
            <h1
              className="mt-1 break-words text-2xl font-semibold tracking-tight text-slate-900"
              dir="auto"
            >
              {session.title}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone="outline">
                {isOnline ? (
                  <Video aria-hidden="true" className="size-3" />
                ) : (
                  <MapPin aria-hidden="true" className="size-3" />
                )}
                {sessionFormatLabel(session.format)}
              </Badge>
              {session.isHost ? <Badge tone="brand">You are hosting</Badge> : null}
              {state === "joined" ? <Badge tone="info">You joined</Badge> : null}
            </div>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-56 sm:items-end">
            <Badge tone={STATE_TONES[displayState]}>{sessionStateLabel(displayState)}</Badge>
            <SessionSeats
              joinedCount={session.joinedCount}
              capacity={session.capacity}
              availablePlaces={session.availablePlaces}
              state={displayState}
              className="w-full"
            />
            {!isOnline && session.interestedCount !== null ? (
              <p className="flex items-center gap-1.5 text-xs text-slate-600 sm:justify-end">
                <Heart aria-hidden="true" className="size-3.5 text-slate-400" />
                {session.interestedCount} interested
              </p>
            ) : null}
          </div>
        </div>

        {session.hostUsername && hostName ? (
          <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
            <Avatar name={hostName} src={session.hostAvatarUrl} size="md" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Hosted by</p>
              <Link
                href={`/members/${session.hostUsername}`}
                className="font-medium text-brand-800 underline-offset-2 hover:underline"
                dir="auto"
              >
                {hostName}
              </Link>
            </div>
          </div>
        ) : (
          <p className="border-t border-slate-100 pt-4 text-sm text-slate-500">
            The host&apos;s profile is not available.
          </p>
        )}

        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700" dir="auto">
          {session.description}
        </p>

        <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">When</p>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-700">
              <CalendarClock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />
              <span>
                <LocalDateTime value={session.startsAt} />
                {endsAt ? (
                  <>
                    {" – "}
                    <LocalDateTime value={endsAt} mode="time" />
                  </>
                ) : null}
              </span>
            </p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
              <Timer aria-hidden="true" className="size-3.5 text-slate-400" />
              {formatDuration(session.durationMinutes)}
            </p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Where</p>
            {isOnline ? (
              <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-700">
                <Globe aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-400" />
                <span>Online. The meeting link is below.</span>
              </p>
            ) : (
              <>
                {session.city ? (
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-800">
                    <MapPin aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    {cityHref ? (
                      <Link
                        href={cityHref}
                        className="text-brand-800 underline-offset-2 hover:underline"
                        dir="auto"
                      >
                        {session.city}
                      </Link>
                    ) : (
                      session.city
                    )}
                  </p>
                ) : null}
                <p className="mt-1 text-sm leading-relaxed text-slate-700" dir="auto">
                  {session.locationText ?? "The host has not named a public place yet."}
                </p>
              </>
            )}
          </div>
        </div>

        {session.topicTags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
            {session.topicTags.map((tag) => (
              <Badge key={tag} tone="brand">
                {tag}
              </Badge>
            ))}
          </div>
        ) : null}

        <div className="border-t border-slate-100 pt-4">
          {isOnline ? (
            <SessionJoinButton sessionId={session.id} state={displayState} noun={noun} />
          ) : (
            <MeetupParticipation
              sessionId={session.id}
              state={displayState}
              isInterested={session.isInterested}
              showInterest={interestAllowed}
            />
          )}
        </div>

        {!session.isHost ? (
          <div className="flex justify-end">
            <ReportDialog
              subjectType="session"
              subjectId={session.id}
              subjectLabel={session.title}
            />
          </div>
        ) : null}
      </header>

      {!isOnline ? <SessionSafetyCard /> : null}

      {isOnline ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Video aria-hidden="true" className="size-4 text-slate-500" />
              Meeting link
            </CardTitle>
          </CardHeader>
          <CardContent>
            {canSeeMeetingLink(session.isHost, session.isJoined) ? (
              session.isHost ? (
                <SessionMeetingLinkForm sessionId={session.id} currentUrl={meetingUrl} />
              ) : meetingUrl ? (
                <p className="text-sm text-slate-600">
                  The host shared the call here:{" "}
                  <a
                    href={meetingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-brand-800 underline"
                  >
                    Join the meeting
                  </a>
                </p>
              ) : (
                <p className="text-sm text-slate-600">
                  The host has not added the meeting link yet. Check back before the session starts.
                </p>
              )
            ) : (
              <p className="text-sm text-slate-600">
                Only the host and the members who joined can see the meeting link. Join the session
                to get it.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {session.isHost || session.isJoined ? (
        <SessionParticipantsPanel participants={participants} viewerId={viewer.userId} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Who is coming</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-slate-600">
              Join this {noun} to see who else is coming.
              {session.joinedCount > 0
                ? ` ${session.joinedCount} ${pluralize(session.joinedCount, "member has", "members have")} already joined.`
                : ""}
            </p>
          </CardContent>
        </Card>
      )}

      {canEdit ? (
        <details
          id="edit"
          open={openEdit}
          className="rounded-xl border border-slate-200 bg-white p-5"
        >
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
            <Settings2 aria-hidden="true" className="size-4" />
            Edit {noun} details
          </summary>
          <div className="mt-4 flex flex-col gap-4">
            <SessionForm
              mode="edit"
              sessionId={session.id}
              topicGroups={groupSkillsByCategory(catalogue)}
              submitLabel="Save changes"
              defaults={{
                title: session.title,
                description: session.description,
                startsAt: session.startsAt,
                durationMinutes: session.durationMinutes,
                format: session.format,
                category: session.activityCategory,
                city: session.city ?? "",
                locationText: session.locationText ?? "",
                capacity: session.capacity,
                topicTags: session.topicTags,
                coverKey: session.coverKey ?? "",
                meetingUrl: "",
              }}
            />

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
              <ConfirmDialog
                trigger={`Cancel ${noun}`}
                icon={<UserX aria-hidden="true" className="size-4" />}
                title={`Cancel this ${noun}?`}
                description={`The ${noun} stays visible so everyone who joined can see it was cancelled. This cannot be undone.`}
                confirmLabel={`Cancel ${noun}`}
                pendingLabel="Cancelling…"
                action={cancelSessionAction}
                hiddenFields={{ sessionId: session.id }}
              />
              <span className="text-xs text-slate-500">
                Cancelling keeps the {noun} in the list marked as cancelled.
              </span>
            </div>
          </div>
        </details>
      ) : null}
    </div>
  );
}

function SessionFallback() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Skeleton className="h-64 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </div>
  );
}
