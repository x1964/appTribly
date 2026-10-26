import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * `text-base sm:text-sm` is not a type-scale preference, it is a bug fix.
 * iOS Safari zooms the whole viewport in on any focused field whose computed
 * font-size is below 16px, so a 14px input on a phone yanks the page sideways
 * and leaves it zoomed once the keyboard closes. 16px below `sm` is the smallest
 * size that does not trigger it; `sm+` has no zoom behaviour to guard against,
 * so the denser 14px takes over there. `min-h-11` gives the same 44px minimum
 * target the bottom navigation uses, for the same reason.
 */
const CONTROL =
  "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-xs transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:bg-slate-50 aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-400/30 sm:text-sm";

/**
 * The shared control styling, for the few fields that render their own input
 * (because they need something TextField cannot express, such as a live status
 * line or a character counter) instead of copying these classes — one control
 * look for the whole product.
 */
export const controlClass = CONTROL;

/** Wraps a control with a label, hint and error message. */
export function Field({
  htmlFor,
  label,
  hint,
  error,
  required,
  action,
  children,
  className,
}: {
  htmlFor: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  /** A quiet control beside the label, such as “Forgot your password?”. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-800">
          {label}
          {required ? (
            <span className="ml-1 text-brand-700" aria-hidden="true">
              *
            </span>
          ) : null}
          {required ? <span className="sr-only"> (required)</span> : null}
        </label>
        {action ? <span className="shrink-0 text-xs">{action}</span> : null}
      </div>

      {children}

      {hint && !error ? (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Ids a Field expects its control to reference for accessible errors. */
export function fieldAria(id: string, { hint, error }: { hint?: unknown; error?: unknown }) {
  return {
    "aria-invalid": error ? true : undefined,
    "aria-describedby":
      [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}

export type TextFieldProps = Omit<ComponentProps<"input">, "id"> & {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
};

export function TextField({ id, label, hint, error, className, required, ...props }: TextFieldProps) {
  return (
    <Field htmlFor={id} label={label} hint={hint} error={error} required={required}>
      <input
        id={id}
        required={required}
        className={cn(CONTROL, className)}
        {...fieldAria(id, { hint, error })}
        {...props}
      />
    </Field>
  );
}

export type TextAreaFieldProps = Omit<ComponentProps<"textarea">, "id"> & {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
};

export function TextAreaField({
  id,
  label,
  hint,
  error,
  className,
  required,
  ...props
}: TextAreaFieldProps) {
  return (
    <Field htmlFor={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        required={required}
        className={cn(CONTROL, "min-h-28 resize-y", className)}
        {...fieldAria(id, { hint, error })}
        {...props}
      />
    </Field>
  );
}

export type SelectFieldProps = Omit<ComponentProps<"select">, "id"> & {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  placeholder?: string;
};

export function SelectField({
  id,
  label,
  hint,
  error,
  options,
  placeholder,
  className,
  required,
  ...props
}: SelectFieldProps) {
  return (
    <Field htmlFor={id} label={label} hint={hint} error={error} required={required}>
      <select
        id={id}
        required={required}
        className={cn(CONTROL, "pr-8", className)}
        {...fieldAria(id, { hint, error })}
        {...props}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export type CheckboxFieldProps = Omit<ComponentProps<"input">, "id" | "type"> & {
  id: string;
  label: string;
  description?: ReactNode;
};

/**
 * One checkbox with its label, sized and coloured for a thumb rather than a
 * mouse.
 *
 * The whole row is the `<label>`, so the text and the padding around it toggle
 * the box — on a phone a 16px square is a poor target and the label beside it
 * is the part people actually aim for. The checked state is shown with a ring
 * because the native tick is a small mark inside a small box, which is easy to
 * miss at arm's length.
 */
export function CheckboxField({
  id,
  label,
  description,
  className,
  ...props
}: CheckboxFieldProps) {
  const descriptionId = description ? `${id}-description` : undefined;

  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 transition-colors",
        "hover:border-slate-300 hover:bg-slate-50",
        "has-[:checked]:border-brand-300 has-[:checked]:bg-brand-50/70",
        className,
      )}
    >
      <input
        id={id}
        type="checkbox"
        aria-describedby={descriptionId}
        className="mt-0.5 size-5 shrink-0 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
        {...props}
      />
      <span className="min-w-0 leading-snug">
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {description ? (
          <span id={descriptionId} className="mt-0.5 block text-xs text-slate-500">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export type CheckboxGroupOption = { value: string; label: string };

/**
 * Multi-select built from real checkboxes, so it works with keyboard and screen
 * readers without any JavaScript. `variant="chips"` is used for the compact
 * filter bars, `variant="list"` for the profile/tribe editors.
 *
 * Both variants size their target for a thumb. `list` stacks one column on a
 * phone and splits into `columns` once there is room for them; `chips` reflows
 * with the width they are given. Neither one reads `selected` as live state —
 * it only decides what is drawn, because the server is what validates the
 * submission.
 */
export function CheckboxGroup({
  name,
  legend,
  hint,
  options,
  selected,
  variant = "list",
  columns = 2,
  idPrefix,
}: {
  name: string;
  legend: string;
  hint?: ReactNode;
  options: ReadonlyArray<CheckboxGroupOption>;
  selected: string[];
  variant?: "list" | "chips";
  columns?: 1 | 2 | 3;
  idPrefix?: string;
}) {
  const legendId = `${name}-legend`;
  const gridClass =
    columns === 3
      ? "sm:grid-cols-3"
      : columns === 2
        ? "sm:grid-cols-2"
        : "grid-cols-1";

  return (
    <fieldset className="flex flex-col gap-3">
      <legend id={legendId} className="text-sm font-medium text-slate-800">
        {legend}
      </legend>
      {hint ? <p className="-mt-1 text-xs leading-relaxed text-slate-500">{hint}</p> : null}

      <div
        className={cn(
          variant === "chips"
            ? "flex flex-wrap gap-2"
            : cn("grid gap-2", gridClass),
        )}
      >
        {options.map((option) => {
          const inputId = `${idPrefix ?? name}-${option.value}`;
          const checked = selected.includes(option.value);

          if (variant === "chips") {
            return (
              <label
                key={option.value}
                className={cn(
                  "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  checked
                    ? "border-brand-600 bg-brand-50 text-brand-800"
                    : "border-slate-300 bg-white text-slate-600 hover:border-slate-400",
                )}
              >
                <input
                  id={inputId}
                  type="checkbox"
                  name={name}
                  value={option.value}
                  defaultChecked={checked}
                  className="size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
                />
                {option.label}
              </label>
            );
          }

          return (
            <CheckboxField
              key={option.value}
              id={inputId}
              name={name}
              value={option.value}
              label={option.label}
              defaultChecked={checked}
            />
          );
        })}
      </div>
    </fieldset>
  );
}
