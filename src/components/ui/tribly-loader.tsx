import { cn } from "@/lib/utils";

/**
 * Loading UI, in two parts that are deliberately different things.
 *
 * `TriblySpinner` is the small inline mark that belongs *inside* the control
 * that started a wait: a submit button, a send button, a row that is being
 * invited. The control keeps its size and position, so pressing it never makes
 * the page jump — the rule the whole product follows.
 *
 * `TriblyLoader` is the fallback a route renders while its payload streams:
 * one calm, centred ring and a sentence, never a guessed card grid that flashes
 * a layout the destination does not have.
 *
 * Neither one talks to a global toast. A wait that belongs to a control is
 * shown on that control; the shared toast (`loading-toast.tsx`) is reserved for
 * background work that has no control of its own.
 */

export type TriblyLoaderSize = "xs" | "sm" | "md" | "lg" | "xl";
export type TriblyLoaderVariant = "inline" | "section" | "page";

/**
 * The ring's own geometry. The border is drawn in `currentColor` with one edge
 * transparent, so the same component reads correctly on a white card, on a
 * brand-filled button and on the green chrome bar without a second variant.
 */
const SPINNER_SIZES: Record<TriblyLoaderSize, string> = {
  xs: "size-3.5 border-[1.5px]",
  sm: "size-4 border-2",
  md: "size-6 border-2",
  lg: "size-9 border-[3px]",
  xl: "size-12 border-4",
};

/** The larger route fallback reads better with a heavier ring. */
const RING_SIZES: Record<TriblyLoaderSize, string> = {
  xs: "size-4 border-2",
  sm: "size-5 border-2",
  md: "size-7 border-[3px]",
  lg: "size-10 border-[3px]",
  xl: "size-12 border-4",
};

type TriblySpinnerProps = {
  size?: TriblyLoaderSize;
  className?: string;
  /**
   * The state's accessible name, for the rare case where the spinner stands
   * alone. When it is omitted the ring is decorative: the button's own label
   * and disabled state already say what is happening, and announcing "loading"
   * after every press would be noise.
   */
  label?: string;
};

/** The inline ring used inside buttons and fields. */
export function TriblySpinner({ size = "xs", className, label }: TriblySpinnerProps) {
  return (
    <span
      role={label ? "status" : undefined}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(
        "inline-block shrink-0 animate-spin rounded-full border-current border-e-transparent",
        SPINNER_SIZES[size],
        className,
      )}
    />
  );
}

type TriblyLoaderProps = {
  variant?: TriblyLoaderVariant;
  size?: TriblyLoaderSize;
  label?: string;
  className?: string;
};

/** The route-level fallback: one ring and one sentence. */
export function TriblyLoader({
  variant = "section",
  size = variant === "page" ? "lg" : "md",
  label = "Loading",
  className,
}: TriblyLoaderProps) {
  if (variant === "inline") {
    return (
      <span
        role="status"
        aria-live="polite"
        className={cn("inline-flex items-center gap-2 text-sm text-slate-600", className)}
      >
        <TriblySpinner size={size === "xs" || size === "sm" ? size : "sm"} className="text-brand-700" />
        {label}
      </span>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex w-full flex-col items-center justify-center gap-3 text-center",
        variant === "page" ? "min-h-[60vh] px-6 py-16" : "px-4 py-10",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "animate-spin rounded-full border-slate-200 border-t-brand-600",
          RING_SIZES[size],
        )}
      />
      <p className="text-sm font-medium text-slate-500">{label}…</p>
    </div>
  );
}
