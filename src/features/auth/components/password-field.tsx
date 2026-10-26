"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Field, controlClass } from "@/components/ui/form";
import { cn } from "@/lib/utils";

/**
 * A password input with a show/hide control.
 *
 * Typing a long password into a masked field is the most common reason a sign-in
 * fails twice, so the reveal control is not decoration — it is the fix. It is a
 * real `<button type="button">` inside the field's wrapper, which means:
 *
 *  * it is reachable by keyboard and announced with its own label;
 *  * it cannot submit the form (a `type="submit"` here would sign the member in
 *    with a half-typed password when they pressed Enter);
 *  * `aria-pressed` tells assistive tech whether the password is visible, and
 *    `aria-controls` points at the input it changes.
 *
 * The input keeps `autoComplete` and the shared `controlClass`, so it looks and
 * behaves like every other field in the product. Nothing is stored or measured:
 * the visible state is component state that disappears with the page.
 */
export function PasswordField({
  id,
  label,
  hint,
  error,
  action,
  className,
  required,
  ...props
}: Omit<ComponentProps<"input">, "id" | "type"> & {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  /** A quiet control beside the label, such as “Forgot your password?”. */
  action?: ReactNode;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <Field
      htmlFor={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      action={action}
    >
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required={required}
          className={cn(controlClass, "pr-12", className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null]
              .filter(Boolean)
              .join(" ") || undefined
          }
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={id}
          title={visible ? "Hide password" : "Show password"}
          className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
    </Field>
  );
}
