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
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * The card footer's controls, sized like the product reference.
 *
 * The reference draws a 28px pill, which is a comfortable mouse target and a
 * poor thumb one. These follow the shared size scale instead: 36px on a phone
 * (the same `h-9` as a `sm` button) and 32px once there is a pointer, with
 * 12px labels rather than 11px. The shape stays a pill, which is what makes the
 * footer read as one row rather than a form.
 */
const PILL =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:h-8";
const GHOST = "size-9 shrink-0 rounded-full p-0 sm:size-8";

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
    if (!compact) {
      return (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <CalendarClock aria-hidden="true" className="size-4" />
          {state === "cancelled"
            ? "This meetup was cancelled by the host."
            : "This meetup has already finished."}
        </p>
      );
    }

    return (
      <span className={cn(PILL, "bg-slate-100 text-slate-600")}>
        {state === "cancelled" ? "Cancelled" : "Ended"}
      </span>
    );
  }

  if (state === "hosting") {
    if (!compact) {
      return (
        <p className="flex items-center gap-1.5 text-xs font-medium text-brand-800">
          <Users aria-hidden="true" className="size-3.5" />
          You are hosting this meetup — your place is already reserved.
        </p>
      );
    }

    return (
      <span className={cn(PILL, "bg-brand-50 text-brand-800")}>
        <Users aria-hidden="true" className="size-3.5" />
        Hosting
      </span>
    );
  }

  const messages = (
    <CompactMessages
      compact={compact}
      interestState={interestState}
      joinState={joinState}
      leaveState={leaveState}
    />
  );

  if (state === "joined") {
    if (!compact) {
      return (
        <div className="flex flex-col gap-1">
          <LeaveForm
            sessionId={sessionId}
            leaveAction={leaveAction}
            className={cn("w-full", TOUCH_HEIGHT, FOCUS_RING)}
          >
            <Check aria-hidden="true" className="size-4 text-brand-700" />
            Going
            <span className="sr-only"> — leave this meetup</span>
          </LeaveForm>
          {messages}
          <p className="text-xs text-slate-500">
            You have a seat. Choosing “Going” again frees it for someone else.
          </p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-end gap-1">
        <LeaveForm
          sessionId={sessionId}
          leaveAction={leaveAction}
          className={cn(
            PILL,
            "border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100",
            FOCUS_RING,
          )}
        >
          <Check aria-hidden="true" className="size-3.5 text-brand-700" />
          Going
          <span className="sr-only"> — leave this meetup</span>
        </LeaveForm>
        {messages}
      </div>
    );
  }

  if (state === "pending") {
    if (!compact) {
      return (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <CalendarClock aria-hidden="true" className="size-4" />
          This meetup is waiting for review before it goes live.
        </p>
      );
    }

    return (
      <span className={cn(PILL, "bg-amber-50 text-amber-800")}>
        Pending review
      </span>
    );
  }

  // Open or full.
  return (
    <div className={cn("flex flex-col", compact ? "items-end gap-1" : "gap-2")}>
      <div className={cn("flex items-center", compact ? "gap-1" : "flex-wrap gap-2")}>
        {showInterest ? (
          <form
            action={interestAction}
            className={cn(compact ? "shrink-0" : "min-w-0 flex-1")}
          >
            <input type="hidden" name="sessionId" value={sessionId} />
            <input type="hidden" name="interested" value={isInterested ? "0" : "1"} />
            <SubmitButton
              size="sm"
              variant="ghost"
              pendingLabel=""
              ariaPressed={isInterested}
              ariaLabel={isInterested ? "Interested" : "Mark interested"}
              className={cn(
                compact ? GHOST : cn("w-full", TOUCH_HEIGHT),
                isInterested
                  ? "bg-brand-50 text-brand-800 hover:bg-brand-100"
                  : "text-slate-400 hover:bg-slate-100 hover:text-slate-700",
                FOCUS_RING,
              )}
            >
              <Heart
                aria-hidden="true"
                className={cn("size-3.5", isInterested ? "fill-current" : null)}
              />
              {compact ? <span className="sr-only">Interested</span> : "Interested"}
              {!compact && isInterested ? (
                <span className="sr-only"> — remove interest</span>
              ) : null}
            </SubmitButton>
          </form>
        ) : null}

        {state === "full" ? (
          compact ? (
            <span className={cn(PILL, "border border-amber-200 bg-amber-50 text-amber-800")}>
              Full
            </span>
          ) : (
            <span className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Full
            </span>
          )
        ) : (
          <form action={joinAction} className={cn(compact ? "shrink-0" : "min-w-0 flex-1")}>
            <input type="hidden" name="sessionId" value={sessionId} />
            <SubmitButton
              size="sm"
              pendingLabel="Joining"
              className={cn(
                compact
                  ? cn(PILL, "bg-brand-500 text-brand-950 shadow-sm hover:bg-brand-600", FOCUS_RING)
                  : cn("w-full", TOUCH_HEIGHT, FOCUS_RING),
              )}
            >
              {compact ? null : <LogIn aria-hidden="true" className="size-4" />}
              {label}
            </SubmitButton>
          </form>
        )}
      </div>

      {messages}
    </div>
  );
}

function LeaveForm({
  sessionId,
  leaveAction,
  className,
  children,
}: {
  sessionId: string;
  leaveAction: (payload: FormData) => void;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <form action={leaveAction}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <SubmitButton
        size="sm"
        variant="outline"
        pendingLabel="Leaving"
        className={className}
      >
        {children}
      </SubmitButton>
    </form>
  );
}

function CompactMessages({
  compact,
  interestState,
  joinState,
  leaveState,
}: {
  compact: boolean;
  interestState: ActionState;
  joinState: ActionState;
  leaveState: ActionState;
}) {
  const errors = [interestState, joinState, leaveState].filter(
    (state) => state.status === "error" && state.message,
  );
  const successes = [interestState, joinState, leaveState].filter(
    (state) => state.status === "success" && state.message,
  );

  return (
    <>
      {errors.map((state, index) => (
        <p
          key={`error-${index}`}
          role="alert"
          className={cn(
            "font-medium text-red-600",
            compact ? "max-w-[12rem] text-right text-[10px] leading-tight" : "text-xs",
          )}
        >
          {state.message}
        </p>
      ))}
      {successes.map((state, index) => (
        <p key={`success-${index}`} role="status" className="sr-only">
          {state.message}
        </p>
      ))}
    </>
  );
}
