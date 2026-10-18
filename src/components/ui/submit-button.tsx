"use client";

import { Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Submit button that reflects the enclosing form's pending state.
 *
 * Must be rendered inside the `<form>` element so `useFormStatus` can see it,
 * and it must be a client component, so forms import it rather than inlining
 * their own disabled logic.
 */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  size = "md",
  className,
  disabled,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  /** Blocks submission for reasons the form itself knows (an empty composer, a full counter). */
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      disabled={pending || disabled}
      className={className}
    >
      {pending ? (
        <>
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          {pendingLabel ?? "Working…"}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

export function SubmitIconButton({
  children,
  label,
  variant = "outline",
  size = "sm",
  className,
}: {
  children: React.ReactNode;
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      disabled={pending}
      className={className}
      aria-label={label}
    >
      <span className={cn("inline-flex items-center gap-2", pending && "opacity-70")}>
        {pending ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : children}
      </span>
    </Button>
  );
}
