import { APP_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * The Tribly loading signature.
 *
 * The brand mark in `public/logo.png` is a raster T-ribbon: a broad upper sweep
 * with a stem growing out of its centre. Its three gestures — the left sweep,
 * the right sweep and the stem — are redrawn here as separate leaves so they
 * can move independently. The geometry follows the mark's proportions (a wide
 * canopy over a shorter stem) rather than inventing a new logo, and the hub
 * keeps the three blades reading as one mark while they breathe.
 *
 * One source of truth: every loading state in the product renders these leaves,
 * at one of five sizes. The animation itself lives in `globals.css` so this
 * component stays a Server Component and adds no JavaScript to a page.
 */

export type TriblyLeavesSize = "xs" | "sm" | "md" | "lg" | "xl";
export type TriblyLoaderVariant = "inline" | "section" | "page";

const LEAF_SIZE: Record<TriblyLeavesSize, string> = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-6",
  lg: "size-8",
  xl: "size-20",
};

/**
 * Decorative leaves. Always hidden from assistive technology: the surrounding
 * status region (or the button's own pending label) carries the announcement.
 */
export function TriblyLeaves({
  size = "md",
  className,
}: {
  size?: TriblyLeavesSize;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
      className={cn("tribly-leaves shrink-0", LEAF_SIZE[size], className)}
    >
      <path
        className="tribly-leaf tribly-leaf--left"
        d="M24 23C18.5 26 9 25.5 4.5 20C8.5 12.5 17.5 10.5 24 17.5Z"
        fill="currentColor"
        fillOpacity=".65"
      />
      <path
        className="tribly-leaf tribly-leaf--right"
        d="M24 23C29.5 26 39 25.5 43.5 20C39.5 12.5 30.5 10.5 24 17.5Z"
        fill="currentColor"
        fillOpacity=".85"
      />
      <path
        className="tribly-leaf tribly-leaf--stem"
        d="M24 23C28.5 29 29.5 36.5 26.8 41.8C25.2 44.8 22.8 44.8 21.2 41.8C18.5 36.5 19.5 29 24 23Z"
        fill="currentColor"
      />
      <circle cx="24" cy="22.4" r="2.2" fill="currentColor" />
    </svg>
  );
}

/**
 * A loading state at one of three scales.
 *
 * - `inline` — for a small local operation, next to its own label.
 * - `section` — for one content area while the rest of the page stays usable.
 * - `page` — for a blocking first load, centred in the viewport with the
 *   wordmark.
 *
 * The visible label is part of the status region, so there is exactly one
 * announcement and no second hidden copy. The mark itself is decorative.
 */
export function TriblyLoader({
  variant = "inline",
  size,
  label = "Loading",
  className,
}: {
  variant?: TriblyLoaderVariant;
  size?: TriblyLeavesSize;
  label?: string;
  className?: string;
}) {
  if (variant === "page") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "tribly-loader-page relative flex min-h-[100dvh] w-full flex-1 flex-col items-center justify-center gap-6 overflow-hidden bg-slate-50 px-6 py-16",
          className,
        )}
      >
        <div
          aria-hidden="true"
          className="tribly-loader-glow pointer-events-none absolute inset-0"
        />

        <div className="relative flex flex-col items-center gap-4">
          <span className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute size-36 rounded-full bg-brand-100/60 blur-2xl"
            />
            <TriblyLeaves size={size ?? "xl"} className="relative text-brand-600" />
          </span>
          <p className="text-xl font-semibold tracking-tight text-slate-900">
            {APP_NAME}
            <span className="text-brand-700">.</span>
          </p>
        </div>

        <p className="relative text-[0.6875rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
          {label}
        </p>
      </div>
    );
  }

  if (variant === "section") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={cn(
          "tribly-loader-fade flex w-full flex-col items-center justify-center gap-3 px-6 py-12 text-center",
          className,
        )}
      >
        <TriblyLeaves size={size ?? "lg"} className="text-brand-600" />
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2", className)}
    >
      <TriblyLeaves size={size ?? "sm"} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
