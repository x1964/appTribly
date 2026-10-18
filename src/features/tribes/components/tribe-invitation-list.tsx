"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { respondTribeInvitationAction } from "@/features/tribes/actions";
import { tribeCategoryLabel } from "@/lib/labels";
import { pluralize } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { IDLE_ACTION_STATE } from "@/types/domain";
import type { TribeInvitation } from "@/types/domain";

/**
 * The invitations waiting for this member, with the two answers.
 *
 * An invitation is a membership row with status `invited`, so accepting is not a
 * second kind of membership — it flips that row to `active`, inside a
 * SECURITY DEFINER function that re-derives the member from the session. Declining
 * deletes the row and tells nobody.
 *
 * The whole list disappears when it is empty: a member who has nothing to answer
 * never sees an empty invitation panel.
 */
export function TribeInvitationList({ invitations }: { invitations: TribeInvitation[] }) {
  if (invitations.length === 0) return null;

  return (
    <Card className="border-brand-200">
      <CardHeader>
        <CardTitle>
          {invitations.length} invitation{invitations.length === 1 ? "" : "s"} waiting
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          An invitation is not a membership yet. Until you accept it you can see that the tribe
          exists, and none of what is inside it.
        </p>

        {invitations.map((invitation) => (
          <InvitationRow key={invitation.tribeId} invitation={invitation} />
        ))}
      </CardContent>
    </Card>
  );
}

function InvitationRow({ invitation }: { invitation: TribeInvitation }) {
  const [state, respond, pending] = useActionState(respondTribeInvitationAction, IDLE_ACTION_STATE);

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
          <Link href={`/tribes/${invitation.tribeSlug}`} className="hover:text-brand-800">
            {invitation.tribeName}
          </Link>
          <Badge tone="outline">Invitation only</Badge>
        </p>
        <p className="text-xs text-slate-500">
          {tribeCategoryLabel(invitation.tribeCategory)} · {invitation.memberCount}{" "}
          {pluralize(invitation.memberCount, "member")} · invited{" "}
          <LocalDateTime value={invitation.invitedAt} mode="relative" />
          {invitation.invitedByDisplayName
            ? ` by ${invitation.invitedByDisplayName}`
            : invitation.invitedByUsername
              ? ` by @${invitation.invitedByUsername}`
              : ""}
        </p>

        {state.status === "success" ? (
          <Alert tone="success" className="mt-2">
            {state.message}
          </Alert>
        ) : null}
        {state.status === "error" ? (
          <Alert tone="error" className="mt-2">
            {state.message}
          </Alert>
        ) : null}
      </div>

      <form action={respond}>
        <input type="hidden" name="tribeId" value={invitation.tribeId} />
        <input type="hidden" name="accept" value="true" />
        <SubmitButton size="sm" pendingLabel="Joining…" disabled={pending}>
          <Check aria-hidden="true" className="size-4" />
          Accept
        </SubmitButton>
      </form>

      <form action={respond}>
        <input type="hidden" name="tribeId" value={invitation.tribeId} />
        <input type="hidden" name="accept" value="false" />
        <SubmitButton variant="outline" size="sm" pendingLabel="Declining…" disabled={pending}>
          <X aria-hidden="true" className="size-4" />
          Decline
        </SubmitButton>
      </form>
    </div>
  );
}
