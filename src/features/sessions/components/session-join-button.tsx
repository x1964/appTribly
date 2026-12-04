"use client";

import { useActionState } from "react";
import { CalendarClock, LogIn, LogOut, Users } from "lucide-react";
import { joinSessionAction, leaveSessionAction } from "@/features/sessions/actions";
import {
  canJoinSession,
  canLeaveSession,
  SESSION_STATE_LABELS,
  type SessionState,
} from "@/features/sessions/rules";
import { Alert } from "@/components/ui/alert";
import { TOUCH_HEIGHT } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { cn } from "@/lib/utils";

/**
 * Join / leave control for one session.
 *
 * Which button appears comes from the pure `sessionState()` rule; what is
 * *allowed* is enforced again inside `join_cowork_session()`, which locks the
 * session row so a seat is never oversold by two people joining at once.
 */
export function SessionJoinButton({
  sessionId,
  state,
  compact = false,
  noun = "session",
}: {
  sessionId: string;
  state: SessionState;
  /** Tighter layout for a card in a horizontal strip. */
  compact?: boolean;
  /** "meetup" on an in-person page, "session" for an online one. */
  noun?: "session" | "meetup";
}) {
  const [joinState, joinAction] = useActionState(joinSessionAction, IDLE_ACTION_STATE);
  const [leaveState, leaveAction] = useActionState(leaveSessionAction, IDLE_ACTION_STATE);

  const showLeave = canLeaveSession(state);
  const showJoin = canJoinSession(state);

  if (!showJoin && !showLeave) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        {state === "hosting" ? (
          <Users aria-hidden="true" className="size-4" />
        ) : (
          <CalendarClock aria-hidden="true" className="size-4" />
        )}
        {state === "hosting"
          ? `You are hosting this ${noun} — your place is already reserved.`
          : state === "pending"
            ? `This ${noun} is waiting for review before it goes live.`
            : state === "cancelled"
            ? `This ${noun} was cancelled by the host.`
            : state === "past"
              ? `This ${noun} has already finished.`
              : `${SESSION_STATE_LABELS[state]} — no seats left, but you can host your own.`}
      </p>
    );
  }

  const action = showLeave ? leaveAction : joinAction;
  const actionState = showLeave ? leaveState : joinState;

  if (compact) {
    return (
      <>
        <form action={action}>
          <input type="hidden" name="sessionId" value={sessionId} />
          <SubmitButton
            size="sm"
            variant={showLeave ? "outline" : "primary"}
            pendingLabel={showLeave ? "Leaving…" : "Joining…"}
            className={cn("w-full", TOUCH_HEIGHT)}
          >
            {showLeave ? (
              <LogOut aria-hidden="true" className="size-4" />
            ) : (
              <LogIn aria-hidden="true" className="size-4" />
            )}
            {showLeave ? "Leave" : "Join"}
          </SubmitButton>
        </form>
        {actionState.status === "error" && actionState.message ? (
          <p role="alert" className="mt-1 text-xs font-medium text-red-600">
            {actionState.message}
          </p>
        ) : null}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {actionState.status === "error" && actionState.message ? (
        <Alert tone="error">{actionState.message}</Alert>
      ) : null}
      {actionState.status === "success" && actionState.message ? (
        <Alert tone="success">{actionState.message}</Alert>
      ) : null}

      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="sessionId" value={sessionId} />
        {showLeave ? (
          <>
            <SubmitButton variant="outline" pendingLabel="Leaving…">
              <LogOut aria-hidden="true" className="size-4" />
              Leave {noun}
            </SubmitButton>
            <span className="text-xs text-slate-500">You free your seat for someone else.</span>
          </>
        ) : (
          <>
            <SubmitButton pendingLabel="Joining…">
              <LogIn aria-hidden="true" className="size-4" />
              Join {noun}
            </SubmitButton>
            <span className="text-xs text-slate-500">Seats are first come, first served.</span>
          </>
        )}
      </form>
    </div>
  );
}
