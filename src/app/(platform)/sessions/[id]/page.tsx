import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, Globe, MapPin, Settings2, Timer, UserX, Video } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { SessionForm } from "@/features/sessions/components/session-form";
import { SessionJoinButton } from "@/features/sessions/components/session-join-button";
import { SessionMeetingLinkForm } from "@/features/sessions/components/session-meeting-link-form";
import { SessionParticipantsPanel } from "@/features/sessions/components/session-participants-panel";
import { ReportDialog } from "@/features/safety/components/report-dialog";
import { cancelSessionAction } from "@/features/sessions/actions";
import {
  getSessionById,
  getSessionMeetingUrl,
  getSessionParticipants,
} from "@/features/sessions/queries";
import { canSeeMeetingLink, sessionState, sessionStateLabel, seatsLabel } from "@/features/sessions/rules";
import { groupSkillsByCategory } from "@/features/skills/catalogue";
import { getSkillCatalogue } from "@/features/skills/queries";
import { sessionFormatLabel } from "@/lib/labels";
import { productFeedbackFromSearchParams } from "@/lib/notices";
import { formatDuration, pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/feedback";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<RawSearchParams & { notice?: string; error?: string }>;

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

  const viewer = await requireViewer(`/sessions/${id}`);
  if (viewer.status === "setup-required") return <SetupNotice area="Session pages" />;

  const session = await getSessionById(id);
  if (!session) notFound();

  const [participants, meetingUrl, catalogue] = await Promise.all([
    getSessionParticipants(session.id),
    getSessionMeetingUrl(session.id),
    getSkillCatalogue(),
  ]);

  const feedback = productFeedbackFromSearchParams(query);
  const state = sessionState({
    status: session.status,
    startsAt: session.startsAt,
    isHost: session.isHost,
    isJoined: session.isJoined,
    availablePlaces: session.availablePlaces,
  });

  const isOnline = session.format === "online";
  const canEdit = session.isHost && session.status === "scheduled";

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <Link
        href="/sessions"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Back to sessions
      </Link>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      <header className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                {session.title}
              </h1>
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
              {state === "cancelled" ? <Badge tone="danger">Cancelled</Badge> : null}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
              <span className="flex items-center gap-1.5">
                <CalendarClock aria-hidden="true" className="size-4 text-slate-400" />
                <LocalDateTime value={session.startsAt} />
              </span>
              <span className="flex items-center gap-1.5">
                <Timer aria-hidden="true" className="size-4 text-slate-400" />
                {formatDuration(session.durationMinutes)}
              </span>
              <span className="flex items-center gap-1.5">
                {isOnline ? (
                  <Globe aria-hidden="true" className="size-4 text-slate-400" />
                ) : (
                  <MapPin aria-hidden="true" className="size-4 text-slate-400" />
                )}
                {isOnline ? "Online" : session.locationText}
              </span>
            </div>

            {session.hostUsername ? (
              <p className="mt-2 text-sm text-slate-500">
                Hosted by{" "}
                <Link
                  href={`/members/${session.hostUsername}`}
                  className="font-medium text-brand-800 underline"
                >
                  {session.hostDisplayName ?? session.hostUsername}
                </Link>
              </p>
            ) : null}
          </div>

          <div className="flex flex-col items-start gap-1 text-sm text-slate-600 sm:items-end">
            <p className="font-medium text-slate-800">{sessionStateLabel(state)}</p>
            <p className="text-xs text-slate-500">
              {seatsLabel(session.availablePlaces, session.capacity)}
            </p>
          </div>
        </div>

        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {session.description}
        </p>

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
          <SessionJoinButton sessionId={session.id} state={state} />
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
              Join this session to see who else is coming.
              {session.joinedCount > 0
                ? ` ${session.joinedCount} ${pluralize(session.joinedCount, "member has", "members have")} already joined.`
                : ""}
            </p>
          </CardContent>
        </Card>
      )}

      {canEdit ? (
        <details className="rounded-xl border border-slate-200 bg-white p-5">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
            <Settings2 aria-hidden="true" className="size-4" />
            Edit session details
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
                locationText: session.locationText ?? "",
                capacity: session.capacity,
                topicTags: session.topicTags,
                meetingUrl: "",
              }}
            />

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
              <ConfirmDialog
                trigger="Cancel session"
                icon={<UserX aria-hidden="true" className="size-4" />}
                title="Cancel this session?"
                description="The session stays visible so everyone who joined can see it was cancelled. This cannot be undone."
                confirmLabel="Cancel session"
                pendingLabel="Cancelling…"
                action={cancelSessionAction}
                hiddenFields={{ sessionId: session.id }}
              />
              <span className="text-xs text-slate-500">
                Cancelling keeps the session in the list marked as cancelled.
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
