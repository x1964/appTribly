"use client";

import { useActionState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";

/**
 * One button, one Server Action, one honest result.
 *
 * The action returns the state it reached; the component never assumes success.
 * While the request is in flight the button says so and is disabled, which is the
 * client half of the duplicate-submit defence (the unique constraint and the
 * row lock in the database are the other half).
 */
export function GameActionButton({
  action,
  gameId,
  code,
  label,
  pendingLabel,
  icon,
  variant = "primary",
  size = "md",
  className,
  formClassName,
  showSuccess = false,
  disabled = false,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  gameId: string;
  code: string;
  label: string;
  pendingLabel?: string;
  icon?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  formClassName?: string;
  showSuccess?: boolean;
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className={formClassName}>
      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="code" value={code} />
      <Button
        type="submit"
        variant={variant}
        size={size}
        className={className}
        disabled={pending || disabled}
      >
        {pending ? (
          <>
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            {pendingLabel ?? "Working…"}
          </>
        ) : (
          <>
            {icon}
            {label}
          </>
        )}
      </Button>

      {state.status === "error" ? (
        <Alert tone="error" className="mt-2">
          {state.message}
        </Alert>
      ) : null}
      {showSuccess && state.status === "success" && state.message ? (
        <p aria-live="polite" className="mt-2 text-xs text-brand-800">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
