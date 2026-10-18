import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

const CONTROL =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition-colors placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 disabled:cursor-not-allowed disabled:bg-slate-50 aria-[invalid=true]:border-red-400 aria-[invalid=true]:focus:ring-red-400/30";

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
  children,
  className,
}: {
  htmlFor: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-slate-800">
        {label}
        {required ? (
          <span className="ml-1 text-brand-700" aria-hidden="true">
            *
          </span>
        ) : null}
        {required ? <span className="sr-only"> (required)</span> : null}
      </label>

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

export function CheckboxField({
  id,
  label,
  description,
  className,
  ...props
}: CheckboxFieldProps) {
  const descriptionId = description ? `${id}-description` : undefined;

  return (
    <div className={cn("flex items-start gap-3", className)}>
      <input
        id={id}
        type="checkbox"
        aria-describedby={descriptionId}
        className="mt-0.5 size-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
        {...props}
      />
      <div className="leading-snug">
        <label htmlFor={id} className="text-sm font-medium text-slate-800">
          {label}
        </label>
        {description ? (
          <p id={descriptionId} className="text-xs text-slate-500">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export type CheckboxGroupOption = { value: string; label: string };

/**
 * Multi-select built from real checkboxes, so it works with keyboard and screen
 * readers without any JavaScript. `variant="chips"` is used for the compact
 * filter bars, `variant="list"` for the profile/tribe editors.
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
    <fieldset className="flex flex-col gap-2">
      <legend id={legendId} className="text-sm font-medium text-slate-800">
        {legend}
      </legend>
      {hint ? <p className="text-xs text-slate-500">{hint}</p> : null}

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
                  "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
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
                  className="size-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40"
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
