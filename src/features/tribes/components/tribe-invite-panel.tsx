"use client";

import { useActionState, useId } from "react";
import { UserPlus } from "lucide-react";
import { inviteTribeMemberAction } from "@/features/tribes/actions";
import { Alert } from "@/components/ui/alert";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Invite one member by username (owner and moderators).
 *
 * The field is a username, not a profile id, because a moderator knows who they
 * want by name and has no way to guess an id. The database resolves it, refuses
 * anybody who is not an active member already, and refuses a duplicate
 * invitation — so this form can be pressed twice without harm.
 */
export function TribeInvitePanel({ tribeId }: { tribeId: string }) {
  const [state, invite, pending] = useActionState(inviteTribeMemberAction, IDLE_ACTION_STATE);
  const fieldId = useId();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite a member</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          They get the invitation on their dashboard and can accept or decline it. Until they accept
          they can see the tribe exists, but none of its content.
        </p>

        <form action={invite} className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <input type="hidden" name="tribeId" value={tribeId} />
          <div className="flex-1">
            <TextField
              id={fieldId}
              name="username"
              label="Username"
              placeholder="kareem_dev"
              hint="The exact username on their profile."
              autoComplete="off"
              required
              error={state.fieldErrors?.username}
            />
          </div>
          <div className="sm:pt-7">
            <SubmitButton pendingLabel="Inviting…" disabled={pending}>
              <UserPlus aria-hidden="true" className="size-4" />
              Invite
            </SubmitButton>
          </div>
        </form>

        {state.status === "success" ? <Alert tone="success">{state.message}</Alert> : null}
        {state.status === "error" && !state.fieldErrors ? (
          <Alert tone="error">{state.message}</Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
