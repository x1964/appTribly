"use client";

import { useActionState } from "react";
import { Clock, LogIn, LogOut, X } from "lucide-react";
import { joinTribeAction, leaveTribeAction } from "@/features/tribes/actions";
import { joinOutcome } from "@/features/tribes/rules";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Join / leave / withdraw control for a tribe.
 *
 * Which button is shown comes from the pure `joinOutcome()` rule; what is
 * *allowed* is decided again by the insert/delete policies in the database, so a
 * tampered form cannot make someone a member of a private tribe, and a pending
 * request can only be withdrawn by its owner.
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
  const [joinState, joinAction] = useActionState(joinTribeAction, IDLE_ACTION_STATE);
  const [leaveState, leaveAction] = useActionState(leaveTribeAction, IDLE_ACTION_STATE);

  if (viewerRole === "owner") {
    return (
      <p className="text-sm text-slate-600">
        You own this tribe. Transfer ownership if you want to step away.
      </p>
    );
  }

  const isRemoval = outcome === "already_active" || outcome === "already_pending";
  const action = isRemoval ? leaveAction : joinAction;
  const state = isRemoval ? leaveState : joinState;

  return (
    <div className="flex flex-col gap-3">
      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="tribeId" value={tribeId} />

        {outcome === "already_active" ? (
          <>
            <SubmitButton variant="outline" pendingLabel="Leaving…">
              <LogOut aria-hidden="true" className="size-4" />
              Leave tribe
            </SubmitButton>
            <span className="text-xs text-slate-500">You can rejoin later.</span>
          </>
        ) : outcome === "already_pending" ? (
          <>
            <SubmitButton variant="outline" pendingLabel="Withdrawing…">
              <X aria-hidden="true" className="size-4" />
              Withdraw request
            </SubmitButton>
            <span className="flex items-center gap-1 text-xs text-slate-500">
              <Clock aria-hidden="true" className="size-3.5" />
              Waiting for a moderator to review your request.
            </span>
          </>
        ) : (
          <>
            <SubmitButton
              variant={outcome === "request" ? "outline" : "primary"}
              pendingLabel={outcome === "request" ? "Sending request…" : "Joining…"}
            >
              <LogIn aria-hidden="true" className="size-4" />
              {outcome === "request" ? "Request to join" : "Join tribe"}
            </SubmitButton>
            {outcome === "request" ? (
              <span className="text-xs text-slate-500">This tribe is private.</span>
            ) : null}
          </>
        )}
      </form>
    </div>
  );
}
