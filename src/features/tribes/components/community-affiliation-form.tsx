"use client";

import { useActionState } from "react";
import { Link2 } from "lucide-react";
import { addCommunityAffiliationAction } from "@/features/tribes/actions";
import { Alert } from "@/components/ui/alert";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/** Owner/admin: link another visible community on this community's Tribes tab. */
export function CommunityAffiliationForm({ tribeId }: { tribeId: string }) {
  const [state, formAction] = useActionState(addCommunityAffiliationAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="tribeId" value={tribeId} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <TextField
            id="affiliateSlug"
            name="affiliateSlug"
            label="Community address"
            placeholder="solo-travelers-egypt"
            maxLength={50}
            spellCheck={false}
            required
            hint="The last part of the community's URL."
          />
        </div>
        <SubmitButton pendingLabel="Linking…">
          <Link2 aria-hidden="true" className="size-4" />
          Link community
        </SubmitButton>
      </div>
    </form>
  );
}
