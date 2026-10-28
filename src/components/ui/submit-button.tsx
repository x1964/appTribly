"use client";

import { useFormStatus } from "react-dom";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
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
  name,
  value,
  ariaPressed,
  ariaLabel,
}: {
  children: React.ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  /** Blocks submission for reasons the form itself knows (an empty composer, a full counter). */
  disabled?: boolean;
  /** Enables forms with more than one deliberate submit outcome. */
  name?: string;
  value?: string;
  /** For a submit control that toggles a state, such as Interested. */
  ariaPressed?: boolean;
  /** For an icon-only submit control whose glyph has no text of its own. */
  ariaLabel?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant={variant}
      size={size}
      disabled={pending || disabled}
      aria-busy={pending}
      className={className}
      name={name}
      value={value}
      aria-pressed={ariaPressed}
      aria-label={ariaLabel}
    >
      {pending ? (
        <>
          <TriblySpinner size="xs" />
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
      aria-busy={pending}
      className={className}
      aria-label={label}
    >
      <span className={cn("inline-flex items-center gap-2", pending && "opacity-70")}>
        {pending ? <TriblySpinner size="xs" /> : children}
      </span>
    </Button>
  );
}
