"use client";

import { useActionState } from "react";
import { CalendarClock, Check, Heart, LogIn, Users } from "lucide-react";
import {
  joinSessionAction,
  leaveSessionAction,
  setMeetupInterestAction,
} from "@/features/sessions/actions";
import type { SessionState } from "@/features/sessions/rules";
import { TOUCH_HEIGHT } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * The two real Meetups actions: Interested and Going.
 *
 * Going is the existing `join_cowork_session()` seat: capacity, duplicates and
 * blocks are enforced inside that function, so this component never writes a
 * participant row itself. Interested is `set_session_interest()`: one personal
 * row, no seat, and joining deletes it in the same transaction.
 *
 * The controls are deliberately not optimistic. Both actions return their real
 * counts, the Server Actions revalidate the section, and the server components
 * re-render with the database's answer. A failed write therefore cannot leave a
 * counter or a selected state claiming something that is not true.
 *
 * `showInterest` is false when the deployment has not applied 0029
 * (`interestedCount === null`), so an unavailable feature is omitted rather than
 * offered as a button that would fail.
 */
export function MeetupParticipation({
  sessionId,
  state,
  isInterested,
  showInterest,
  compact = false,
  label = "Going",
}: {
  sessionId: string;
  state: SessionState;
  isInterested: boolean;
  /** True only when the interest migration is present and the viewer may act. */
  showInterest: boolean;
  /** Tighter spacing for the feed cards. */
  compact?: boolean;
  /** Compact surfaces may use the product wording from their design reference. */
  label?: "Going" | "RSVP";
}) {
  const [interestState, interestAction] = useActionState(
    setMeetupInterestAction,
    IDLE_ACTION_STATE,
  );
  const [joinState, joinAction] = useActionState(joinSessionAction, IDLE_ACTION_STATE);
  const [leaveState, leaveAction] = useActionState(leaveSessionAction, IDLE_ACTION_STATE);

  if (state === "cancelled" || state === "past") {
    if (compact) return null;
    return (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <CalendarClock aria-hidden="true" className="size-4" />
        {state === "cancelled"
          ? "This meetup was cancelled by the host."
          : "This meetup has already finished."}
      </p>
    );
  }

  if (state === "hosting") {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-brand-800">
        <Users aria-hidden="true" className="size-3.5" />
        {compact
          ? "You are hosting"
          : "You are hosting this meetup — your place is already reserved."}
      </p>
    );
  }

  if (state === "joined") {
    return (
      <div className="flex flex-col gap-1">
        <form action={leaveAction}>
          <input type="hidden" name="sessionId" value={sessionId} />
          <SubmitButton
            size="sm"
            variant="outline"
            pendingLabel="Leaving…"
            className={cn("w-full", TOUCH_HEIGHT, FOCUS_RING)}
          >
            <Check aria-hidden="true" className="size-4 text-brand-700" />
            {label}
            <span className="sr-only"> — leave this meetup</span>
          </SubmitButton>
        </form>
        {leaveState.status === "error" && leaveState.message ? (
          <p role="alert" className="text-xs font-medium text-red-600">
            {leaveState.message}
          </p>
        ) : null}
        {leaveState.status === "success" && leaveState.message ? (
          <p role="status" className="sr-only">
            {leaveState.message}
          </p>
        ) : null}
        {!compact ? (
          <p className="text-xs text-slate-500">
            You have a seat. Choosing “Going” again frees it for someone else.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", compact ? "gap-1.5" : "gap-2")}>
      <div className="flex flex-wrap items-center gap-2">
        {showInterest ? (
          <form action={interestAction} className="min-w-0 flex-1">
            <input type="hidden" name="sessionId" value={sessionId} />
            <input type="hidden" name="interested" value={isInterested ? "0" : "1"} />
            <SubmitButton
              size="sm"
              variant={isInterested ? "secondary" : "outline"}
              pendingLabel="Saving…"
              ariaPressed={isInterested}
              className={cn("w-full", TOUCH_HEIGHT, FOCUS_RING)}
            >
              <Heart
                aria-hidden="true"
                className={cn("size-4", isInterested ? "fill-current" : null)}
              />
              Interested
              {isInterested ? <span className="sr-only"> — remove interest</span> : null}
            </SubmitButton>
          </form>
        ) : null}

        {state === "full" ? (
          <span className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            Full
          </span>
        ) : (
          <form action={joinAction} className="min-w-0 flex-1">
            <input type="hidden" name="sessionId" value={sessionId} />
            <SubmitButton
              size="sm"
              pendingLabel="Joining…"
              className={cn("w-full", TOUCH_HEIGHT, FOCUS_RING)}
            >
              <LogIn aria-hidden="true" className="size-4" />
              {label}
            </SubmitButton>
          </form>
        )}
      </div>

      {interestState.status === "error" && interestState.message ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {interestState.message}
        </p>
      ) : null}
      {joinState.status === "error" && joinState.message ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {joinState.message}
        </p>
      ) : null}

      {interestState.status === "success" && interestState.message ? (
        <p role="status" className="sr-only">
          {interestState.message}
        </p>
      ) : null}
      {joinState.status === "success" && joinState.message ? (
        <p role="status" className="sr-only">
          {joinState.message}
        </p>
      ) : null}
    </div>
  );
}
