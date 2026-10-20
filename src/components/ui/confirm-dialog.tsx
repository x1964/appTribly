"use client";

import { useId, useRef, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

/**
 * Confirmation step for actions that cannot be undone (leaving a tribe,
 * cancelling a session, blocking a member).
 *
 * Built on the native `<dialog>` element, so focus trapping, Escape handling and
 * the modal backdrop come from the platform instead of a custom implementation.
 */
export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel,
  pendingLabel,
  action,
  hiddenFields,
  variant = "danger",
  triggerVariant = "outline",
  triggerSize = "sm",
  triggerClassName,
  icon,
}: {
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  action: (formData: FormData) => void | Promise<void>;
  hiddenFields?: Record<string, string>;
  variant?: ButtonVariant;
  triggerVariant?: ButtonVariant;
  triggerSize?: "sm" | "md" | "lg";
  /** Lets a menu render the trigger as a full-width menu item. */
  triggerClassName?: string;
  icon?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <>
      <Button
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
      >
        {icon}
        {trigger}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(DIALOG_PANEL, "w-[min(30rem,calc(100vw-2rem))]")}
      >
        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id={titleId} className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            <DialogCloseButton
              onClick={() => dialogRef.current?.close()}
              label="Close dialog"
            />
          </div>
          <div id={descriptionId} className="text-sm leading-relaxed text-slate-600">
            {description}
          </div>

          <form
            action={action}
            onSubmit={() => dialogRef.current?.close()}
            className="mt-1 flex flex-wrap justify-end gap-2"
          >
            {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
              Cancel
            </Button>
            <SubmitButton variant={variant} pendingLabel={pendingLabel}>
              {confirmLabel}
            </SubmitButton>
          </form>
        </div>
      </dialog>
    </>
  );
}
