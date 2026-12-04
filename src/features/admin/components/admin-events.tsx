"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CalendarClock, Check, MapPin, Video, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { adminReviewSessionAction } from "@/features/admin/actions";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { sessionCategoryLabel, sessionFormatLabel } from "@/lib/labels";
import { profileHref } from "@/lib/username";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function ReviewButtons({ sessionId, title }: { sessionId: string; title: string }) {
  const [approveState, approveAction] = useActionState(adminReviewSessionAction, INITIAL_STATE);
  const [rejectState, rejectAction] = useActionState(adminReviewSessionAction, INITIAL_STATE);
  const error = approveState.status === "error" ? approveState.message : null;
  const rejectError = rejectState.status === "error" ? rejectState.message : null;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <form action={approveAction}>
          <input type="hidden" name="sessionId" value={sessionId} />
          <input type="hidden" name="decision" value="approve" />
          <SubmitButton size="sm" pendingLabel="Approving…">
            <Check aria-hidden="true" className="size-3.5" />
            Approve
          </SubmitButton>
          <span className="sr-only">Approve event: {title}</span>
        </form>
        <form action={rejectAction}>
          <input type="hidden" name="sessionId" value={sessionId} />
          <input type="hidden" name="decision" value="reject" />
          <SubmitButton
            size="sm"
            variant="outline"
            pendingLabel="Rejecting…"
            className="text-red-700 hover:border-red-300 hover:bg-red-50"
          >
            <X aria-hidden="true" className="size-3.5" />
            Reject
          </SubmitButton>
          <span className="sr-only">Reject event: {title}</span>
        </form>
      </div>
      {error ? (
        <span role="alert" className="text-xs text-red-700">{error}</span>
      ) : null}
      {rejectError ? (
        <span role="alert" className="text-xs text-red-700">{rejectError}</span>
      ) : null}
    </div>
  );
}

/**
 * The event review tab (0072): every member-submitted event still in
 * `pending`, oldest first. Approving publishes it and notifies every reachable
 * member; rejecting removes the submission and tells the host. Both go through
 * `admin_review_session`, which re-checks the admin in the database.
 */
export function AdminEvents({ pendingEvents }: AdminData) {
  if (!pendingEvents) {
    return (
      <Alert tone="info" title="Event review needs the latest migration">
        <p>
          Apply{" "}
          <code className="break-all font-mono text-xs">
            supabase/migrations/0072_event_approval.sql
          </code>{" "}
          to unlock the approval queue. Every other section keeps working.
        </p>
      </Alert>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock aria-hidden="true" className="size-4 text-slate-400" />
          Pending events
        </CardTitle>
        <p className="text-sm text-slate-600">
          Member-submitted events waiting for review, oldest first. Approving
          publishes the event and notifies every member; rejecting removes the
          submission and tells the host.
        </p>
      </CardHeader>
      <CardContent>
        {pendingEvents.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
            No events are waiting for review.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pendingEvents.map((event) => {
              const hostName = event.hostDisplayName ?? event.hostUsername;
              return (
                <li
                  key={event.id}
                  className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/events/${event.id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-brand-800"
                      >
                        {event.title}
                      </Link>
                      <Badge tone="outline">
                        {event.format === "online" ? (
                          <Video aria-hidden="true" className="size-3" />
                        ) : (
                          <MapPin aria-hidden="true" className="size-3" />
                        )}
                        {sessionFormatLabel(event.format)}
                      </Badge>
                      <Badge tone="neutral">{sessionCategoryLabel(event.activityCategory)}</Badge>
                      {event.communityName ? (
                        <Badge tone="neutral">{event.communityName}</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600">
                      {formatLocalDateTime(event.startsAt, "en-US")} ·{" "}
                      {event.capacity} seats
                      {event.city ? ` · ${event.city}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {hostName && event.hostUsername ? (
                        <>
                          By{" "}
                          <Link
                            href={profileHref(event.hostUsername)}
                            className="font-medium text-slate-700 hover:text-brand-800"
                          >
                            {hostName}
                          </Link>{" "}
                          · submitted {formatLocalDateTime(event.createdAt, "en-US")}
                        </>
                      ) : (
                        `Submitted ${formatLocalDateTime(event.createdAt, "en-US")}`
                      )}
                    </p>
                  </div>
                  <ReviewButtons sessionId={event.id} title={event.title} />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
