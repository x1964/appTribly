import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger";

export type ButtonSize = "sm" | "md" | "lg";

/**
 * Corner language. `rounded` follows the size scale (`rounded-lg` on `sm`,
 * `rounded-xl` on `md`/`lg`); `pill` is the fully-rounded shape the IRL and
 * meetup rows use.
 *
 * It is a named option because those rows used to spell `rounded-full` (or a
 * whole pill class) by hand in each component, which is how two adjacent
 * actions on one card ended up with two different radii and two different
 * heights. A pill is still a button; it just declares its shape here.
 */
export type ButtonShape = "rounded" | "pill";

const BASE =
  "inline-flex select-none items-center justify-center gap-2 font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-60";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-400 text-brand-950 shadow-sm hover:bg-brand-300 active:bg-brand-500",
  secondary: "bg-slate-950 text-white shadow-sm hover:bg-slate-900 active:bg-slate-800",
  outline:
    "border border-slate-300 bg-white/80 text-slate-800 shadow-xs hover:border-brand-300 hover:bg-brand-50",
  ghost: "text-slate-700 hover:bg-slate-100 hover:text-slate-950",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 rounded-lg px-3 text-sm",
  md: "h-10 rounded-xl px-4 text-sm",
  lg: "h-12 rounded-xl px-6 text-base",
};

const SHAPES: Record<ButtonShape, string> = {
  rounded: "",
  pill: "rounded-full",
};

/**
 * Height for a `size="sm"` button that becomes a full-width row on a phone.
 *
 * `sm` is 36px, which is comfortable with a mouse and too small for a thumb.
 * Where small buttons stack into a column below `sm` — the actions on a member
 * profile, for one — this grows them to 44px and shrinks them back as soon as
 * there is a pointer. Passed as `className`, so it overrides `SIZES`.
 */
export const TOUCH_HEIGHT = "h-11 sm:h-9";

export function buttonClasses(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
  shape: ButtonShape = "rounded",
) {
  return cn(BASE, VARIANTS[variant], SIZES[size], SHAPES[shape], className);
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
};

export function Button({
  variant = "primary",
  size = "md",
  shape = "rounded",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className, shape)}
      {...props}
    />
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
};

export function ButtonLink({
  variant = "primary",
  size = "md",
  shape = "rounded",
  className,
  ...props
}: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className, shape)} {...props} />;
}
