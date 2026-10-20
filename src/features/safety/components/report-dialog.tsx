"use client";

import { useActionState, useRef } from "react";
import { Flag } from "lucide-react";
import { submitReportAction } from "@/features/safety/actions";
import { REPORT_REASONS, type ReportSubjectType } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";
import { SelectField, TextAreaField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { cn } from "@/lib/utils";

/**
 * Report dialog, reused for members, tribes and sessions.
 *
 * Built on the native `<dialog>` element (focus trapping, Escape and the modal
 * backdrop come from the platform). The subject type and id travel as hidden
 * fields; the server re-validates both and always takes the reporter from the
 * verified session, so a report can never be filed as somebody else.
 */
export function ReportDialog({
  subjectType,
  subjectId,
  subjectLabel,
  triggerLabel = "Report",
  triggerClassName,
}: {
  subjectType: ReportSubjectType;
  subjectId: string;
  subjectLabel: string;
  triggerLabel?: string;
  /** Lets the caller size the trigger — a full-width row inside a stacked action column. */
  triggerClassName?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [state, formAction] = useActionState(submitReportAction, IDLE_ACTION_STATE);
  const submitted = state.status === "success";

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className={triggerClassName}
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
      >
        <Flag aria-hidden="true" className="size-4" />
        {triggerLabel}
      </Button>

      <dialog
        ref={dialogRef}
        aria-label={`Report ${subjectLabel}`}
        className={cn(DIALOG_PANEL, "w-[min(34rem,calc(100vw-2rem))]")}
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Report {subjectLabel}</h2>
              <p className="mt-1 text-sm text-slate-600">
                Reports are private. A human reads every one, and {subjectLabel} is not told who
                reported them.
              </p>
            </div>
            <DialogCloseButton
              onClick={() => dialogRef.current?.close()}
              label={`Close report ${subjectLabel}`}
            />
          </div>

          {submitted ? (
            <>
              <Alert tone="success">{state.message}</Alert>
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => dialogRef.current?.close()}>
                  Close
                </Button>
              </div>
            </>
          ) : (
            <form action={formAction} className="flex flex-col gap-4">
              <input type="hidden" name="subjectType" value={subjectType} />
              <input type="hidden" name="subjectId" value={subjectId} />

              {state.status === "error" && state.message ? (
                <Alert tone="error">{state.message}</Alert>
              ) : null}

              <SelectField
                id="report-reason"
                name="reason"
                label="What is wrong?"
                options={REPORT_REASONS.map((reason) => ({
                  value: reason.value,
                  label: reason.label,
                }))}
                placeholder="Choose a reason"
                required
                error={state.fieldErrors?.reason}
              />

              <TextAreaField
                id="report-details"
                name="details"
                label="Anything else we should know? (optional)"
                maxLength={1000}
                error={state.fieldErrors?.details}
                hint="Up to 1000 characters. Facts help more than feelings."
              />

              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
                  Cancel
                </Button>
                <SubmitButton variant="danger" pendingLabel="Sending…">
                  Send report
                </SubmitButton>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  );
}
