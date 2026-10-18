"use client";

import { useActionState } from "react";
import { ExternalLink, Link2 } from "lucide-react";
import { saveMeetingLinkAction } from "@/features/sessions/actions";
import { Alert } from "@/components/ui/alert";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Host-only meeting link editor.
 *
 * The link lives in `session_meeting_links`, readable only by the host and the
 * members who joined (RLS), so this component is rendered on the session page
 * only for the host — but the write is re-authorised in the database either way.
 */
export function SessionMeetingLinkForm({
  sessionId,
  currentUrl,
}: {
  sessionId: string;
  currentUrl: string | null;
}) {
  const [state, formAction] = useActionState(saveMeetingLinkAction, IDLE_ACTION_STATE);

  return (
    <div className="flex flex-col gap-3">
      {currentUrl ? (
        <p className="text-sm text-slate-600">
          Current link:{" "}
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-brand-800 underline"
          >
            <ExternalLink aria-hidden="true" className="size-3.5" />
            Open meeting link
          </a>
        </p>
      ) : (
        <p className="text-sm text-slate-600">
          No meeting link yet. Joined members cannot see the call until you add one.
        </p>
      )}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <form action={formAction} className="flex flex-col gap-3">
        <input type="hidden" name="sessionId" value={sessionId} />
        <TextField
          id="meetingUrl"
          name="meetingUrl"
          type="url"
          inputMode="url"
          label={currentUrl ? "Replace the link" : "Add the link"}
          required
          maxLength={500}
          spellCheck={false}
          error={state.fieldErrors?.meetingUrl}
          hint="Use a full link starting with https://"
        />
        <div>
          <SubmitButton variant="outline" size="sm" pendingLabel="Saving…">
            <Link2 aria-hidden="true" className="size-4" />
            Save meeting link
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
