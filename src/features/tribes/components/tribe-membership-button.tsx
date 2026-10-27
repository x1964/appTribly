"use client";

import { useActionState } from "react";
import { Clock, Lock, LogIn, LogOut, UserPlus, X } from "lucide-react";
import {
  joinTribeAction,
  leaveTribeAction,
  respondTribeInvitationAction,
} from "@/features/tribes/actions";
import { canLeaveTribe, joinOutcome } from "@/features/tribes/rules";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * The one place a member's relationship with a tribe is decided: join it, ask to
 * join it, withdraw the ask, accept or decline an invitation, or leave.
 *
 * Which control is shown comes from the pure `joinOutcome()` rule; what is
 * *allowed* is decided again by the insert/delete policies and by the
 * `security definer` invitation functions, so a tampered form cannot make
 * somebody a member of a private tribe, cannot accept an invitation addressed to
 * another member, and cannot turn a membership row into a moderator's.
 */
export function TribeMembershipButton({
  tribeId,
  visibility,
  viewerRole,
  viewerStatus,
}: {
  tribeId: string;
  visibility: string;
  viewerRole: string | null;
  viewerStatus: string | null;
}) {
  const outcome = joinOutcome(visibility, viewerRole, viewerStatus);
  const [joinState, join, joining] = useActionState(joinTribeAction, IDLE_ACTION_STATE);
  const [leaveState, leave, leaving] = useActionState(leaveTribeAction, IDLE_ACTION_STATE);
  const [inviteState, respond, responding] = useActionState(
    respondTribeInvitationAction,
    IDLE_ACTION_STATE,
  );

  if (outcome === "invitation_required") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Lock aria-hidden="true" className="size-4 text-slate-500" />
        <p className="text-sm text-slate-600">
          This tribe is invite only. A moderator has to invite you before you can read it.
        </p>
      </div>
    );
  }

  if (outcome === "invited") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-700">
          You have an invitation to join this tribe. Accepting adds you to the members and opens the
          chat.
        </p>
        {inviteState.status === "error" ? (
          <Alert tone="error">{inviteState.message}</Alert>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <form action={respond}>
            <input type="hidden" name="tribeId" value={tribeId} />
            <input type="hidden" name="accept" value="true" />
            <SubmitButton pendingLabel="Joining…" disabled={responding}>
              Accept invitation
            </SubmitButton>
          </form>
          <form action={respond}>
            <input type="hidden" name="tribeId" value={tribeId} />
            <input type="hidden" name="accept" value="false" />
            <SubmitButton variant="outline" pendingLabel="Declining…" disabled={responding}>
              <X aria-hidden="true" className="size-4" />
              Decline
            </SubmitButton>
          </form>
        </div>
      </div>
    );
  }

  if (outcome === "already_pending") {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Clock aria-hidden="true" className="size-4" />
          Your request is waiting for a moderator.
        </p>
        {leaveState.status === "error" ? <Alert tone="error">{leaveState.message}</Alert> : null}
        <form action={leave}>
          <input type="hidden" name="tribeId" value={tribeId} />
          <SubmitButton variant="outline" pendingLabel="Withdrawing…" disabled={leaving}>
            <X aria-hidden="true" className="size-4" />
            Withdraw request
          </SubmitButton>
        </form>
      </div>
    );
  }

  if (outcome === "already_active") {
    if (!canLeaveTribe(viewerRole)) {
      return (
        <p className="text-sm text-slate-600">
          You own this community. Transfer ownership if you want to leave it.
        </p>
      );
    }

    return (
      <div className="flex flex-col gap-3">
        {leaveState.status === "error" ? <Alert tone="error">{leaveState.message}</Alert> : null}
        <form action={leave}>
          <input type="hidden" name="tribeId" value={tribeId} />
          <SubmitButton variant="outline" pendingLabel="Leaving…" disabled={leaving}>
            <LogOut aria-hidden="true" className="size-4" />
            Leave tribe
          </SubmitButton>
        </form>
      </div>
    );
  }

  const isRequest = outcome === "request";
  const needsPassword = outcome === "enter_password";

  return (
    <div className="flex flex-col gap-3">
      {joinState.status === "error" ? <Alert tone="error">{joinState.message}</Alert> : null}
      {joinState.status === "success" ? (
        <Alert tone="success">{joinState.message}</Alert>
      ) : null}
      <form action={join} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="tribeId" value={tribeId} />
        {needsPassword ? (
          <label className="flex min-w-56 flex-col gap-1.5">
            <span className="text-sm font-medium text-slate-800">Community password</span>
            <input
              type="password"
              name="password"
              required
              autoComplete="off"
              maxLength={128}
              className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
            <span className="text-xs text-slate-500">
              Ask the community owner if you do not have it.
            </span>
          </label>
        ) : null}
        <SubmitButton
          pendingLabel={isRequest ? "Sending…" : needsPassword ? "Checking…" : "Joining…"}
          disabled={joining}
        >
          {isRequest || needsPassword ? (
            <UserPlus aria-hidden="true" className="size-4" />
          ) : (
            <LogIn aria-hidden="true" className="size-4" />
          )}
          {isRequest ? "Ask to join" : needsPassword ? "Enter community" : "Join community"}
        </SubmitButton>
        {isRequest ? (
          <span className="text-sm text-slate-500">
            A moderator decides who gets in, so this sends a request.
          </span>
        ) : null}
      </form>
    </div>
  );
}
